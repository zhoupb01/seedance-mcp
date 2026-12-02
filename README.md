# @zhoupb01/seedance-mcp

极简本地 MCP Server，用于在 ChatGPT 桌面端（或任何支持 stdio MCP 的客户端）直接调用火山方舟（Volcengine Ark）Seedance 视频生成接口。

## 工具列表

- `seedance_create_task`：提交 Seedance 视频生成任务（支持文生视频、首尾帧、多模态参考）
- `seedance_get_task`：查询任务状态与输出链接
- `seedance_list_tasks`：列出最近的任务
- `seedance_cancel_task`：取消排队中任务或删除任务记录
- `seedance_download_video`：把生成的视频（及可选尾帧）下载到本地，避免 24 小时签名链接过期

## 图片输入支持

`firstFrame`、`lastFrame`、`referenceImages` 支持三种输入：

- 公网图片 URL（`https://...`）
- 火山方舟素材库 ID（`asset://...`）
- **本机图片路径**（支持 `~/`、`file://` 及 Windows 复制路径自带的双引号），工具会在本地读取并自动转成 Base64 Data URI 发给 Seedance

> 提示：在 ChatGPT 桌面端发本地图时，复制图片路径粘贴到对话框即可（Mac 选中文件按 `Option+Command+C`，Windows 右键「复制文件地址」），不要用聊天框附件上传。

## 环境变量

| 变量名 | 必填 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `ARK_API_KEY` | 是 | - | 火山方舟 API Key（建议团队成员一人一把独立子 Key） |
| `ARK_BASE_URL` | 否 | `https://ark.cn-beijing.volces.com` | 火山方舟接口地址 |
| `SEEDANCE_MODEL` | 否 | `doubao-seedance-2-0-260128` | 默认 Seedance 模型 ID（如 `doubao-seedance-2-5-260628`） |
| `SEEDANCE_WATERMARK` | 否 | `false` | 默认是否加水印（`true`/`false`） |
| `SEEDANCE_DOWNLOAD_DIR` | 否 | `~/Downloads` | 默认视频下载目录 |

## 在 ChatGPT 桌面端接入

确保电脑已安装 Node.js (>= 18)，在 ChatGPT 桌面端 **Settings → MCP servers → Add server**（选 `STDIO`）：

- **Command**: `npx`
- **Args**: `-y @zhoupb01/seedance-mcp`
- **Env**:
  - `ARK_API_KEY=你的火山方舟子Key`

或在 `~/.codex/config.toml` 中配置：

```toml
[mcp_servers.seedance]
command = "npx"
args = ["-y", "@zhoupb01/seedance-mcp"]

[mcp_servers.seedance.env]
ARK_API_KEY = "你的火山方舟子Key"
```

## 本地开发与发布

```bash
bun install
bun run typecheck
bun test
bun run build
npm publish
```
