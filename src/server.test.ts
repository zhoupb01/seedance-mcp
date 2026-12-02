import { describe, expect, test } from "bun:test"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js"
import type { SeedanceConfig } from "./config.js"
import { createSeedanceServer } from "./server.js"

const testConfig: SeedanceConfig = {
    apiKey: "test-key",
    baseUrl: "https://ark.cn-beijing.volces.com",
    defaultModel: "doubao-seedance-2-0-260128",
    defaultWatermark: false,
    defaultDownloadDir: "/tmp",
}

describe("MCP server integration", () => {
    test("registers all 5 Seedance tools and executes create/get via MCP", async () => {
        const mockFetch = (async (input: string | URL | Request, init?: RequestInit) => {
            const url = String(input)
            if (init?.method === "POST" && url.endsWith("/tasks")) {
                return new Response(JSON.stringify({ id: "cgt-999", status: "queued" }), { status: 200 })
            }
            if (init?.method === "GET" && url.endsWith("/tasks/cgt-999")) {
                return new Response(
                    JSON.stringify({
                        id: "cgt-999",
                        status: "succeeded",
                        content: { video_url: "https://cdn.example.com/999.mp4" },
                    }),
                    { status: 200 },
                )
            }
            return new Response("not found", { status: 404 })
        }) as unknown as typeof fetch

        const server = createSeedanceServer(testConfig, { fetchImpl: mockFetch })
        const client = new Client({ name: "test-client", version: "1.0.0" })
        const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()

        await Promise.all([server.connect(serverTransport), client.connect(clientTransport)])

        const listed = await client.listTools()
        const names = listed.tools.map((tool) => tool.name).sort()
        expect(names).toEqual([
            "seedance_cancel_task",
            "seedance_create_task",
            "seedance_download_video",
            "seedance_get_task",
            "seedance_list_tasks",
        ])

        const created = await client.callTool({
            name: "seedance_create_task",
            arguments: { prompt: "A cat jumping on a sofa" },
        })
        expect(created.isError).toBeFalsy()
        const createdText = (created.content as Array<{ text: string }>)[0]?.text ?? ""
        expect(JSON.parse(createdText)).toMatchObject({ id: "cgt-999", status: "queued" })

        const fetched = await client.callTool({
            name: "seedance_get_task",
            arguments: { taskId: "cgt-999" },
        })
        const fetchedText = (fetched.content as Array<{ text: string }>)[0]?.text ?? ""
        expect(JSON.parse(fetchedText)).toMatchObject({
            id: "cgt-999",
            status: "succeeded",
            videoUrl: "https://cdn.example.com/999.mp4",
        })

        await client.close()
        await server.close()
    })
})
