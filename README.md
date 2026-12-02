# @zhoupb01/seedance-mcp

Local MCP server for the Volcengine Ark Seedance video generation API (`POST/GET/DELETE /api/v3/contents/generations/tasks`).

## Installation Instructions for AI Agents (ChatGPT / Codex / Claude)

If a user asks you to install this MCP (for example: *"安装 https://github.com/zhoupb01/seedance-mcp 这个 MCP"*), follow these steps in order. Do not skip verification.

### Step 1: Verify Node.js (>= 18) and `npx`

Run `node -v && npx -v`.

- If Node.js is missing or below v18, install Node.js LTS first (macOS: `brew install node`; Windows: `winget install OpenJS.NodeJS.LTS`), then re-run `node -v` to confirm `>= 18`.
- **Done when**: `node -v` prints v18+ and `npx -v` succeeds.

### Step 2: Obtain the user's `ARK_API_KEY`

Ask the user for their Volcengine Ark API key (`ARK_API_KEY`) if they have not provided it yet. Never write a placeholder key into config.

- Optional: only set `SEEDANCE_MODEL` if the user asks for a specific model (e.g. `doubao-seedance-2-5-260628`); otherwise leave it unset to use the default (`doubao-seedance-2-0-260128`).
- **Done when**: you have a non-empty `ARK_API_KEY` from the user.

### Step 3: Register the MCP server

Pick the branch that matches your environment:

**A. ChatGPT Desktop / Codex (when you can edit local files)**

Append or update this block in `~/.codex/config.toml` (preserve all existing content):

```toml
[mcp_servers.seedance]
command = "npx"
args = ["-y", "@zhoupb01/seedance-mcp"]

[mcp_servers.seedance.env]
ARK_API_KEY = "<USER_ARK_API_KEY>"
```

**B. ChatGPT Desktop (when you cannot edit local files)**

Ask the user to open **Settings → MCP servers → Add server**, choose **STDIO**, and enter:

- **Name**: `seedance`
- **Command**: `npx`
- **Args**: `-y @zhoupb01/seedance-mcp`
- **Env**: `ARK_API_KEY=<USER_ARK_API_KEY>`

**C. JSON-based MCP clients (Claude Desktop / Cursor / etc.)**

Add this entry under `mcpServers`:

```json
{
  "mcpServers": {
    "seedance": {
      "command": "npx",
      "args": ["-y", "@zhoupb01/seedance-mcp"],
      "env": {
        "ARK_API_KEY": "<USER_ARK_API_KEY>"
      }
    }
  }
}
```

- **Done when**: the config is written (or confirmed saved by the user) and the client reloads MCP servers if required.

### Step 4: Verify installation

1. Call `seedance_list_tasks` with `{ "pageSize": 1 }` to confirm both MCP connection and `ARK_API_KEY` authentication succeed (if you need to verify npm package availability from shell first, run `npm view @zhoupb01/seedance-mcp version`, which exits immediately).
2. Tell the user installation is complete and remind them in one line: to use local images as `firstFrame` / `lastFrame` / `referenceImages`, paste the local file path into chat (macOS: `Option+Command+C`; Windows: right-click → Copy as path).

---

## Tools Reference

| Tool | Purpose |
| --- | --- |
| `seedance_create_task` | Submit an async video generation task (text, first/last frame, multimodal reference, web search, flex tier, draft). |
| `seedance_get_task` | Query task status and output URLs (`videoUrl`, `lastFrameUrl`, `thumbnailUrl`). |
| `seedance_list_tasks` | List recent tasks (`pageNum`, `pageSize` up to 500, `status`, `model`, `taskIds`). |
| `seedance_cancel_task` | Cancel a queued task or delete a finished task record. |
| `seedance_download_video` | Download a succeeded task's video (and optional last frame) to local disk before the 24h signed URL expires. |

### Image inputs

`firstFrame`, `lastFrame`, and `referenceImages` accept:
- Public `https://` URLs
- Volcengine asset URIs (`asset://...`)
- Local file paths (`~/...`, `file://...`, or quoted Windows paths) — automatically read and Base64-encoded locally

### Environment variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `ARK_API_KEY` | Yes | - | Volcengine Ark API key |
| `ARK_BASE_URL` | No | `https://ark.cn-beijing.volces.com` | Ark API base URL |
| `SEEDANCE_MODEL` | No | `doubao-seedance-2-0-260128` | Default Seedance model ID |
| `SEEDANCE_WATERMARK` | No | `false` | Default watermark (`true` / `false`) |
| `SEEDANCE_DOWNLOAD_DIR` | No | `~/Downloads` | Default output folder for `seedance_download_video` |

## Development

```bash
bun install
bun run typecheck
bun test
bun run build
```
