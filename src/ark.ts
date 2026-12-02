import type { SeedanceConfig } from "./config.js"
import { resolveImageInput } from "./media.js"

export type CreateVideoTaskInput = {
    prompt?: string
    model?: string
    firstFrame?: string
    lastFrame?: string
    referenceImages?: string[]
    referenceVideos?: string[]
    referenceAudios?: string[]
    draftTaskId?: string
    ratio?: string
    resolution?: string
    duration?: number
    generateAudio?: boolean
    watermark?: boolean
    returnLastFrame?: boolean
    webSearch?: boolean
    serviceTier?: "default" | "flex"
    executionExpiresAfter?: number
    draft?: boolean
    seed?: number
    cameraFixed?: boolean
}

export type ListVideoTasksInput = {
    pageNum?: number
    pageSize?: number
    status?: string
    model?: string
    taskIds?: string[]
}

type ArkContentPart =
    | { type: "text"; text: string }
    | { type: "image_url"; image_url: { url: string }; role: "first_frame" | "last_frame" | "reference_image" }
    | { type: "video_url"; video_url: { url: string }; role: "reference_video" }
    | { type: "audio_url"; audio_url: { url: string }; role: "reference_audio" }
    | { type: "draft_task"; draft_task: { id: string } }

export type ArkCreateTaskPayload = {
    model: string
    content: ArkContentPart[]
    generate_audio?: boolean
    ratio?: string
    resolution?: string
    duration?: number
    watermark?: boolean
    return_last_frame?: boolean
    tools?: Array<{ type: "web_search" }>
    service_tier?: "default" | "flex"
    execution_expires_after?: number
    draft?: boolean
    seed?: number
    camera_fixed?: boolean
}

export type VideoTaskResult = {
    id: string
    model?: string
    status: string
    videoUrl?: string
    thumbnailUrl?: string
    lastFrameUrl?: string
    resolution?: string
    ratio?: string
    duration?: number
    framesPerSecond?: number
    seed?: number
    serviceTier?: string
    executionExpiresAfter?: number
    draft?: boolean
    usage?: Record<string, unknown>
    error?: { code?: string; message?: string }
    createdAt?: number
    updatedAt?: number
}

export type ListVideoTasksResult = {
    total?: number
    items: VideoTaskResult[]
}

export async function buildArkCreatePayload(
    input: CreateVideoTaskInput,
    config: Pick<SeedanceConfig, "defaultModel" | "defaultWatermark">,
): Promise<ArkCreateTaskPayload> {
    const hasFrames = Boolean(input.firstFrame || input.lastFrame)
    const hasReferences = Boolean(
        input.referenceImages?.length || input.referenceVideos?.length || input.referenceAudios?.length,
    )

    if (hasFrames && hasReferences) {
        throw new Error("firstFrame/lastFrame cannot be combined with referenceImages/referenceVideos/referenceAudios")
    }
    if (input.lastFrame && !input.firstFrame) {
        throw new Error("lastFrame requires firstFrame")
    }

    const content: ArkContentPart[] = []

    if (input.prompt?.trim()) {
        content.push({ type: "text", text: input.prompt })
    }
    if (input.draftTaskId?.trim()) {
        content.push({ type: "draft_task", draft_task: { id: input.draftTaskId.trim() } })
    }
    if (input.firstFrame) {
        content.push({
            type: "image_url",
            image_url: { url: await resolveImageInput(input.firstFrame) },
            role: "first_frame",
        })
    }
    if (input.lastFrame) {
        content.push({
            type: "image_url",
            image_url: { url: await resolveImageInput(input.lastFrame) },
            role: "last_frame",
        })
    }
    for (const image of input.referenceImages ?? []) {
        content.push({
            type: "image_url",
            image_url: { url: await resolveImageInput(image) },
            role: "reference_image",
        })
    }
    for (const url of input.referenceVideos ?? []) {
        content.push({
            type: "video_url",
            video_url: { url: url.trim() },
            role: "reference_video",
        })
    }
    for (const url of input.referenceAudios ?? []) {
        content.push({
            type: "audio_url",
            audio_url: { url: url.trim() },
            role: "reference_audio",
        })
    }

    if (content.length === 0) {
        throw new Error("At least one input is required (prompt, firstFrame, reference media, or draftTaskId)")
    }

    const payload: ArkCreateTaskPayload = {
        model: input.model?.trim() || config.defaultModel,
        content,
        watermark: input.watermark ?? config.defaultWatermark,
    }

    if (input.generateAudio !== undefined) payload.generate_audio = input.generateAudio
    if (input.ratio !== undefined) payload.ratio = input.ratio
    if (input.resolution !== undefined) payload.resolution = input.resolution
    if (input.duration !== undefined) payload.duration = input.duration
    if (input.returnLastFrame !== undefined) payload.return_last_frame = input.returnLastFrame
    if (input.webSearch) payload.tools = [{ type: "web_search" }]
    if (input.serviceTier !== undefined) payload.service_tier = input.serviceTier
    if (input.executionExpiresAfter !== undefined) payload.execution_expires_after = input.executionExpiresAfter
    if (input.draft !== undefined) payload.draft = input.draft
    if (input.seed !== undefined) payload.seed = input.seed
    if (input.cameraFixed !== undefined) payload.camera_fixed = input.cameraFixed

    return payload
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
    return value && typeof value === "object" && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : undefined
}

