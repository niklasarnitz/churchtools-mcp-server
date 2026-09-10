import { execFile } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'

import * as cheerio from 'cheerio'
import { NodeHtmlMarkdown } from 'node-html-markdown'
import YAML from 'yaml'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(__dirname, '..')
const generatedDir = path.join(projectRoot, 'generated')
const execFileAsync = promisify(execFile)

const OPENAPI_SOURCE = process.env.CHURCHTOOLS_OPENAPI_SOURCE
const CHURCHTOOLS_REPOSITORY =
  process.env.CHURCHTOOLS_REPOSITORY ?? path.resolve(projectRoot, '../churchtools')

const AUTHDOC_URL =
  process.env.CHURCHTOOLS_AUTHDOC_URL ??
  'https://academy-assets.church.tools/system/runtime/authdoc.html'

const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete', 'options', 'head']

await fs.mkdir(generatedDir, { recursive: true })

const openapiYaml = await loadOpenApiYaml()

const authdocHtmlResponse = await fetch(AUTHDOC_URL)

if (!authdocHtmlResponse.ok) {
  throw new Error(
    `Failed to download ChurchTools auth documentation from ${AUTHDOC_URL}: ${authdocHtmlResponse.status} ${authdocHtmlResponse.statusText}`,
  )
}

const authdocHtml = await authdocHtmlResponse.text()

const openapiDocument = removeHiddenOperations(YAML.parse(openapiYaml))
const filteredOpenapiYaml = YAML.stringify(openapiDocument)
const openapiIndex = buildOpenApiIndex(openapiDocument)
const authdocBundle = buildAuthdocBundle(authdocHtml)

await Promise.all([
  fs.writeFile(path.join(generatedDir, 'openapi.yaml'), filteredOpenapiYaml),
  fs.writeFile(
    path.join(generatedDir, 'openapi-index.json'),
    JSON.stringify(openapiIndex, null, 2),
  ),
  fs.writeFile(path.join(generatedDir, 'auth-rights.html'), authdocHtml),
  fs.writeFile(path.join(generatedDir, 'auth-rights.md'), authdocBundle.markdown),
  fs.writeFile(
    path.join(generatedDir, 'auth-rights-index.json'),
    JSON.stringify(authdocBundle.index, null, 2),
  ),
])

console.log(`Generated ChurchTools assets in ${generatedDir}`)

async function loadOpenApiYaml() {
  if (OPENAPI_SOURCE) {
    return fs.readFile(OPENAPI_SOURCE, 'utf8').catch((error) => {
      throw new Error(
        `Unable to read ChurchTools OpenAPI source at ${OPENAPI_SOURCE}. ` +
          `Original error: ${error instanceof Error ? error.message : String(error)}`,
      )
    })
  }

  try {
    await execFileAsync('git', ['-C', CHURCHTOOLS_REPOSITORY, 'fetch', 'origin', 'master'])
    const [{ stdout: openapi }, { stdout: revision }] = await Promise.all([
      execFileAsync(
        'git',
        ['-C', CHURCHTOOLS_REPOSITORY, 'show', 'FETCH_HEAD:docs/openApi/openapi.yaml'],
        { maxBuffer: 10 * 1024 * 1024 },
      ),
      execFileAsync('git', ['-C', CHURCHTOOLS_REPOSITORY, 'rev-parse', '--short', 'FETCH_HEAD']),
    ])

    console.log(`Using ChurchTools OpenAPI from origin/master at ${revision.trim()}`)
    return openapi
  } catch (error) {
    throw new Error(
      `Unable to update ChurchTools master in ${CHURCHTOOLS_REPOSITORY} and read docs/openApi/openapi.yaml. ` +
        'Set CHURCHTOOLS_REPOSITORY to an accessible ChurchTools checkout or ' +
        'CHURCHTOOLS_OPENAPI_SOURCE to a specific file. ' +
        `Original error: ${error instanceof Error ? error.message : String(error)}`,
    )
  }
}

function removeHiddenOperations(openapiDocument) {
  const paths = openapiDocument?.paths ?? {}
  const filteredPaths = {}

  for (const [pathName, pathItem] of Object.entries(paths)) {
    const nextPathItem = {}

    for (const [key, value] of Object.entries(pathItem ?? {})) {
      if (!HTTP_METHODS.includes(key)) {
        nextPathItem[key] = value
        continue
      }

      if (!isHiddenOperation(pathName, value)) {
        nextPathItem[key] = value
      }
    }

    const hasOperation = HTTP_METHODS.some((method) => nextPathItem[method])

    if (hasOperation) {
      filteredPaths[pathName] = nextPathItem
    }
  }

  return {
    ...openapiDocument,
    paths: filteredPaths,
    tags: Array.isArray(openapiDocument?.tags)
      ? openapiDocument.tags.filter((tag) => normalizeInlineText(tag?.name) !== 'Hidden')
      : [],
  }
}

function isHiddenOperation(pathName, operation) {
  if (String(pathName).includes('/hidden')) {
    return true
  }

  return Array.isArray(operation?.tags)
    ? operation.tags.some((tag) => normalizeInlineText(tag) === 'Hidden')
    : false
}

