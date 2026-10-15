import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'

import { ChurchToolsAcademyClient } from './academy.js'
import { ChurchToolsApiClient } from './churchtools.js'
import { asTextResult } from './format.js'
import { normalizeText, scoreText } from './search.js'
import { registerCalendarAppointmentTools } from './tools/calendarAppointments.js'
import type { DocsBundle, ServerConfig } from './types.js'

export function registerTools(
  server: McpServer,
  config: ServerConfig,
  docs: DocsBundle,
) {
  const apiClient = new ChurchToolsApiClient(config)
  const academyClient = new ChurchToolsAcademyClient(config.academyLocale)
  const liveApiDescription = config.anonymizePersonalData
    ? 'Make a live request against the configured ChurchTools instance using the server-configured login token. Use this to test endpoints, confirm data shapes, and extract data from the live system. Privacy: best-effort pseudonymization masks sensitive fields, URLs, and unclassified text; IDs and structural values remain visible. This does not guarantee complete anonymity. Person searches are restricted.'
    : 'Make a live request against the configured ChurchTools instance using the server-configured login token. Use this to test endpoints, confirm data shapes, and extract data from the live system.'

  server.registerTool(
    'churchtools_api_request',
    {
      title: 'Call the configured ChurchTools API',
      description: liveApiDescription,
      inputSchema: {
        method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD']).optional(),
        path: z.string().min(1),
        query: z
          .record(
            z.union([
              z.string(),
              z.number(),
              z.boolean(),
              z.array(z.union([z.string(), z.number(), z.boolean()])),
              z.null(),
            ]),
          )
          .optional(),
        headers: z.record(z.string()).optional(),
        body: z.any().optional(),
        maxResponseCharacters: z.number().int().positive().max(500000).optional(),
      },
    },
    async ({ method, path, query, headers, body, maxResponseCharacters }) =>
      asTextResult(
        await apiClient.request({
          method,
          path,
          query,
          headers,
          body,
          maxResponseCharacters,
        }),
      ),
  )

  registerCalendarAppointmentTools(server, apiClient)

  server.registerTool(
    'churchtools_search_api',
    {
      title: 'Search bundled ChurchTools API docs',
      description:
        'Search the bundled ChurchTools OpenAPI spec by endpoint path, tag, summary, description, or operation ID. Use this before calling the live API.',
      inputSchema: {
        query: z.string().min(1),
        limit: z.number().int().positive().max(50).optional(),
      },
    },
    async ({ query, limit }) => {
      const matches = docs.openapiIndex.operations
        .map((operation) => ({
          operation,
          score: scoreText(
            query,
            operation.path,
            operation.method,
            operation.operationId ?? undefined,
            operation.summary,
            operation.description,
            operation.tags.join(' '),
          ),
        }))
        .filter((entry) => entry.score > 0)
        .sort((left, right) => right.score - left.score)
        .slice(0, limit ?? 10)
        .map(({ operation, score }) => ({
          score,
          method: operation.method,
          path: operation.path,
          operationId: operation.operationId,
          summary: operation.summary,
          description: operation.description,
          tags: operation.tags,
          deprecated: operation.deprecated,
        }))

      return asTextResult({
        query,
        totalMatches: matches.length,
        matches,
      })
    },
  )

  server.registerTool(
    'churchtools_get_api_operation',
    {
      title: 'Get detailed ChurchTools API operation docs',
      description:
        'Fetch the detailed bundled OpenAPI record for a ChurchTools operation by operationId or by path and method.',
      inputSchema: {
        operationId: z.string().optional(),
        path: z.string().optional(),
        method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD']).optional(),
      },
    },
    async ({ operationId, path, method }) => {
      if (!operationId && !path) {
        throw new Error('Provide either operationId or path.')
      }

      const normalizedMethod = method?.toUpperCase()
      const matches = docs.openapiIndex.operations.filter((operation) => {
        if (operationId && operation.operationId !== operationId) {
          return false
        }

        if (path && operation.path !== path) {
          return false
        }

        if (normalizedMethod && operation.method !== normalizedMethod) {
          return false
        }

        return true
      })

      return asTextResult({
        requested: {
          operationId: operationId ?? null,
          path: path ?? null,
          method: normalizedMethod ?? null,
        },
        totalMatches: matches.length,
        matches,
      })
    },
  )

  server.registerTool(
    'churchtools_search_rights',
    {
      title: 'Search ChurchTools internal rights docs',
      description:
        'Search the bundled ChurchTools internal rights reference to find which rights are needed for a feature.',
      inputSchema: {
        query: z.string().min(1),
        module: z.string().optional(),
        limit: z.number().int().positive().max(25).optional(),
      },
    },
    async ({ query, module, limit }) => {
      const normalizedModule = module ? normalizeText(module).toLowerCase() : null
      const matches = docs.rightsIndex.features
        .filter((feature) => {
          return normalizedModule
            ? feature.module.toLowerCase() === normalizedModule
            : true
        })
        .map((feature) => ({
          feature,
          score: scoreText(
            query,
            feature.feature,
            feature.module,
            feature.terms.join(' '),
            feature.text,
          ),
        }))
        .filter((entry) => entry.score > 0)
        .sort((left, right) => right.score - left.score)
        .slice(0, limit ?? 8)
        .map(({ feature, score }) => ({
          score,
          module: feature.module,
          feature: feature.feature,
          terms: feature.terms,
          preview: feature.text.slice(0, 800),
        }))

      return asTextResult({
        query,
        module: module ?? null,
        totalMatches: matches.length,
        matches,
      })
    },
  )

  server.registerTool(
    'churchtools_get_rights_feature',
    {
      title: 'Get the required rights for a ChurchTools feature',
      description:
        'Return the best matching feature from the bundled internal rights reference, including the extracted rights path.',
      inputSchema: {
        query: z.string().min(1),
        module: z.string().optional(),
      },
    },
    async ({ query, module }) => {
      const normalizedModule = module ? normalizeText(module).toLowerCase() : null
      const rankedMatches = docs.rightsIndex.features
        .filter((feature) => {
          return normalizedModule
            ? feature.module.toLowerCase() === normalizedModule
            : true
        })
        .map((feature) => ({
          feature,
          score: scoreText(
            query,
            feature.feature,
            feature.module,
            feature.terms.join(' '),
            feature.text,
          ),
        }))
        .filter((entry) => entry.score > 0)
        .sort((left, right) => right.score - left.score)

      const [bestMatch, ...alternatives] = rankedMatches

      return asTextResult({
        query,
        module: module ?? null,
        bestMatch: bestMatch
          ? {
              score: bestMatch.score,
              module: bestMatch.feature.module,
              feature: bestMatch.feature.feature,
              terms: bestMatch.feature.terms,
              markdown: bestMatch.feature.markdown,
            }
          : null,
        alternatives: alternatives.slice(0, 5).map(({ feature, score }) => ({
          score,
          module: feature.module,
          feature: feature.feature,
        })),
      })
    },
  )

  server.registerTool(
    'churchtools_search_academy',
    {
      title: 'Search ChurchTools Academy',
      description:
        'Search the live ChurchTools Academy documentation to find guides, explanations, and operational workarounds.',
      inputSchema: {
        query: z.string().min(1),
        locale: z.string().min(2).optional(),
        limit: z.number().int().positive().max(25).optional(),
      },
    },
    async ({ query, locale, limit }) => {
      const results = await academyClient.search(query, limit ?? 10, locale ?? config.academyLocale)

      return asTextResult({
        query,
        locale: locale ?? config.academyLocale,
        totalMatches: results.length,
        results,
      })
    },
  )

  server.registerTool(
    'churchtools_read_academy_article',
    {
      title: 'Read a ChurchTools Academy article',
      description:
        'Fetch a ChurchTools Academy article by URL and return cleaned markdown so the model can inspect the full documentation content.',
      inputSchema: {
        url: z.string().url(),
      },
    },
    async ({ url }) => asTextResult(await academyClient.readArticle(url)),
  )
}
