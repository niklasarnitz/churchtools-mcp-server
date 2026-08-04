import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'

import type { DocsBundle, ServerConfig } from './types.js'

export function registerResources(
  server: McpServer,
  config: ServerConfig,
  docs: DocsBundle,
) {
  server.registerResource(
    'churchtools-server-config',
    'churchtools://config/server',
    {
      title: 'ChurchTools server configuration',
      description: 'Resolved ChurchTools instance configuration without secrets.',
      mimeType: 'application/json',
    },
    async () => ({
      contents: [
        {
          uri: 'churchtools://config/server',
          mimeType: 'application/json',
          text: JSON.stringify(
            {
              instanceUrl: config.instanceUrl,
              apiBaseUrl: config.apiBaseUrl,
              academyLocale: config.academyLocale,
              anonymizePersonalData: config.anonymizePersonalData,
              anonymizePostalCodes: config.anonymizePostalCodes,
              anonymizeFinanceAmounts: config.anonymizeFinanceAmounts,
            },
            null,
            2,
          ),
        },
      ],
    }),
  )

  server.registerResource(
    'churchtools-openapi-yaml',
    'churchtools://docs/openapi.yaml',
    {
      title: 'ChurchTools OpenAPI YAML',
      description: 'Bundled raw ChurchTools OpenAPI specification consumed at build time.',
      mimeType: 'application/yaml',
    },
    async () => ({
      contents: [
        {
          uri: 'churchtools://docs/openapi.yaml',
          mimeType: 'application/yaml',
          text: docs.openapiYaml,
        },
      ],
    }),
  )

  server.registerResource(
    'churchtools-openapi-index',
    'churchtools://docs/openapi-index.json',
    {
      title: 'ChurchTools OpenAPI index',
      description: 'Search-oriented JSON index of ChurchTools OpenAPI operations.',
      mimeType: 'application/json',
    },
    async () => ({
      contents: [
        {
          uri: 'churchtools://docs/openapi-index.json',
          mimeType: 'application/json',
          text: JSON.stringify(docs.openapiIndex, null, 2),
        },
      ],
    }),
  )

  server.registerResource(
    'churchtools-auth-rights-markdown',
    'churchtools://docs/auth-rights.md',
    {
      title: 'ChurchTools internal rights reference',
      description: 'Bundled markdown version of the ChurchTools internal rights documentation.',
      mimeType: 'text/markdown',
    },
    async () => ({
      contents: [
        {
          uri: 'churchtools://docs/auth-rights.md',
          mimeType: 'text/markdown',
          text: docs.authRightsMarkdown,
        },
      ],
    }),
  )

  server.registerResource(
    'churchtools-auth-rights-html',
    'churchtools://docs/auth-rights.html',
    {
      title: 'ChurchTools internal rights HTML',
      description: 'Bundled raw HTML version of the ChurchTools internal rights documentation.',
      mimeType: 'text/html',
    },
    async () => ({
      contents: [
        {
          uri: 'churchtools://docs/auth-rights.html',
          mimeType: 'text/html',
          text: docs.authRightsHtml,
        },
      ],
    }),
  )
}
