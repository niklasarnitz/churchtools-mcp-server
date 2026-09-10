import assert from 'node:assert/strict'
import test from 'node:test'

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
      assert.equal(result.headers['x-request-id'], 'request-123')
    }
  } finally {
    globalThis.fetch = originalFetch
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
