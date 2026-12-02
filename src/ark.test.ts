import { describe, expect, test } from "bun:test"
import { ArkSeedanceClient, buildArkCreatePayload, parseVideoTask } from "./ark.js"
import type { SeedanceConfig } from "./config.js"

const baseConfig: SeedanceConfig = {
    apiKey: "test-key",
    baseUrl: "https://ark.cn-beijing.volces.com",
    defaultModel: "doubao-seedance-2-0-260128",
    defaultWatermark: false,
    defaultDownloadDir: "/tmp",
}

describe("buildArkCreatePayload", () => {
    test("builds text-to-video payload with defaults", async () => {
        const payload = await buildArkCreatePayload(
            {
                prompt: "A sneaker rotating on a minimalist pedestal",
                ratio: "9:16",
                resolution: "720p",
                duration: 5,
                generateAudio: true,
            },
            baseConfig,
        )

        expect(payload).toEqual({
            model: "doubao-seedance-2-0-260128",
            content: [{ type: "text", text: "A sneaker rotating on a minimalist pedestal" }],
            watermark: false,
            ratio: "9:16",
            resolution: "720p",
            duration: 5,
            generate_audio: true,
        })
    })

    test("builds first + last frame payload", async () => {
        const payload = await buildArkCreatePayload(
            {
                prompt: "Smooth transition",
                firstFrame: "https://example.com/start.png",
                lastFrame: "https://example.com/end.png",
                returnLastFrame: true,
            },
            baseConfig,
        )

        expect(payload.content).toEqual([
            { type: "text", text: "Smooth transition" },
            { type: "image_url", image_url: { url: "https://example.com/start.png" }, role: "first_frame" },
            { type: "image_url", image_url: { url: "https://example.com/end.png" }, role: "last_frame" },
        ])
        expect(payload.return_last_frame).toBe(true)
    })

    test("rejects mixing firstFrame with referenceImages", async () => {
        await expect(
            buildArkCreatePayload(
                {
                    prompt: "Invalid mix",
                    firstFrame: "https://example.com/a.png",
                    referenceImages: ["https://example.com/b.png"],
                },
                baseConfig,
            ),
        ).rejects.toThrow("cannot be combined")
    })

    test("rejects lastFrame without firstFrame", async () => {
        await expect(
            buildArkCreatePayload(
                {
                    prompt: "Missing first",
                    lastFrame: "https://example.com/b.png",
                },
                baseConfig,
            ),
        ).rejects.toThrow("lastFrame requires firstFrame")
    })
})

describe("parseVideoTask", () => {
    test("normalizes escaped ampersands in signed URLs", () => {
        const task = parseVideoTask({
            id: "cgt-123",
            model: "doubao-seedance-2-0-260128",
            status: "succeeded",
            content: {
                video_url: "https://cdn.example.com/v.mp4?a=1\\u0026b=2",
                last_frame_url: "https://cdn.example.com/f.png?x=1\\u0026y=2",
            },
            resolution: "720p",
            duration: 5,
            usage: { total_tokens: 12345 },
        })

        expect(task.videoUrl).toBe("https://cdn.example.com/v.mp4?a=1&b=2")
        expect(task.lastFrameUrl).toBe("https://cdn.example.com/f.png?x=1&y=2")
        expect(task.usage).toEqual({ total_tokens: 12345 })
    })
})

describe("ArkSeedanceClient", () => {
    test("sends Bearer token and maps list query params", async () => {
        let capturedUrl = ""
        let capturedAuth = ""
        const mockFetch = (async (input: string | URL | Request, init?: RequestInit) => {
            capturedUrl = String(input)
            capturedAuth = (init?.headers as Record<string, string>)?.Authorization ?? ""
            return new Response(
                JSON.stringify({
                    total: 1,
                    items: [{ id: "cgt-1", status: "running" }],
                }),
                { status: 200 },
            )
        }) as unknown as typeof fetch

        const client = new ArkSeedanceClient(baseConfig, mockFetch)
        const list = await client.listTasks({ pageNum: 1, pageSize: 10, status: "running" })

        expect(capturedAuth).toBe("Bearer test-key")
        expect(capturedUrl).toBe(
            "https://ark.cn-beijing.volces.com/api/v3/contents/generations/tasks?page_num=1&page_size=10&filter.status=running",
        )
        expect(list.total).toBe(1)
        expect(list.items[0]?.id).toBe("cgt-1")
    })
})
