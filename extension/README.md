# Otter · Chrome 扩展

[English](README.en.md) · [安装与使用](../README.md)

在此目录运行 `npm ci` 安装依赖，运行 `npm run dev` 启动开发模式，或运行 `npm run build` 生成正式构建。在 Chrome 中加载 `dist/`，不要选择源码目录。

从仓库根目录构建时，请参阅[构建和打包说明](../README.md#从源码构建)。修改吉祥物后，按[图标说明](../docs/design-icons.md)重新生成 PNG。

如需输出到共享目录，设置 `EXTENSION_SHARED_ROOT` 后运行 `npm run build:shared` 或 `npm run pack:shared`。默认共享目录为 `/mnt/hgfs/Share`。

## 弹窗回归检查

在此目录运行 `npm run lint`、`npm test` 和 `npm run build`。加载构建产物后，按 [弹窗导航](../design.md#弹窗导航) 在 320 和 390 像素宽度下检查以下操作。

- 切换紧凑列表、完整卡片和语境分组。重新打开弹窗，确认所选视图保留。展开长词条后仍能滚动查看原句、编辑和删除。
- 打开英文网页，检查「阅读」的词汇分布、建议预习和收藏。点击顶部进度进入「练习」，各完成一次复习和填空，在「统计」核对今日表现与周期数据。
- 打开右上角设置，保存学习计划后返回练习页，核对进度。修改朗读偏好后返回，检查放弃修改的提示。确认「数据与备份」可在独立标签页打开。