function pickString(data: Record<string, unknown>, keys: string[]): string | undefined {
    for (const key of keys) {
        const value = data[key]
        if (typeof value === "string" && value.length > 0) return value
    }
    return undefined
}

function pickNumber(data: Record<string, unknown>, key: string): number | undefined {
    const value = data[key]
    return typeof value === "number" ? value : undefined
}

function normalizeSignedUrl(value: string | undefined): string | undefined {
    return value ? value.replaceAll("\\u0026", "&") : undefined
}

export function parseVideoTask(raw: unknown): VideoTaskResult {
    const data = asRecord(raw)
    if (!data) throw new Error("Ark API returned a non-object task payload")

    const id = pickString(data, ["id"])
    if (!id) throw new Error("Ark API response missing task id")

    const content = asRecord(data.content)
    const errorRecord = asRecord(data.error)
    const errorMessage =
        typeof data.error === "string" ? data.error : errorRecord ? pickString(errorRecord, ["message"]) : undefined
    const errorCode = errorRecord ? pickString(errorRecord, ["code"]) : undefined

    const task: VideoTaskResult = {
        id,
        status: pickString(data, ["status"]) ?? "unknown",
    }

    const model = pickString(data, ["model"])
    const videoUrl = normalizeSignedUrl(content ? pickString(content, ["video_url"]) : undefined)
    const thumbnailUrl = normalizeSignedUrl(
        content ? pickString(content, ["thumbnail_url", "cover_url", "poster_url"]) : undefined,
    )
    const lastFrameUrl = normalizeSignedUrl(content ? pickString(content, ["last_frame_url"]) : undefined)
    const resolution = pickString(data, ["resolution"])
    const ratio = pickString(data, ["ratio"])
    const duration = pickNumber(data, "duration")
    const framesPerSecond = pickNumber(data, "framespersecond")
    const seed = pickNumber(data, "seed")
    const serviceTier = pickString(data, ["service_tier"])
    const executionExpiresAfter = pickNumber(data, "execution_expires_after")
    const draft = typeof data.draft === "boolean" ? data.draft : undefined
    const usage = asRecord(data.usage)
    const createdAt = pickNumber(data, "created_at")
    const updatedAt = pickNumber(data, "updated_at")

    if (model) task.model = model
    if (videoUrl) task.videoUrl = videoUrl
    if (thumbnailUrl) task.thumbnailUrl = thumbnailUrl
    if (lastFrameUrl) task.lastFrameUrl = lastFrameUrl
    if (resolution) task.resolution = resolution
    if (ratio) task.ratio = ratio
    if (duration !== undefined) task.duration = duration
    if (framesPerSecond !== undefined) task.framesPerSecond = framesPerSecond
    if (seed !== undefined) task.seed = seed
    if (serviceTier) task.serviceTier = serviceTier
    if (executionExpiresAfter !== undefined) task.executionExpiresAfter = executionExpiresAfter
    if (draft !== undefined) task.draft = draft
    if (usage) task.usage = usage
    if (errorCode || errorMessage) task.error = { ...(errorCode ? { code: errorCode } : {}), ...(errorMessage ? { message: errorMessage } : {}) }
    if (createdAt !== undefined) task.createdAt = createdAt
    if (updatedAt !== undefined) task.updatedAt = updatedAt

    return task
}

