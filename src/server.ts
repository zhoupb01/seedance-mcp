import { join } from "node:path"
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { z } from "zod"
import { ArkSeedanceClient } from "./ark.js"
import type { SeedanceConfig } from "./config.js"
import { downloadToFile } from "./media.js"

const SERVER_NAME = "seedance-mcp"
const SERVER_VERSION = "0.1.0"

function jsonResult(data: unknown) {
    return {
        content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
    }
}

function errorResult(error: unknown) {
    const message = error instanceof Error ? error.message : String(error)
    return {
        isError: true,
        content: [{ type: "text" as const, text: message }],
    }
}

export function createSeedanceServer(
    config: SeedanceConfig,
    options?: { client?: ArkSeedanceClient; fetchImpl?: typeof fetch },
): McpServer {
    const fetchImpl = options?.fetchImpl ?? fetch
    const client = options?.client ?? new ArkSeedanceClient(config, fetchImpl)

    const server = new McpServer({
        name: SERVER_NAME,
        version: SERVER_VERSION,
    })

    server.registerTool(
        "seedance_create_task",
        {
            title: "Create Seedance Video Task",
            description:
                "Submit an asynchronous video generation task to Volcengine Ark Seedance. Image inputs accept public http(s) URLs, asset:// URIs, data:image/ URIs, or local file paths (automatically Base64-encoded).",
            inputSchema: {
                prompt: z
                    .string()
                    .optional()
                    .describe("Text prompt for video generation (optional for image-to-video or draftTaskId)."),
                model: z
                    .string()
                    .optional()
                    .describe(`Model ID or endpoint ID (e.g. doubao-seedance-2-5-260628). Defaults to ${config.defaultModel}.`),
                firstFrame: z
                    .string()
                    .optional()
                    .describe("First frame image (URL, asset://, or local file path). Cannot be combined with reference* fields."),
                lastFrame: z
                    .string()
                    .optional()
                    .describe("Last frame image (URL, asset://, or local file path). Requires firstFrame."),
                referenceImages: z
                    .array(z.string().min(1))
                    .optional()
                    .describe("Multimodal reference images (URL, asset://, or local file path)."),
                referenceVideos: z
                    .array(z.string().min(1))
                    .optional()
                    .describe("Reference videos (public URL or asset:// URI)."),
                referenceAudios: z
                    .array(z.string().min(1))
                    .optional()
                    .describe("Reference audios (public URL or asset:// URI)."),
                draftTaskId: z
                    .string()
                    .optional()
                    .describe("Draft task ID to upgrade a preview draft into a final video."),
                ratio: z
                    .string()
                    .optional()
                    .describe('Aspect ratio, e.g. "16:9", "9:16", "1:1", "4:3", "3:4", "21:9", or "adaptive".'),
                resolution: z
                    .string()
                    .optional()
                    .describe('Output resolution, e.g. "480p", "720p", or "1080p".'),
                duration: z
                    .number()
                    .int()
                    .optional()
                    .describe("Video duration in seconds (e.g. 4-30 depending on model, or -1 for auto duration)."),
                generateAudio: z.boolean().optional().describe("Whether to generate audio along with the video."),
                watermark: z.boolean().optional().describe("Whether to include a watermark."),
                returnLastFrame: z.boolean().optional().describe("Whether to return the last frame image URL."),
                webSearch: z
                    .boolean()
                    .optional()
                    .describe("Enable Volcengine web_search tool for real-time factual grounding (Seedance 2.0/2.5)."),
                serviceTier: z
                    .enum(["default", "flex"])
                    .optional()
                    .describe('Service tier: "default" (online) or "flex" (offline batch, ~50% cost).'),
                executionExpiresAfter: z
                    .number()
                    .int()
                    .positive()
                    .optional()
                    .describe("Task expiration timeout in seconds."),
                draft: z
                    .boolean()
                    .optional()
                    .describe("Generate a fast low-cost preview draft (supported on draft-capable models)."),
                seed: z.number().int().optional().describe("Random seed for reproducibility."),
                cameraFixed: z.boolean().optional().describe("Whether to fix camera position."),
            },
            annotations: {
                readOnlyHint: false,
                destructiveHint: false,
                openWorldHint: true,
            },
        },
        async (args) => {
            try {
                const created = await client.createTask(args)
                return jsonResult(created)
            } catch (error) {
                return errorResult(error)
            }
        },
    )

    server.registerTool(
        "seedance_get_task",
        {
            title: "Get Seedance Task Status",
            description:
                "Query the status and output URLs (videoUrl, lastFrameUrl, thumbnailUrl) of a Seedance video generation task by task ID.",
            inputSchema: {
                taskId: z.string().min(1).describe("The Seedance task ID returned by seedance_create_task."),
            },
            annotations: {
                readOnlyHint: true,
                destructiveHint: false,
                openWorldHint: true,
            },
        },
        async ({ taskId }) => {
            try {
                const task = await client.getTask(taskId)
                return jsonResult(task)
            } catch (error) {
                return errorResult(error)
            }
        },
    )

    server.registerTool(
        "seedance_list_tasks",
        {
            title: "List Seedance Tasks",
            description: "List recent Seedance video generation tasks from Volcengine Ark with optional filters.",
            inputSchema: {
                pageNum: z.number().int().min(1).optional().describe("1-based page number."),
                pageSize: z.number().int().min(1).max(500).optional().describe("Items per page (1-500)."),
                status: z
                    .enum(["queued", "running", "succeeded", "failed", "cancelled", "expired"])
                    .optional()
                    .describe("Filter tasks by status."),
                model: z.string().optional().describe("Filter tasks by model ID."),
                taskIds: z.array(z.string().min(1)).optional().describe("Filter by specific task IDs."),
            },
            annotations: {
                readOnlyHint: true,
                destructiveHint: false,
                openWorldHint: true,
            },
        },
        async (args) => {
            try {
                const result = await client.listTasks(args)
                return jsonResult(result)
            } catch (error) {
                return errorResult(error)
            }
        },
    )

    server.registerTool(
        "seedance_cancel_task",
        {
            title: "Cancel or Delete Seedance Task",
            description: "Cancel a queued Seedance task or delete a completed/failed task record.",
            inputSchema: {
                taskId: z.string().min(1).describe("The Seedance task ID to cancel or delete."),
            },
            annotations: {
                readOnlyHint: false,
                destructiveHint: true,
                openWorldHint: true,
            },
        },
        async ({ taskId }) => {
            try {
                const result = await client.cancelTask(taskId)
                return jsonResult(result)
            } catch (error) {
                return errorResult(error)
            }
        },
    )

    server.registerTool(
        "seedance_download_video",
        {
            title: "Download Seedance Video",
            description:
                "Download the generated video (and optionally last frame) of a succeeded Seedance task to a local file before the 24-hour signed URL expires.",
            inputSchema: {
                taskId: z.string().min(1).describe("The succeeded Seedance task ID."),
                outputPath: z
                    .string()
                    .optional()
                    .describe(`Destination .mp4 file path. Defaults to ${config.defaultDownloadDir}/<taskId>.mp4.`),
                includeLastFrame: z
                    .boolean()
                    .optional()
                    .describe("If true and the task returned a last frame URL, also download it next to the video."),
            },
            annotations: {
                readOnlyHint: false,
                destructiveHint: false,
                openWorldHint: true,
            },
        },
        async ({ taskId, outputPath, includeLastFrame }) => {
            try {
                const task = await client.getTask(taskId)
                if (!task.videoUrl) {
                    throw new Error(`Task ${taskId} has no videoUrl yet (status=${task.status})`)
                }

                const videoTarget = outputPath?.trim() || join(config.defaultDownloadDir, `${taskId}.mp4`)
                const videoFile = await downloadToFile(task.videoUrl, videoTarget, fetchImpl)

                let lastFrameFile: { path: string; bytes: number } | undefined
                if (includeLastFrame && task.lastFrameUrl) {
                    const frameTarget = videoTarget.replace(/\.mp4$/i, "") + "-last-frame.png"
                    lastFrameFile = await downloadToFile(task.lastFrameUrl, frameTarget, fetchImpl)
                }

                return jsonResult({
                    taskId,
                    status: task.status,
                    video: videoFile,
                    ...(lastFrameFile ? { lastFrame: lastFrameFile } : {}),
                })
            } catch (error) {
                return errorResult(error)
            }
        },
    )

    return server
}
