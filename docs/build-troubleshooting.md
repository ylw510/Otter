# 构建问题排查

## Chrome 扩展构建

目录：`extension/`；根目录封装命令：`npm run install:extension` / `build:extension` / `pack:extension`（等价于 `./otter-extension.sh`，Linux/macOS）。

### 推荐环境

- **Node.js 22.12+**（与 CI 一致）
- 扩展依赖安装在 **`extension/node_modules`**；请在**仓库根目录**执行根级 `npm` 脚本，或进入 `extension/` 后使用其 `package.json` 中的脚本

### 常见问题

#### 1. `npm ci` / `npm install` 报错或脚本找不到

- 确认当前目录：根目录脚本使用 `npm --prefix extension`，**不要在错误的目录**重复执行导致两套 `node_modules` 混乱。
- 若锁文件与 `package.json` 不一致，在 `extension/` 内可改用 `npm install` 再提交更新后的锁文件（团队流程以项目约定为准）。

#### 2. Windows 下 `npm run pack:extension` 失败

打包脚本在 **Windows** 上会调用 **PowerShell** 与 .NET `System.IO.Compression` 生成 zip（见 `extension/scripts/pack-zip.mjs`）。请确认：

- 系统可执行 `powershell`（默认可用）；
- 输出路径中尽量避免未被脚本转义的**单引号**等特殊字符（脚本已对路径中的 `'` 做了转义，异常路径若仍失败可换简单路径重试）。

#### 3. Linux / macOS 下打包失败：`zip: command not found`

在非 Windows 平台上，zip 依赖系统自带的 **`zip`** 命令（Info-ZIP）。若未安装：

- **Debian/Ubuntu**：`sudo apt install zip`
- **macOS**：通常已自带；若使用精简环境，可通过 Homebrew 安装 `zip`

#### 4. `sharp`（图标等）安装失败

`sharp` 会下载平台对应的预编译二进制。若代理或网络导致下载失败，可检查网络、镜像或公司防火墙；极少数环境需满足 `sharp` 文档中的**本机构建**条件（一般不必）。

#### 5. 构建产物应该加载哪个目录？

- 使用根目录 **`npm run build:extension`**（或 `pack`）：默认未打包目录为 **`build/extension/`**。
- 仅在 **`extension/`** 内执行 `npm run build`：产物为 **`extension/dist/`**。在 `chrome://extensions` 中加载对应目录即可。
