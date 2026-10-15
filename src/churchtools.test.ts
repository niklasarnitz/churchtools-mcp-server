import assert from 'node:assert/strict'
import http from 'node:http'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

import { ChurchToolsApiClient } from './churchtools.js'
import type { ServerConfig } from './types.js'

test('omits set-cookie response headers regardless of personal data anonymization', async () => {
  const originalFetch = globalThis.fetch

  globalThis.fetch = async () =>
    new Response(JSON.stringify({ data: [] }), {
      headers: {
        'content-type': 'application/json',
        'set-cookie': 'session=secret-session-token; HttpOnly; Secure',
        'x-request-id': 'request-123',
      },
    })

  try {
    for (const anonymizePersonalData of [true, false]) {
      const config: ServerConfig = {
        instanceUrl: 'https://demo.churchtools.de',
        apiBaseUrl: 'https://demo.churchtools.de/api',
        loginToken: 'login-token',
        academyLocale: 'de',
        anonymizePersonalData,
        anonymizePostalCodes: true,
        anonymizeFinanceAmounts: true,
      }
      const client = new ChurchToolsApiClient(config)

      const result = await client.request({
        method: 'GET',
        path: '/status',
        query: undefined,
        headers: undefined,
        body: undefined,
        maxResponseCharacters: undefined,
      })

      assert.equal(result.headers['set-cookie'], undefined)
      assert.equal(result.headers['x-request-id'], anonymizePersonalData ? undefined : 'request-123')
    }
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('protects the complete MCP output and request boundary with synthetic HTTP fixtures', async (t) => {
  let fixture: unknown = {}
  let status = 200
  let headers: Record<string, string> = {}
  t.beforeEach(() => { fixture = {}; status = 200; headers = {} })
  const requests: Array<{ path: string; method: string; body: string }> = []
  const upstream = http.createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    requests.push({ path: req.url ?? '', method: req.method ?? '', body })
    res.writeHead(status, { 'content-type': 'application/json', ...headers })
    res.end(JSON.stringify(fixture))
  })
  await new Promise<void>((resolve) => upstream.listen(0, '127.0.0.1', resolve))
  const address = upstream.address()
  assert.ok(address && typeof address !== 'string')
  const baseUrl = `http://127.0.0.1:${address.port}`
  const client = new Client({ name: 'privacy-regression', version: '1.0.0' })
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ['--import', 'tsx', fileURLToPath(new URL('./index.ts', import.meta.url))],
    stderr: 'pipe',
    env: {
      PATH: process.env.PATH ?? '',
      CHURCHTOOLS_BASE_URL: baseUrl,
      CHURCHTOOLS_LOGIN_TOKEN: 'SYNTHETIC-NOT-A-REAL-TOKEN',
      CHURCHTOOLS_ANONYMIZE_PERSONAL_DATA: 'true',
      CHURCHTOOLS_ANONYMIZE_POSTAL_CODES: 'true',
      CHURCHTOOLS_ANONYMIZE_FINANCE_AMOUNTS: 'true',
    },
  })
  const call = (args: Record<string, unknown> = {}) => client.callTool({
    name: 'churchtools_api_request',
    arguments: { path: '/privacy-fixture', ...args },
  })
  const unpack = (result: Awaited<ReturnType<typeof call>>) => {
    assert.ok(!result.isError, JSON.stringify(result))
    assert.ok(Array.isArray(result.content))
    const text = result.content.filter((part) => part.type === 'text')
      .map((part) => part.text).join('\n')
    assert.ok(text)
    return JSON.parse(text)
  }
  const assertPrivate = (value: unknown) => {
    assert.doesNotMatch(JSON.stringify(value), /93847|fixture@example\.invalid/)
  }

  try {
    await client.connect(transport)
    await t.test('#10: isolated fields, calendars, free text, dynamic keys and JSON errors', async () => {
      fixture = { data: [
        { email: 'fixture@example.invalid' }, { phone: '+49 555 938470' },
        { street: 'Synthetic Road 93847' }, { firstName: 'SyntheticFirst93847' },
        { displayName: 'Synthetic Display93847' }, { id: 7, firstName: 'SyntheticFirst93847' },
        { id: 8, type: 'personal', name: 'Synthetic Calendar93847', nameTranslated: 'Synthetic Calendar93847',
          randomUrl: 'CAPABILITY-93847', iCalSourceUrl: 'https://example.invalid/93847.ics' },
      ], description: 'Synthetic Person93847, +49 555 938470',
        'Synthetic Person93847': 1, 'Synthetic Secret93847': ['SYNTHETIC-93847'] }
      const result = unpack(await call())
      assert.equal(result.anonymization.enabled, true)
      assert.equal(result.body.data[5].id, 7)
      assertPrivate(result)
      status = 400
      fixture = { error: { detail: 'Synthetic Person93847, +49 555 938470' } }
      const errorResult = unpack(await call())
      assert.equal(errorResult.status, 400)
      assertPrivate(errorResult)
      status = 200
    })
    await t.test('#11: credential containers and contact values of different JSON types', async () => {
      fixture = { token: ['SYNTHETIC-93847', ['SYNTHETIC-93847']],
        accessToken: { value: 'SYNTHETIC-93847' }, authorization: 'Bearer SYNTHETIC-93847',
        refreshToken: 'SYNTHETIC-93847', tokenEnabled: true,
        person: { domainType: 'person', phone: 49555938470, mobile: [49555938471],
          email: { value: 'fixture@example.invalid' }, phoneWork: '+49 555 938472' } }
      const result = unpack(await call())
      assertPrivate(result)
      assert.equal(result.body.tokenEnabled, true)
      assert.equal(result.body.person.domainType, 'person')
    })
    await t.test('#12: both representations of financial amounts and account names', async () => {
      fixture = { data: [
        { amount: '93847.61', documentDate: '2026-09-10', note: '', name: 'Synthetic Account93847' },
        { amount: 93847.61, documentDate: '2026-09-10', note: '' },
      ] }
      const result = unpack(await call())
      assert.equal(result.anonymization.financeAmountsAnonymized, true)
      assert.equal(typeof result.body.data[0].amount, 'string')
      assert.equal(typeof result.body.data[1].amount, 'number')
      assertPrivate(result)
    })
    await t.test('#13: query, path, headers and body URLs do not leak into output', async () => {
      headers = { 'x-user-email': 'fixture@example.invalid', 'set-cookie': 'session=SYNTHETIC-93847' }
      fixture = { domainType: 'person', frontendUrl: 'https://example.invalid/93847?token=SYNTHETIC-93847#93847' }
      const result = unpack(await call({ path: '/privacy-fixture/93847', query: { audit: 'SYNTHETIC-93847' } }))
      assertPrivate(result)
      assert.deepEqual(result.headers, { 'content-type': 'application/json' })
      assert.equal(requests.at(-1)?.path, '/api/privacy-fixture/93847?audit=SYNTHETIC-93847')
      headers = {}
    })
    await t.test('#14: member name searches are rejected before HTTP, ordinary listing works', async () => {
      fixture = { data: [] }
      const before = requests.length
      for (const method of ['GET', 'HEAD']) {
        for (const path of ['/groups/7/members', '/groups/7/memberids', '/api/groups/7/%6dembers/']) {
          for (const key of ['query', 'person_firstName', 'custom_note', 'comment']) {
            const result = await call({ method, path, query: { [key]: 'Synthetic93847' } })
            assert.equal(result.isError, true)
          }
        }
      }
      assert.equal((await call({ path: '/persons', query: { firstName: 'Synthetic93847' } })).isError, true)
      assert.equal((await call({ path: '/search', query: { 'domain_types[]': ['person'], query: 'Synthetic93847' } })).isError, true)
      assert.equal(requests.length, before)
      unpack(await call({ path: '/groups/7/members', query: { limit: 1, 'person_id[]': [7], 'personFields[]': ['firstName'] } }))
      assert.equal(requests.length, before + 1)
    })
    await t.test('#15: normalized API boundary and redirects cannot escape', async () => {
      const before = requests.length
      for (const path of ['/api/../privacy-fixture', '/api-sibling/privacy-fixture',
        `${baseUrl}/api-sibling/privacy-fixture`, '/api/%2e%2e/privacy-fixture',
        '/api/%2e%2e%2fprivacy-fixture', '/api/%252e%252e/privacy-fixture',
        '/api/..\\privacy-fixture', 'https://example.invalid/api/status']) {
        assert.equal((await call({ path })).isError, true, path)
      }
      assert.equal(requests.length, before)
      for (const path of ['/api', '/api/status', '/status', `${baseUrl}/api/status`]) {
        unpack(await call({ path }))
        assert.match(requests.at(-1)?.path ?? '', /^\/api(?:\/|$)/)
      }
      status = 307
      headers = { location: `${baseUrl}/outside-api` }
      const redirectBefore = requests.length
      const result = unpack(await call())
      assert.equal(result.status, 307)
      assert.equal(requests.length, redirectBefore + 1)
      status = 200
      headers = {}
    })
    await t.test('#16: calendar creation does not echo its request, even with a clean upstream reply', async () => {
      fixture = { data: { id: 7 } }
      const result = unpack(await client.callTool({ name: 'churchtools_create_calendar_appointment', arguments: {
        calendarId: 7, title: 'Synthetic Person93847', description: 'Synthetic Road93847',
        startDate: '2026-09-10T10:00:00Z', endDate: '2026-09-10T11:00:00Z',
      } }))
      assert.equal(result.created, true)
      assert.equal(result.requestBody, undefined)
      assert.deepEqual(result.response.body, fixture)
      assertPrivate(result)
      assert.equal(requests.at(-1)?.method, 'POST')
      assert.equal(JSON.parse(requests.at(-1)!.body).title, 'Synthetic Person93847')
    })
    await t.test('disabling anonymization preserves original data and permits member searches, but not API escapes', async () => {
      const unprotected = new Client({ name: 'privacy-opt-out-regression', version: '1.0.0' })
      const unprotectedTransport = new StdioClientTransport({
        command: process.execPath,
        args: ['--import', 'tsx', fileURLToPath(new URL('./index.ts', import.meta.url))],
        stderr: 'pipe',
        env: {
          PATH: process.env.PATH ?? '',
          CHURCHTOOLS_BASE_URL: baseUrl,
          CHURCHTOOLS_LOGIN_TOKEN: 'SYNTHETIC-NOT-A-REAL-TOKEN',
          CHURCHTOOLS_ANONYMIZE_PERSONAL_DATA: 'false',
        },
      })
      try {
        await unprotected.connect(unprotectedTransport)
        fixture = { email: 'fixture@example.invalid', amount: '93847.61', token: ['SYNTHETIC-93847'] }
        headers = { 'x-user-email': 'fixture@example.invalid', 'set-cookie': 'session=SYNTHETIC-93847' }
        const result = unpack(await unprotected.callTool({ name: 'churchtools_api_request', arguments: {
          path: '/groups/7/members', query: { query: 'Synthetic93847' },
        } }))
        assert.equal(result.anonymization.enabled, false)
        assert.deepEqual(result.body, fixture)
        assert.equal(result.headers['x-user-email'], 'fixture@example.invalid')
        assert.equal(result.headers['set-cookie'], undefined)
        assert.match(result.url, /query=Synthetic93847/)
        const before = requests.length
        const rejected = await unprotected.callTool({ name: 'churchtools_api_request', arguments: { path: '/api/../outside-api' } })
        assert.equal(rejected.isError, true)
        assert.equal(requests.length, before)
      } finally {
        await unprotected.close()
      }
    })
  } finally {
    await client.close()
    await new Promise<void>((resolve, reject) => upstream.close((error) => error ? reject(error) : resolve()))
  }
})

