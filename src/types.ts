export interface ServerConfig {
  instanceUrl: string
  apiBaseUrl: string
  loginToken: string
  academyLocale: string
  anonymizePersonalData: boolean
  anonymizePostalCodes: boolean
  anonymizeFinanceAmounts: boolean
}

export interface OpenApiOperationRecord {
  method: string
  path: string
  operationId: string | null
  summary: string
  description: string
  tags: string[]
  deprecated: boolean
  security: unknown
  details: {
    summary: string | null
    description: string | null
    operationId: string | null
    tags: string[]
    deprecated: boolean
    parameters: unknown[]
    requestBody: unknown
    responses: Record<string, unknown>
    security: unknown
  }
}

export interface OpenApiIndex {
  generatedAt: string
  info: {
    title: string
    version: string | null
    description: string
  }
  servers: unknown[]
  tags: Array<{
    name: string
    description: string
  }>
  security: unknown
  operations: OpenApiOperationRecord[]
}

export interface RightsFeatureRecord {
  module: string
  feature: string
  terms: string[]
  text: string
  markdown: string
}

export interface RightsIndex {
  generatedAt: string
  sourceUrl: string
  title: string
  intro: string[]
  features: RightsFeatureRecord[]
}

export interface DocsBundle {
  openapiYaml: string
  openapiIndex: OpenApiIndex
  authRightsHtml: string
  authRightsMarkdown: string
  rightsIndex: RightsIndex
}

export interface AcademySearchResult {
  title: string
  postType: string
  permalink: string
  taxonomies: string
}