function buildOpenApiIndex(openapiDocument) {
  const paths = openapiDocument?.paths ?? {}
  const operations = []

  for (const [pathName, pathItem] of Object.entries(paths)) {
    const sharedParameters = Array.isArray(pathItem?.parameters)
      ? pathItem.parameters
      : []

    for (const method of HTTP_METHODS) {
      const operation = pathItem?.[method]

      if (!operation) {
        continue
      }

      operations.push({
        method: method.toUpperCase(),
        path: pathName,
        operationId: operation.operationId ?? null,
        summary: normalizeInlineText(operation.summary),
        description: normalizeInlineText(operation.description),
        tags: Array.isArray(operation.tags) ? operation.tags : [],
        deprecated: Boolean(operation.deprecated),
        security: operation.security ?? openapiDocument.security ?? [],
        details: {
          summary: operation.summary ?? null,
          description: operation.description ?? null,
          operationId: operation.operationId ?? null,
          tags: Array.isArray(operation.tags) ? operation.tags : [],
          deprecated: Boolean(operation.deprecated),
          parameters: [...sharedParameters, ...(operation.parameters ?? [])],
          requestBody: operation.requestBody ?? null,
          responses: operation.responses ?? {},
          security: operation.security ?? openapiDocument.security ?? [],
        },
      })
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    info: {
      title: openapiDocument?.info?.title ?? 'ChurchTools REST API',
      version: openapiDocument?.info?.version ?? null,
      description: normalizeInlineText(openapiDocument?.info?.description),
    },
    servers: Array.isArray(openapiDocument?.servers) ? openapiDocument.servers : [],
    tags: Array.isArray(openapiDocument?.tags)
      ? openapiDocument.tags.map((tag) => ({
          name: tag?.name ?? '',
          description: normalizeInlineText(tag?.description),
        }))
      : [],
    security: openapiDocument?.security ?? [],
    operations,
  }
}

function buildAuthdocBundle(authdocHtml) {
  const $ = cheerio.load(authdocHtml)

  $('script, style, .tab-bar, #alleModule, .searchcontainer').remove()

  const pageTitle = normalizeInlineText($('body > h1').first().text())
  const introParagraphs = $('body > p')
    .toArray()
    .map((element) => normalizeInlineText($(element).text()))
    .filter(Boolean)

  const features = []
  $('.tab-content')
    .toArray()
    .filter((element) => (element.attribs?.id ?? '') !== 'alleModule')
    .forEach((moduleElement) => {
      const moduleRoot = $(moduleElement)
      const moduleName =
        normalizeInlineText(moduleRoot.children('h1').first().text()) ||
        normalizeInlineText(moduleRoot.attr('id') ?? 'Unknown Module')

      moduleRoot.children('h2').each((_, featureHeading) => {
        const featureName = normalizeInlineText($(featureHeading).text())

        if (!featureName) {
          return
        }

        const snippetHtml = $(featureHeading)
          .nextUntil('h2')
          .toArray()
          .map((node) => $.html(node))
          .join('\n')

        const terms = extractTerms(snippetHtml)
        const fallbackText = normalizeBlockText(
          NodeHtmlMarkdown.translate(snippetHtml.replaceAll('<br/>', '<br>')),
        )
        const text = [featureName, ...terms, fallbackText].filter(Boolean).join('\n')

        const markdown = renderAuthFeatureMarkdown({
          module: moduleName,
          feature: featureName,
          terms,
          fallbackText,
        })

        features.push({
          module: moduleName,
          feature: featureName,
          terms,
          text,
          markdown,
        })
      })
    })

  const markdown = [
    `# ${pageTitle}`,
    '',
    ...introParagraphs.map((paragraph) => `${paragraph}\n`),
    ...features.map((feature) => feature.markdown),
  ].join('\n')

  return {
    markdown,
    index: {
      generatedAt: new Date().toISOString(),
      sourceUrl: AUTHDOC_URL,
      title: pageTitle,
      intro: introParagraphs,
      features,
    },
  }
}

function renderAuthFeatureMarkdown({ module, feature, terms, fallbackText }) {
  const lines = [
    `## ${feature}`,
    '',
    `Module: ${module}`,
    '',
  ]

  if (terms.length > 0) {
    lines.push('Relevant rights and path elements:')
    lines.push('')

    for (const term of terms) {
      lines.push(`- ${term}`)
    }

    lines.push('')
  }

  if (fallbackText) {
    lines.push('Extracted text:')
    lines.push('')
    lines.push(fallbackText)
    lines.push('')
  }

  return lines.join('\n')
}

function extractTerms(snippetHtml) {
  const $ = cheerio.load(`<div>${snippetHtml}</div>`)
  const uniqueTerms = new Set()

  $('.term, .term strong, kbd, table tr').each((_, element) => {
    const text = normalizeInlineText($(element).text())

    if (text) {
      uniqueTerms.add(text)
    }
  })

  return [...uniqueTerms]
}

function normalizeInlineText(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
}

function normalizeBlockText(value) {
  return String(value ?? '')
    .replace(/\r/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
