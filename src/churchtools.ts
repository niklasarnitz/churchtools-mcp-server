import type { ServerConfig } from './types.js'

import {
  anonymizeChurchToolsData,
  anonymizeNonJsonResponseBody,
} from './anonymize.js'

const METHODS_WITHOUT_BODY = new Set(['GET', 'HEAD'])
const SAFE_RESPONSE_CONTENT_TYPES = new Set([
  'application/json', 'application/problem+json', 'text/plain', 'text/html',
])
const SAFE_GLOBAL_SEARCH_DOMAIN_TYPES = new Set(['group', 'song', 'wiki_page', 'action'])
const SAFE_MEMBER_QUERY_KEYS = new Set([
  'page', 'limit', 'role_ids[]', 'person_id[]', 'group_member_statuses[]',
  'allowed_chat_users_only', 'allowed_chat_writers_only',
  'member_start_date_after', 'member_start_date_before',
  'orderFields[]', 'orderDirections[]', 'personFields[]', 'include',
])
const PERSON_SEARCH_QUERY_KEYS = new Set([
  'firstname',
  'nickname',
  'lastname',
  'query',
  'email',
  'email-exact',
  'birthday_before',
  'birthday_after',
])

export class ChurchToolsApiClient {
  constructor(private readonly config: ServerConfig) {}

  async request(args: {
    method: string | undefined
    path: string
    query:
      | Record<string, string | number | boolean | Array<string | number | boolean> | null>
      | undefined
    headers: Record<string, string> | undefined
    body: unknown
    maxResponseCharacters: number | undefined
  }) {
    const method = (args.method ?? 'GET').toUpperCase()
    const url = this.buildUrl(args.path, args.query)
    assertPersonSearchIsAllowed(url, method, this.config.anonymizePersonalData)
    const headers = new Headers({
      Accept: 'application/json, text/plain;q=0.9, */*;q=0.8',
      Authorization: `Login ${this.config.loginToken}`,
    })

    for (const [headerName, headerValue] of Object.entries(args.headers ?? {})) {
      if (headerName.toLowerCase() !== 'authorization') {
        headers.set(headerName, headerValue)
      }
    }

    let body: string | undefined

    if (!METHODS_WITHOUT_BODY.has(method) && args.body !== undefined) {
      body = typeof args.body === 'string' ? args.body : JSON.stringify(args.body)

      if (!headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json')
      }
    }

    const requestInit: RequestInit = {
      method,
      headers,
      // A redirect could leave the validated origin or /api boundary.
      redirect: 'manual',
    }

    if (body !== undefined) {
      requestInit.body = body
    }

    const response = await fetch(url, requestInit)

    const rawContentType = response.headers.get('content-type') ?? 'application/octet-stream'
    const mediaType = rawContentType.split(';')[0]?.trim().toLowerCase() ?? ''
    const contentType = this.config.anonymizePersonalData
      ? SAFE_RESPONSE_CONTENT_TYPES.has(mediaType) ? mediaType : 'application/octet-stream'
      : rawContentType
    const rawText = await response.text()
    const parsedBody = parseResponseBody(rawText, rawContentType)
    const responseBody = this.config.anonymizePersonalData
      ? anonymizeResponseBody(parsedBody, contentType, {
          anonymizePostalCodes: this.config.anonymizePostalCodes,
          anonymizeFinanceAmounts: this.config.anonymizeFinanceAmounts,
        })
      : parsedBody
    const maxCharacters = args.maxResponseCharacters ?? 120_000
    const serializedBody =
      typeof responseBody === 'string'
        ? responseBody
        : JSON.stringify(responseBody, null, 2)
    const truncated = serializedBody.length > maxCharacters

    const responseHeaders: Record<string, string> = {}
    response.headers.forEach((value, key) => {
      if (key === 'content-type') {
        responseHeaders[key] = contentType
      } else if (!this.config.anonymizePersonalData && key !== 'set-cookie') {
        responseHeaders[key] = value
      }
    })

    return {
      ok: response.ok,
      status: response.status,
      statusText: this.config.anonymizePersonalData ? '' : response.statusText,
      url: this.config.anonymizePersonalData ? '[redacted request URL]' : url,
      method,
      anonymization: {
        enabled: this.config.anonymizePersonalData,
        postalCodesAnonymized:
          this.config.anonymizePersonalData && this.config.anonymizePostalCodes,
        financeAmountsAnonymized:
          this.config.anonymizePersonalData && this.config.anonymizeFinanceAmounts,
        note: this.config.anonymizePersonalData
          ? 'Best-effort-Pseudonymisierung: sensible Felder, URLs und unbekannte Texte wurden gefiltert. IDs und strukturelle Daten bleiben erhalten; vollstaendige Anonymitaet ist nicht garantiert.'
          : 'Personenbezogene Daten werden unveraendert an das Modell weitergegeben, weil die MCP-Anonymisierung deaktiviert ist.',
      },
      contentType,
      truncated,
      bodyCharacterCount: serializedBody.length,
      body:
        truncated
          ? `${serializedBody.slice(0, maxCharacters)}\n\n...[truncated ${serializedBody.length - maxCharacters} more characters]`
          : responseBody,
      headers: responseHeaders,
    }
  }

