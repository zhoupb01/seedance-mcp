#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import { loadConfig } from "./config.js"
import { createSeedanceServer } from "./server.js"

async function main() {
    const config = loadConfig()
    const server = createSeedanceServer(config)
    const transport = new StdioServerTransport()
    await server.connect(transport)
}

main().catch((error) => {
    console.error("[seedance-mcp] Fatal error:", error)
    process.exit(1)
})