export class ArkSeedanceClient {
    private readonly config: SeedanceConfig
    private readonly fetchImpl: typeof fetch

    constructor(config: SeedanceConfig, fetchImpl: typeof fetch = fetch) {
        this.config = config
        this.fetchImpl = fetchImpl
    }

    private async request(pathSuffix: string, init: RequestInit): Promise<unknown> {
        if (!this.config.apiKey) {
            throw new Error("ARK_API_KEY is not set. Configure your Volcengine Ark API key in the MCP server env.")
        }

        const url = new URL(`/api/v3/contents/generations/tasks${pathSuffix}`, this.config.baseUrl)
        const response = await this.fetchImpl(url, {
            ...init,
            headers: {
                Authorization: `Bearer ${this.config.apiKey}`,
                "Content-Type": "application/json",
                Accept: "application/json",
                ...init.headers,
            },
        })

        const text = await response.text()
        if (!response.ok) {
            throw new Error(`Ark API error (HTTP ${response.status}): ${text.slice(0, 2000)}`)
        }
        return text ? (JSON.parse(text) as unknown) : {}
    }

    async createTask(input: CreateVideoTaskInput): Promise<{ id: string; status: string; model: string }> {
        const payload = await buildArkCreatePayload(input, this.config)
        const body = await this.request("", {
            method: "POST",
            body: JSON.stringify(payload),
        })
        const data = asRecord(body) ?? {}
        const id = pickString(data, ["id"])
        if (!id) throw new Error("Ark API response missing task id")
        return {
            id,
            status: pickString(data, ["status"]) ?? "queued",
            model: payload.model,
        }
    }

    async getTask(taskId: string): Promise<VideoTaskResult> {
        const body = await this.request(`/${encodeURIComponent(taskId)}`, { method: "GET" })
        return parseVideoTask(body)
    }

    async listTasks(input: ListVideoTasksInput = {}): Promise<ListVideoTasksResult> {
        const params = new URLSearchParams()
        if (input.pageNum !== undefined) params.set("page_num", String(input.pageNum))
        if (input.pageSize !== undefined) params.set("page_size", String(input.pageSize))
        if (input.status) params.set("filter.status", input.status)
        if (input.model) params.set("filter.model", input.model)
        for (const id of input.taskIds ?? []) {
            if (id.trim()) params.append("filter.task_ids", id.trim())
        }
        const query = params.toString()
        const body = await this.request(query ? `?${query}` : "", { method: "GET" })
        const data = asRecord(body) ?? {}
        const rawItems = Array.isArray(data.items) ? data.items : []
        const total = pickNumber(data, "total")
        return {
            ...(total !== undefined ? { total } : {}),
            items: rawItems.map(parseVideoTask),
        }
    }

    async cancelTask(taskId: string): Promise<{ id: string; deleted: boolean }> {
        await this.request(`/${encodeURIComponent(taskId)}`, { method: "DELETE" })
        return { id: taskId, deleted: true }
    }
}
