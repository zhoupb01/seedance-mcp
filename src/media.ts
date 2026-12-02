import { createWriteStream } from "node:fs"
import { mkdir, readFile, stat } from "node:fs/promises"
import { homedir } from "node:os"
import { dirname, extname, isAbsolute, join, resolve } from "node:path"
import { Readable } from "node:stream"
import { pipeline } from "node:stream/promises"
import { fileURLToPath } from "node:url"

const MAX_LOCAL_IMAGE_BYTES = 30 * 1024 * 1024

const EXT_TO_FORMAT: Record<string, string> = {
    ".jpg": "jpeg",
    ".jpeg": "jpeg",
    ".png": "png",
    ".webp": "webp",
    ".gif": "gif",
    ".bmp": "bmp",
    ".tif": "tiff",
    ".tiff": "tiff",
    ".heic": "heic",
    ".heif": "heif",
}

function stripOuterQuotes(value: string): string {
    const trimmed = value.trim()
    if (
        (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
        (trimmed.startsWith("'") && trimmed.endsWith("'"))
    ) {
        return trimmed.slice(1, -1).trim()
    }
    return trimmed
}

export function normalizeLocalPath(input: string): string {
    const cleaned = stripOuterQuotes(input)
    if (cleaned.startsWith("file://")) {
        return fileURLToPath(cleaned)
    }
    if (cleaned === "~") return homedir()
    if (cleaned.startsWith("~/") || cleaned.startsWith("~\\")) {
        return join(homedir(), cleaned.slice(2))
    }
    return isAbsolute(cleaned) ? cleaned : resolve(cleaned)
}

function detectImageFormat(bytes: Buffer, filePath: string): string {
    if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
        return "png"
    }
    if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
        return "jpeg"
    }
    if (
        bytes.length >= 12 &&
        bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
        bytes.subarray(8, 12).toString("ascii") === "WEBP"
    ) {
        return "webp"
    }
    if (bytes.length >= 6) {
        const header = bytes.subarray(0, 6).toString("ascii")
        if (header === "GIF87a" || header === "GIF89a") return "gif"
    }
    if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d) {
        return "bmp"
    }

    const fromExt = EXT_TO_FORMAT[extname(filePath).toLowerCase()]
    if (fromExt) return fromExt
    throw new Error(`Unsupported or unrecognized image format: ${filePath}`)
}

/**
 * Resolves an image reference into a value accepted by Volcengine Ark Seedance:
 * - Public http(s) URL, asset:// URI, or data:image/ URI -> passed through unchanged
 * - Local file path (supports ~, file://, and quoted paths) -> read and encoded as data:image/<format>;base64,...
 */
export async function resolveImageInput(input: string): Promise<string> {
    const trimmed = stripOuterQuotes(input)
    if (
        trimmed.startsWith("https://") ||
        trimmed.startsWith("http://") ||
        trimmed.startsWith("asset://") ||
        trimmed.startsWith("data:image/")
    ) {
        return trimmed
    }

    const filePath = normalizeLocalPath(trimmed)
    const info = await stat(filePath)
    if (!info.isFile()) {
        throw new Error(`Image path is not a file: ${filePath}`)
    }
    if (info.size > MAX_LOCAL_IMAGE_BYTES) {
        throw new Error(`Image file exceeds 30 MB limit (${(info.size / 1024 / 1024).toFixed(1)} MB): ${filePath}`)
    }

    const bytes = await readFile(filePath)
    const format = detectImageFormat(bytes, filePath)
    return `data:image/${format};base64,${bytes.toString("base64")}`
}

export async function downloadToFile(
    url: string,
    destinationPath: string,
    fetchImpl: typeof fetch = fetch,
): Promise<{ path: string; bytes: number }> {
    const resolvedPath = normalizeLocalPath(destinationPath)
    const response = await fetchImpl(url)
    if (!response.ok || !response.body) {
        throw new Error(`Download failed: HTTP ${response.status} from ${url}`)
    }

    await mkdir(dirname(resolvedPath), { recursive: true })
    const webStream = response.body as unknown as Parameters<typeof Readable.fromWeb>[0]
    await pipeline(Readable.fromWeb(webStream), createWriteStream(resolvedPath))
    const info = await stat(resolvedPath)
    return { path: resolvedPath, bytes: info.size }
}
