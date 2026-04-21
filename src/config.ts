import { z } from 'zod'

import type { ServerConfig } from './types.js'

const envSchema = z.object({
  CHURCHTOOLS_BASE_URL: z.string().url(),
  CHURCHTOOLS_LOGIN_TOKEN: z.string().min(1),
  CHURCHTOOLS_ACADEMY_LOCALE: z.string().min(2).default('de'),
})

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const parsed = envSchema.parse({
    CHURCHTOOLS_BASE_URL: env.CHURCHTOOLS_BASE_URL,
    CHURCHTOOLS_LOGIN_TOKEN: env.CHURCHTOOLS_LOGIN_TOKEN,
    CHURCHTOOLS_ACADEMY_LOCALE: env.CHURCHTOOLS_ACADEMY_LOCALE ?? 'de',
  })

  const instanceUrl = normalizeInstanceUrl(parsed.CHURCHTOOLS_BASE_URL)

  return {
    instanceUrl,
    apiBaseUrl: new URL('./api/', ensureTrailingSlash(instanceUrl)).toString(),
    loginToken: parsed.CHURCHTOOLS_LOGIN_TOKEN,
    academyLocale: parsed.CHURCHTOOLS_ACADEMY_LOCALE,
  }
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
