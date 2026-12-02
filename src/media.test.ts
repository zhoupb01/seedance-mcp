import { afterEach, describe, expect, test } from "bun:test"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { downloadToFile, resolveImageInput } from "./media.js"

const tempDirs: string[] = []

async function makeTempDir() {
    const dir = await mkdtemp(join(tmpdir(), "seedance-mcp-test-"))
    tempDirs.push(dir)
    return dir
}

afterEach(async () => {
    for (const dir of tempDirs.splice(0)) {
        await rm(dir, { recursive: true, force: true })
    }
})

describe("resolveImageInput", () => {
    test("passes through http(s), asset://, and data:image/ values unchanged", async () => {
        expect(await resolveImageInput("https://example.com/a.jpg")).toBe("https://example.com/a.jpg")
        expect(await resolveImageInput("asset://cgt-asset-123")).toBe("asset://cgt-asset-123")
        expect(await resolveImageInput("data:image/png;base64,abc")).toBe("data:image/png;base64,abc")
    })

    test("encodes local PNG files (including quoted paths) into data URI", async () => {
        const dir = await makeTempDir()
        const filePath = join(dir, "sample.bin")
        const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01])
        await writeFile(filePath, pngHeader)

        const result = await resolveImageInput(`"${filePath}"`)
        expect(result).toBe(`data:image/png;base64,${pngHeader.toString("base64")}`)
    })

    test("encodes file:// URI for local JPEG", async () => {
        const dir = await makeTempDir()
        const filePath = join(dir, "photo.jpg")
        const jpegBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])
        await writeFile(filePath, jpegBytes)

        const result = await resolveImageInput(`file://${filePath}`)
        expect(result).toBe(`data:image/jpeg;base64,${jpegBytes.toString("base64")}`)
    })
})

describe("downloadToFile", () => {
    test("downloads stream to destination and creates parent directories", async () => {
        const dir = await makeTempDir()
        const target = join(dir, "nested", "clip.mp4")
        const mockFetch = (async () =>
            new Response(new Uint8Array([1, 2, 3, 4, 5]), { status: 200 })) as unknown as typeof fetch

        const saved = await downloadToFile("https://example.com/video.mp4", target, mockFetch)
        expect(saved.path).toBe(target)
        expect(saved.bytes).toBe(5)
    })
})
