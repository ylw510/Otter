# Otter — AI 浏览器副驾

[English](README.en.md) | 中文版

Otter 是一个浏览器内的 AI 英语副驾，让阅读与写作形成闭环：在网页中直接完成划词保存、词汇解释和英文改写。

## 为什么做这个

很多英语工具是割裂的独立应用。Otter 采用浏览器原生形态：Chrome 扩展是唯一用户界面，FastAPI 后端是可替换实现层。

## 核心能力

- 划词保存并记录来源上下文
- 结合句子上下文的 AI 解释
- 中文/不地道英文改写为自然英文（多风格）
- 悬停解释（防抖触发）

## 架构概览

- 扩展仅负责 UI（`extension/`）
- 通过后端客户端抽象切换 Local / Hosted
- FastAPI 后端（`server/`）负责存储和 LLM 调用

## 快速开始

### 前置安装

| 平台 | 依赖 | 最低版本 | 备注 |
|------|------|---------|------|
| Linux / macOS | Python | 3.11+ | `python3 --version` |
| Linux / macOS | Node.js | 20+ | `node --version` |
| Windows | Python | 3.11+ | 需从 [python.org](https://www.python.org/downloads/) 安装，**不要用** Microsoft Store 版本；安装时勾选 "Add Python to PATH" |
| Windows | Node.js | 20+ | 从 [nodejs.org](https://nodejs.org/) 安装 |

验证安装：

```bash
python --version    # Linux/macOS 用 python3 --version
node --version
npm --version
```

> Windows 用户注意：Microsoft Store 提供的 Python 是存根（仅跳转到 Store），功能不完整。请从 python.org 下载官方安装包。

### Linux / macOS

1. 启动后端：
   - `cd server`
   - 创建虚拟环境、安装依赖、配置 `.env`
   - `./run.sh`（默认 **`127.0.0.1:8000`**；启用 **`--reload`**：修改后端代码后 uvicorn 会自动重启进程，无需手动停启）。自定义：`./run.sh --host 127.0.0.1 --port 8000`，或环境变量 `OTTER_HOST` / `OTTER_PORT`。也可在仓库根目录执行 `./server/run.sh`。
2. 构建扩展（**在仓库根目录**，无需先 `cd extension`）：
   - **推荐**：`./otter-extension.sh`（见 `./otter-extension.sh help`）
   - 首次：`./otter-extension.sh install`，再 `./otter-extension.sh build`
   - **默认产物**：未打包扩展 → **`build/extension/`**；zip → **`build/releases/otter-extension.zip`**
   - 自定义产物输出目录：`./otter-extension.sh build -o /路径/扩展目录`、`./otter-extension.sh pack -o ~/Downloads`（目录则自动生成 zip 文件名）、或 `pack -o ./out/foo.zip`
   - 打包前指定构建输出：`./otter-extension.sh pack --dist ./out/ext -o ./out/foo.zip`
   - 只要未打包目录、不要 zip（例如输出到 VMware 共享盘）：`./otter-extension.sh pack -o /mnt/hgfs/Share --no-zip` → 扩展目录为 **`/mnt/hgfs/Share/otter-extension/`**（也可用 `--dist` 指定完整路径）
   - 若在 **`extension/`** 内直接 `npm run build`，产物仍为 **`extension/dist/`**（供本地开发）
3. 在 `chrome://extensions` 开启开发者模式并加载 **`build/extension/`**（若使用上述根目录命令）；若在 `extension/` 内构建则加载 **`extension/dist`**
4. 在扩展设置中选择 Local 模式并配置 `http://localhost:8000`

### Windows

Otter 支持 Windows（Git Bash / PowerShell / WSL）下的构建。**开始前请确认上方「前置安装」中的依赖已就绪。**

1. **后端**（PowerShell 或 Git Bash）：
   - `cd server`
   - 创建虚拟环境：`python -m venv .venv`
   - 安装依赖（PowerShell）：`.venv\Scripts\pip install -r requirements.txt`
   - 安装依赖（Git Bash）：`.venv/Scripts/pip install -r requirements.txt` 或在 `server` 目录执行 `python -m pip install -r requirements.txt`
   - 启动：`run.bat`（默认 `127.0.0.1:8000`，支持 `--reload`），或手动 `.venv\Scripts\uvicorn main:app --host 127.0.0.1 --port 8000 --reload`

2. **构建扩展**（PowerShell 或 Git Bash，**在仓库根目录**）：
   - 首次安装依赖：`npm run install:extension`
   - 构建：`npm run build:extension`
   - 打包：`npm run pack:extension`
   - 自定义输出：`npm run build:extension -- -o 输出目录`
   - 若在 `extension/` 内直接 `npm run build`，产物为 **`extension/dist/`**

3. 在 `chrome://extensions` 开启开发者模式并加载 **`build/extension/`**（若使用根目录命令）或 **`extension/dist`**
4. 在扩展设置中选择 Local 模式并配置 `http://localhost:8000`

> **注意**：Windows 下打包 zip 使用 .NET `System.IO.Compression`（无需额外安装工具）；`npm run` 命令与 Linux/macOS 行为一致。

## 更多文档

- 构建问题排查：`docs/build-troubleshooting.md` / `docs/build-troubleshooting.en.md`
- 架构：`docs/architecture.en.md` / `docs/architecture.md`
- 隐私：`docs/privacy.en.md` / `docs/privacy.md`
- 扩展图标：`docs/design-icons.md`

## 后端配置与升级

从 `server/.env.example` 创建 `server/.env`。进程环境变量优先。修改配置或提示词模板后重启服务。启动脚本默认仅监听本机，局域网部署需显式指定 `OTTER_HOST` 并配置鉴权与 HTTPS。

- **模型**　`LLM_API_KEY` 是手动指定的通用密钥。留空时只选择当前供应商的密钥，例如 `OPENAI_API_KEY`、`ANTHROPIC_API_KEY`、`DEEPSEEK_API_KEY`。兼容网关请设置 `LLM_PROVIDER=openai_compatible`、`LLM_API_KEY`、`LLM_BASE_URL` 和 `LLM_MODEL`。Anthropic 默认模型为 `claude-sonnet-4-6`，可用 `LLM_MODEL` 覆盖。
- **调用限制**　解释和改写共用每个进程、每个身份每分钟 60 次的额度（`OTTER_AI_RPM`）。无鉴权时共享一份额度。模型调用总超时默认 12 秒（`OTTER_AI_TIMEOUT`），扩展等待 15 秒。改写或解释的正文最多 5000 个字符。
- **单用户**　默认不开启鉴权。设置 `OTTER_EXTENSION_KEY` 后，在扩展的自托管 Local 模式填写相同的扩展密钥。不要填写模型提供商的密钥。
- **多用户**　改用 `OTTER_USER_KEYS`，值为 JSON 对象，格式为 `{"用户名":"该用户独立的随机密钥"}`。请替换占位内容，勿与单用户密钥同时启用。所有业务接口校验 `Extension-Key`，健康检查仍公开。Hosted 模式不发送本地密钥。多用户隔离只适用于服务端，同一浏览器配置的 IndexedDB 不区分账号。已有无归属词条不会自动归属给任一用户。
- **词汇同步**　先升级服务端再重新加载扩展。服务端保留客户端 UUID，重复创建不会覆盖已编辑的释义。旧版本各自生成的 ID 无法可靠自动配对，编辑时可能补建一条记录。扩展以本地存储为准，同步失败会对网络或服务端临时错误重试一次，不保证浏览器重启后自动补传。
- **分页**　`GET /api/v1/words?limit=100&offset=0` 仍返回数组，默认 100 条，最多 500 条。按收藏时间和 ID 降序排列。连续翻页时，将响应头 `X-Next-Cursor` 的值作为下一次请求的 `cursor` 参数，例如 `GET /api/v1/words?limit=100&cursor=<上一页游标>`。末页没有该响应头。游标只对当前用户有效，不能与非零 `offset` 同用。
- **错误排查**　业务接口响应头包含 `X-Request-ID`。失败时用响应体中的 `request_id` 在服务端日志定位请求。`code` 标识错误类型，`detail` 供界面显示。请求模型不接受未声明的字段，校验失败返回 422，不计入 AI 请求额度。429 的 `rate_limit` 表示本地限流，`provider_rate_limit` 表示模型供应商限流。
- **模板**　服务启动时预读两个模板。`PROMPT_VERSION_REWRITE` 与 `PROMPT_VERSION_EXPLAIN` 分别指定 `server/prompts/` 内文件的名称，不含 `.txt`。自定义模板需保留对应默认模板的占位符。模板缺失或占位符错误时，对应 AI 接口返回 503，词汇功能仍可用。

运行 `cd server && .venv/bin/python -m pytest tests -q` 使用隔离的内存数据库和本地模拟模型服务。
