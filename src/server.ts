import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'

import { loadConfig } from './config.js'
import { loadBundledDocs } from './docs.js'
import { registerPrompts } from './prompts.js'
import { registerResources } from './resources.js'
import { registerTools } from './tools.js'
import { SERVER_NAME, SERVER_VERSION } from './version.js'

export async function createServer() {
  const config = loadConfig()
  const docs = await loadBundledDocs()
  const server = new McpServer({
    name: SERVER_NAME,
    version: SERVER_VERSION,
  })

  registerResources(server, config, docs)
  registerTools(server, config, docs)
  registerPrompts(server)

  return server
}