test('blocks person search oracles while allowing non-person global searches', async () => {
  const originalFetch = globalThis.fetch
  const requestedUrls: string[] = []

  globalThis.fetch = async (input) => {
    requestedUrls.push(String(input))
    return new Response(JSON.stringify({ data: [] }), {
      headers: { 'content-type': 'application/json' },
    })
  }

  const createClient = (anonymizePersonalData: boolean) =>
    new ChurchToolsApiClient({
      instanceUrl: 'https://demo.churchtools.de',
      apiBaseUrl: 'https://demo.churchtools.de/api',
      loginToken: 'login-token',
      academyLocale: 'de',
      anonymizePersonalData,
      anonymizePostalCodes: true,
      anonymizeFinanceAmounts: true,
    })
  const request = (
    client: ChurchToolsApiClient,
    path: string,
    query?: Record<string, string | string[]>,
  ) =>
    client.request({
      method: 'GET',
      path,
      query,
      headers: undefined,
      body: undefined,
      maxResponseCharacters: undefined,
    })

  try {
    const protectedClient = createClient(true)

    await assert.rejects(
      request(protectedClient, '/search', { query: 'ma' }),
      /Person searches are unavailable when personal data anonymization is enabled/,
    )
    await assert.rejects(
      request(protectedClient, '/search?query=ma&domain_types%5B%5D=person'),
      /Person searches are unavailable when personal data anonymization is enabled/,
    )
    await assert.rejects(
      request(protectedClient, '/search?query=ma&domain_types=group'),
      /Person searches are unavailable when personal data anonymization is enabled/,
    )
    await assert.rejects(
      request(protectedClient, '/api/%73earch?query=ma&domain_types%5B%5D=person'),
      /Person searches are unavailable when personal data anonymization is enabled/,
    )
    await assert.rejects(
      request(protectedClient, '/persons', { firstName: 'Ma' }),
      /Person searches are unavailable when personal data anonymization is enabled/,
    )
    await assert.rejects(
      request(protectedClient, '/persons?birthday_before=2000-01-01'),
      /Person searches are unavailable when personal data anonymization is enabled/,
    )

    await request(protectedClient, '/search', {
      query: 'worship',
      'domain_types[]': ['group', 'song'],
    })
    await request(protectedClient, '/persons', { 'status_ids[]': ['1'] })
    await request(createClient(false), '/search', { query: 'ma' })

    assert.equal(requestedUrls.length, 3)
    assert.match(requestedUrls[0] ?? '', /domain_types%5B%5D=group/)
    assert.match(requestedUrls[0] ?? '', /domain_types%5B%5D=song/)
  } finally {
    globalThis.fetch = originalFetch
  }
})
