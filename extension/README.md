# Otter · Chrome 扩展

[English](README.en.md) · [安装与使用](../README.md)

在此目录运行 `npm ci` 安装依赖，运行 `npm run dev` 启动开发模式，或运行 `npm run build` 生成正式构建。在 Chrome 中加载 `dist/`，不要选择源码目录。

从仓库根目录构建时，请参阅[构建和打包说明](../README.md#从源码构建)。修改吉祥物后，按[图标说明](../docs/design-icons.md)重新生成 PNG。

如需输出到共享目录，设置 `EXTENSION_SHARED_ROOT` 后运行 `npm run build:shared` 或 `npm run pack:shared`。默认共享目录为 `/mnt/hgfs/Share`。
