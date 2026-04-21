import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import type { DocsBundle, OpenApiIndex, RightsIndex } from './types.js'

const moduleDir = path.dirname(fileURLToPath(import.meta.url))
const generatedDir = path.resolve(moduleDir, '../generated')

export async function loadBundledDocs(): Promise<DocsBundle> {
  const [openapiYaml, openapiIndex, authRightsHtml, authRightsMarkdown, rightsIndex] =
    await Promise.all([
      readTextFile('openapi.yaml'),
      readJsonFile<OpenApiIndex>('openapi-index.json'),
      readTextFile('auth-rights.html'),
      readTextFile('auth-rights.md'),
      readJsonFile<RightsIndex>('auth-rights-index.json'),
    ])

  return {
    openapiYaml,
    openapiIndex,
    authRightsHtml,
    authRightsMarkdown,
    rightsIndex,
  }
}

async function readTextFile(fileName: string): Promise<string> {
  return fs.readFile(path.join(generatedDir, fileName), 'utf8').catch((error) => {
    throw new Error(
      `Unable to read generated asset ${fileName}. Run npm run generate or npm run build first. ` +
        `Original error: ${error instanceof Error ? error.message : String(error)}`,
    )
  })
}

async function readJsonFile<T>(fileName: string): Promise<T> {
  const contents = await readTextFile(fileName)
  return JSON.parse(contents) as T
}
