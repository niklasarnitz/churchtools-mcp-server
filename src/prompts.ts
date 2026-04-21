import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'

export function registerPrompts(server: McpServer) {
  server.registerPrompt(
    'churchtools_investigate_problem',
    {
      title: 'Investigate a ChurchTools problem',
      description:
        'Reusable workflow for troubleshooting ChurchTools issues with API docs, rights docs, Academy search, and live API calls.',
      argsSchema: {
        problem: z.string().min(1),
        module: z.string().optional(),
      },
    },
    ({ problem, module }) => ({
      messages: [
        {
          role: 'user' as const,
          content: {
            type: 'text' as const,
            text: [
              `Investigate this ChurchTools problem: ${problem}`,
              module ? `Relevant module or area: ${module}` : null,
              'Use this workflow:',
              '1. Search ChurchTools Academy for existing guidance.',
              '2. Search the bundled OpenAPI docs for relevant endpoints.',
              '3. Search the internal rights documentation for required permissions.',
              '4. If needed, use live API requests against the configured instance to verify shapes or data.',
              '5. Summarize findings, include permission requirements, and call out any mismatches between docs and live behavior.',
            ]
              .filter(Boolean)
              .join('\n'),
          },
        },
      ],
    }),
  )

  server.registerPrompt(
    'churchtools_validate_api_shape',
    {
      title: 'Validate a ChurchTools API shape',
      description:
        'Compare OpenAPI docs with a live ChurchTools endpoint response for a specific path or operation.',
      argsSchema: {
        target: z.string().min(1),
      },
    },
    ({ target }) => ({
      messages: [
        {
          role: 'user' as const,
          content: {
            type: 'text' as const,
            text: [
              `Validate the ChurchTools API shape for: ${target}`,
              'Use the API search tools to find the relevant OpenAPI operation first.',
              'Then inspect the operation details and call the live endpoint if the configured instance can confirm the shape.',
              'Highlight any discrepancies in fields, nullability, nesting, pagination, or response envelopes.',
            ].join('\n'),
          },
        },
      ],
    }),
  )

  server.registerPrompt(
    'churchtools_check_permissions',
    {
      title: 'Check required ChurchTools permissions',
      description:
        'Find the ChurchTools internal rights needed for a feature and explain how to verify them.',
      argsSchema: {
        feature: z.string().min(1),
      },
    },
    ({ feature }) => ({
      messages: [
        {
          role: 'user' as const,
          content: {
            type: 'text' as const,
            text: [
              `Find the ChurchTools internal permissions required for this feature: ${feature}`,
              'Search the bundled rights reference for the closest matching function name.',
              'Return the relevant rights and explain any alternative permission paths if they exist.',
              'If the feature is user-facing, also search ChurchTools Academy for operational guidance or setup notes.',
            ].join('\n'),
          },
        },
      ],
    }),
  )
}