  private buildUrl(
    rawPath: string,
    query?: Record<string, string | number | boolean | Array<string | number | boolean> | null>,
  ): string {
    const normalizedPath = normalizeChurchToolsPath(rawPath, this.config.instanceUrl)
    const url = new URL(normalizedPath, ensureTrailingSlash(this.config.instanceUrl))

    if (
      url.origin !== new URL(this.config.instanceUrl).origin ||
      !/^\/api(?:\/|$)/.test(url.pathname) ||
      /%(?:2f|5c|25|3f|23)/i.test(url.pathname)
    ) {
      throw new Error('Requests must target the configured ChurchTools /api path without encoded separators or nested encoding.')
    }
    // Validate percent escapes before fetch and before applying the search policy.
    decodeURIComponent(url.pathname)
    url.hash = ''

    for (const [key, value] of Object.entries(query ?? {})) {
      if (value === null || value === undefined) {
        continue
      }

      if (Array.isArray(value)) {
        for (const entry of value) {
          url.searchParams.append(key, String(entry))
        }
      } else {
        url.searchParams.set(key, String(value))
      }
    }

    return url.toString()
  }
}

function normalizeChurchToolsPath(rawPath: string, instanceUrl: string): string {
  const value = rawPath.trim()

  if (value.startsWith('http://') || value.startsWith('https://')) {
    const candidate = new URL(value)
    const instance = new URL(instanceUrl)

    if (candidate.origin !== instance.origin) {
      throw new Error('Absolute URLs must point to the configured ChurchTools instance.')
    }

    if (!candidate.pathname.startsWith('/api')) {
      throw new Error('Absolute URLs must target the ChurchTools /api path.')
    }

    return `${candidate.pathname}${candidate.search}`
  }

  if (!value) {
    throw new Error('A ChurchTools API path is required.')
  }

  const withLeadingSlash = value.startsWith('/') ? value : `/${value}`

  return withLeadingSlash.startsWith('/api')
    ? withLeadingSlash
    : `/api${withLeadingSlash}`
}

function ensureTrailingSlash(value: string): string {
  return value.endsWith('/') ? value : `${value}/`
}

function assertPersonSearchIsAllowed(
  urlString: string,
  method: string,
  anonymizePersonalData: boolean,
): void {
  if (!anonymizePersonalData || (method !== 'GET' && method !== 'HEAD')) {
    return
  }

  const url = new URL(urlString)
  const pathname = decodeURIComponent(url.pathname)
    .replace(/\/+/g, '/')
    .replace(/\/+$/, '')
  let containsPersonSearch = false

  if (pathname === '/api/search') {
    const domainTypes = url.searchParams.getAll('domain_types[]')
    const hasUnsupportedDomainTypeKey = [...url.searchParams.keys()].some(
      (key) => key.startsWith('domain_types') && key !== 'domain_types[]',
    )

    containsPersonSearch =
      hasUnsupportedDomainTypeKey ||
      domainTypes.length === 0 ||
      domainTypes.some((domainType) => !SAFE_GLOBAL_SEARCH_DOMAIN_TYPES.has(domainType))
  }

  if (pathname === '/api/persons') {
    containsPersonSearch = [...url.searchParams.keys()].some((key) =>
      PERSON_SEARCH_QUERY_KEYS.has(key.toLowerCase()),
    )
  }

  if (/^\/api\/groups\/[^/]+\/(?:members|memberids)$/.test(pathname)) {
    // Both routes accept arbitrary custom and person_<field> filters. Only
    // explicitly non-personal listing controls may reach the upstream server.
    containsPersonSearch = [...url.searchParams.keys()].some(
      (key) => !SAFE_MEMBER_QUERY_KEYS.has(key),
    )
  }

  if (containsPersonSearch) {
    throw new Error(
      'Person searches are unavailable when personal data anonymization is enabled. For GET /search, explicitly restrict domain_types[] to group, song, wiki_page, or action.',
    )
  }
}

function parseResponseBody(rawText: string, contentType: string): unknown {
  if (!rawText) {
    return null
  }

  if (contentType.includes('json')) {
    try {
      return JSON.parse(rawText)
    } catch {
      return rawText
    }
  }

  return rawText
}

function anonymizeResponseBody(
  parsedBody: unknown,
  contentType: string,
  options?: { anonymizePostalCodes?: boolean; anonymizeFinanceAmounts?: boolean },
): unknown {
  return typeof parsedBody === 'string'
    ? anonymizeNonJsonResponseBody(contentType)
    : anonymizeChurchToolsData(parsedBody, options)
}
