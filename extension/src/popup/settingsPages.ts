export const titles = {
  menu: '设置', web: '网页阅读', speech: '英文朗读', study: '学习计划',
  translation: '翻译方式', cache: '收藏与缓存', backup: '数据与备份', diagnostics: '高级与诊断',
}

export type SettingsPage = Exclude<keyof typeof titles, 'backup'>
