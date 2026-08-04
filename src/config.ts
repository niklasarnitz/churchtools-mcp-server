import { z } from 'zod'

import type { ServerConfig } from './types.js'

const envSchema = z.object({
  CHURCHTOOLS_BASE_URL: z.string().url(),
  CHURCHTOOLS_LOGIN_TOKEN: z.string().min(1),
  CHURCHTOOLS_ACADEMY_LOCALE: z.string().min(2).default('de'),
  CHURCHTOOLS_ANONYMIZE_PERSONAL_DATA: z.string().optional(),
  CHURCHTOOLS_ANONYMIZE_POSTAL_CODES: z.string().optional(),
  CHURCHTOOLS_ANONYMIZE_FINANCE_AMOUNTS: z.string().optional(),
})

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const parsed = envSchema.parse({
    CHURCHTOOLS_BASE_URL: env.CHURCHTOOLS_BASE_URL,
    CHURCHTOOLS_LOGIN_TOKEN: env.CHURCHTOOLS_LOGIN_TOKEN,
    CHURCHTOOLS_ACADEMY_LOCALE: env.CHURCHTOOLS_ACADEMY_LOCALE ?? 'de',
    CHURCHTOOLS_ANONYMIZE_PERSONAL_DATA: env.CHURCHTOOLS_ANONYMIZE_PERSONAL_DATA,
    CHURCHTOOLS_ANONYMIZE_POSTAL_CODES: env.CHURCHTOOLS_ANONYMIZE_POSTAL_CODES,
    CHURCHTOOLS_ANONYMIZE_FINANCE_AMOUNTS: env.CHURCHTOOLS_ANONYMIZE_FINANCE_AMOUNTS,
  })

  const instanceUrl = normalizeInstanceUrl(parsed.CHURCHTOOLS_BASE_URL)

  return {
    instanceUrl,
    apiBaseUrl: new URL('./api/', ensureTrailingSlash(instanceUrl)).toString(),
    loginToken: parsed.CHURCHTOOLS_LOGIN_TOKEN,
    academyLocale: parsed.CHURCHTOOLS_ACADEMY_LOCALE,
    anonymizePersonalData: parseBooleanFlag(
      'CHURCHTOOLS_ANONYMIZE_PERSONAL_DATA',
      parsed.CHURCHTOOLS_ANONYMIZE_PERSONAL_DATA,
      true,
    ),
    anonymizePostalCodes: parseBooleanFlag(
      'CHURCHTOOLS_ANONYMIZE_POSTAL_CODES',
      parsed.CHURCHTOOLS_ANONYMIZE_POSTAL_CODES,
      true,
    ),
    anonymizeFinanceAmounts: parseBooleanFlag(
      'CHURCHTOOLS_ANONYMIZE_FINANCE_AMOUNTS',
      parsed.CHURCHTOOLS_ANONYMIZE_FINANCE_AMOUNTS,
      true,
    ),
  }
}

function parseBooleanFlag(
  name: string,
  value: string | undefined,
  fallback: boolean,
): boolean {
  if (value === undefined) {
    return fallback
  }

  const normalized = value.trim().toLowerCase()

  if (['1', 'true', 'yes', 'on'].includes(normalized)) {
    return true
  }

  if (['0', 'false', 'no', 'off'].includes(normalized)) {
    return false
  }

  throw new Error(
    `${name} must be one of true, false, 1, 0, yes, no, on, off.`,
  )
}

function normalizeInstanceUrl(value: string): string {
  const url = new URL(value)

  if (url.pathname.endsWith('/api')) {
    url.pathname = url.pathname.slice(0, -4) || '/'
  }

  url.search = ''
  url.hash = ''

  return stripTrailingSlash(url.toString())
}

function ensureTrailingSlash(value: string): string {
  return value.endsWith('/') ? value : `${value}/`
}

function stripTrailingSlash(value: string): string {
  return value.endsWith('/') ? value.slice(0, -1) : value
}
