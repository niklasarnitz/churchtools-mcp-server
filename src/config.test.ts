import assert from 'node:assert/strict'
import test from 'node:test'

import { loadConfig } from './config.js'

test('loadConfig defaults anonymization flags to true', () => {
  const config = loadConfig({
    CHURCHTOOLS_BASE_URL: 'https://demo.churchtools.de',
    CHURCHTOOLS_LOGIN_TOKEN: 'secret-token',
  })

  assert.equal(config.anonymizePersonalData, true)
  assert.equal(config.anonymizePostalCodes, true)
  assert.equal(config.anonymizeFinanceAmounts, true)
})

test('loadConfig parses custom boolean flags for postal codes and finance amounts', () => {
  const config = loadConfig({
    CHURCHTOOLS_BASE_URL: 'https://demo.churchtools.de',
    CHURCHTOOLS_LOGIN_TOKEN: 'secret-token',
    CHURCHTOOLS_ANONYMIZE_POSTAL_CODES: 'false',
    CHURCHTOOLS_ANONYMIZE_FINANCE_AMOUNTS: 'off',
  })

  assert.equal(config.anonymizePersonalData, true)
  assert.equal(config.anonymizePostalCodes, false)
  assert.equal(config.anonymizeFinanceAmounts, false)
})

test('loadConfig throws on invalid boolean flag', () => {
  assert.throws(
    () =>
      loadConfig({
        CHURCHTOOLS_BASE_URL: 'https://demo.churchtools.de',
        CHURCHTOOLS_LOGIN_TOKEN: 'secret-token',
        CHURCHTOOLS_ANONYMIZE_POSTAL_CODES: 'maybe',
      }),
    /CHURCHTOOLS_ANONYMIZE_POSTAL_CODES must be one of/,
  )
})
