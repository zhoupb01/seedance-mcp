import { homedir } from "node:os"
import { join } from "node:path"

export type SeedanceConfig = {
    apiKey: string
    baseUrl: string
    defaultModel: string
    defaultWatermark: boolean
    defaultDownloadDir: string
}

export const DEFAULT_ARK_BASE_URL = "https://ark.cn-beijing.volces.com"
export const DEFAULT_SEEDANCE_MODEL = "doubao-seedance-2-0-260128"

export function loadConfig(env: NodeJS.ProcessEnv = process.env): SeedanceConfig {
    const apiKey = env.ARK_API_KEY?.trim() ?? ""
    const baseUrl = (env.ARK_BASE_URL?.trim() || DEFAULT_ARK_BASE_URL).replace(/\/+$/, "")
    const defaultModel = env.SEEDANCE_MODEL?.trim() || DEFAULT_SEEDANCE_MODEL
    const defaultWatermark = env.SEEDANCE_WATERMARK?.trim().toLowerCase() === "true"
    const defaultDownloadDir = env.SEEDANCE_DOWNLOAD_DIR?.trim() || join(homedir(), "Downloads")

    return {
        apiKey,
        baseUrl,
        defaultModel,
        defaultWatermark,
        defaultDownloadDir,
    }
}
