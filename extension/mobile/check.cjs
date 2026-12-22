const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const path = require('node:path')
const root = process.env.OTTER_ASSETS || path.resolve(__dirname, '../../android/app/build/generated/learning')
const origin = 'https://appassets.androidplatform.net'

async function check(browser) {
  const page = await browser.newPage({
    viewport: { width: 360, height: 760 },
    hasTouch: true,
    isMobile: true,
  })
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('dialog', (dialog) => dialog.accept())
  page.on('pageerror', (e) => {
    errors.push(e)
    console.error(e)
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.error(msg.text())
  })
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    assert.equal(url.origin, origin)
    return route.fulfill({ path: path.join(root, url.pathname) })
  })
  await page.addInitScript(() => {
    window.OtterHost = {
      usage: () => '[]',
      takeArticle: () => '',
      load: () => localStorage.db || '',
      commit(data) {
        if (window.rejectWrite) return false
        localStorage.db = data
        return true
      },
      inbox: () =>
        localStorage.acked || !localStorage.hasCapture
          ? '[]'
          : JSON.stringify([
              {
                token: 1,
                word: 'bank',
                sentence: 'We sat on the river bank.',
                explanation: '河岸',
                source_url: '',
                source_site: 'Android',
                preserveExisting: true,
              },
            ]),
      acknowledge() {
        localStorage.acked = 'yes'
        return true
      },
      preferences: () =>
        JSON.stringify({
          profile: 'test',
          provider: 'openai',
          model: 'gpt-4.1-mini',
          base: 'https://api.openai.com/v1',
          autoSave: true,
          backup: false,
        }),
      invoke(id, method, args) {
        window.lastCall = { method, args: JSON.parse(args) }
        if (method === 'backup') {
          const { method, condition, data } = window.lastCall.args
          if (method === 'GET')
            return window.otterReply(
              id,
              null,
              window.remote ? { status: 200, data: window.remote, etag: '"v1"' } : { status: 404 },
            )
          if (condition !== (window.remote ? '"v1"' : '*'))
            return window.otterReply(id, null, { status: 412 })
          window.remote = data
          return window.otterReply(id, null, { status: 201 })
        }
        if (method === 'saveFile') window.file = window.lastCall.args.data
        window.otterReply(id, null, method === 'openFile' ? window.file : { content: '河岸' })
      },
      configure() {},
      stopSpeech() {},
    }
  })
  try {
    await page.goto(origin + '/mobile/panel.html')
    const send = (type, payload) => page.evaluate((cmd) => chrome.runtime.sendMessage(cmd), { type, payload })
    const button = (name) => page.getByRole('button', { name, exact: true })
    const ready = async () => {
      await page.getByText('我的词库').waitFor()
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    }
    await page.getByText('收藏你的第一个单词').waitFor()
    assert.equal(
      await page
        .locator('header')
        .innerText()
        .then((text) => text.includes('助手')),
      false,
    )
    assert.deepEqual(await page.locator('nav button').allTextContents(), ['词库', '阅读', '练习', '统计'])
    if (process.env.SCREENSHOTS) await page.screenshot({ path: process.env.SCREENSHOTS + '/home.png' })
    await button('设置').tap()
    await button('X 划词悬浮窗').waitFor()
    if (process.env.SCREENSHOTS) await page.screenshot({ path: process.env.SCREENSHOTS + '/settings.png' })
    for (const [name, action] of [
      ['模型与 API Key', 'modelSettings'],
      ['X 划词悬浮窗', 'overlaySettings'],
      ['添加剪贴板查词快捷按钮', 'addLookupTile'],
    ]) {
      await button(name).tap()
      assert.equal(await page.evaluate(() => window.lastCall.method), action)
    }
    await button('‹ 返回').tap()
    await page.getByText('收藏你的第一个单词').waitFor()
    await button('阅读').tap()
    await button('设置').tap()
    await button('模型与 API Key').waitFor()
    await page.goBack()
    await button('＋ 添加文章').waitFor()
    await page.evaluate(() => {
      localStorage.hasCapture = 'yes'
    })
    await page.reload()
    await ready()
    const [word] = await send('GET_WORDS')
    assert.equal(word.explanation, '河岸')
    const lookup = { text: word.word, sentence: word.sentence }
    assert.equal((await send('EXPLAIN_TEXT', lookup)).explanation, '河岸')
    assert.equal((await page.evaluate(() => window.lastCall.args.input)).sentence, word.sentence)
    assert.equal((await send('EXPLAIN_TEXT', lookup)).cached, true)
    assert.ok(!(await send('EXPLAIN_TEXT', { ...lookup, sentence: 'I opened a bank account.' })).cached)

    await page.evaluate(() => {
      window.rejectWrite = true
    })
    assert.match((await send('DELETE_WORD', { id: word.id })).error, /保存失败/)
    assert.equal((await send('GET_WORDS'))[0].id, word.id)
    await page.evaluate(() => {
      localStorage.removeItem('acked')
    })
    await page.reload()
    await ready()
    assert.equal((await send('GET_WORDS')).length, 1)
    if (process.env.SCREENSHOTS) await page.screenshot({ path: process.env.SCREENSHOTS + '/words.png' })
    await button('练习').tap()
    if (process.env.SCREENSHOTS) await page.screenshot({ path: process.env.SCREENSHOTS + '/practice.png' })
    await page.getByText('间隔复习', { exact: true }).tap()
    await button('显示释义').tap()
    await page.getByRole('button', { name: /良好/ }).tap()
    await page.waitForFunction(
      async () => (await chrome.runtime.sendMessage({ type: 'GET_WORDS' }))[0].schedule?.reps === 1,
    )
    await button('统计').tap()
    await button('阅读').tap()
    await button('＋ 添加文章').tap()
    await page
      .locator('textarea')
      .fill(
        'We sat on the river bank. They go all out to make guests feel welcome. A young otter started swimming in the water.',
      )
    await button('本机分析阅读难度').tap()
    await button('沉浸阅读 ↗').tap()
    await page.locator('.prose-body mark').first().waitFor()
    const point = await page
      .locator('.prose-body [data-line]')
      .nth(1)
      .evaluate((el) => {
        const range = document.createRange()
        const offset = el.textContent.indexOf('out')
        range.setStart(el.firstChild, offset)
        range.setEnd(el.firstChild, offset + 3)
        const rect = range.getBoundingClientRect()
        return [rect.x + rect.width / 2, rect.y + rect.height / 2]
      })
    await page.touchscreen.tap(...point)
    if (process.env.SCREENSHOTS) await page.screenshot({ path: process.env.SCREENSHOTS + '/reader.png' })
    await button('收藏短语').tap()
    await page.getByText('短语已收藏').waitFor()
    await button('模型解释 · 可能收费').tap()
    await page.getByText('已收藏', { exact: true }).waitFor()
    assert.match(await page.evaluate(() => window.lastCall.args.input.sentence), /go all out/)
    await page.getByText('阅读库', { exact: true }).first().tap()
    await button('设置').tap()
    await page.locator('input[type=password]').first().fill('sample-password')
    await button('加密导出 .otter').tap()
    await page.getByText('备份已导出').waitFor()
    assert.equal(await page.evaluate(() => atob(window.file).slice(0, 7)), 'OTTER01')
    await page.locator('input[type=url]').fill('https://example.org/words.otter')
    await button('推送加密快照').tap()
    await page.getByText('加密快照已推送').waitFor()
    assert.equal(await page.evaluate(() => atob(window.remote).slice(0, 7)), 'OTTER01')
    await button('拉取合并').tap()
    await page.getByText(/已合并 0 张词卡/).waitFor()
    const count = (await send('GET_WORDS')).length
    await send('DELETE_WORD', { id: word.id })
    await button('合并导入').tap()
    await page.getByText(/导入 1 张词卡/).waitFor()
    await page.evaluate(() => {
      window.file = btoa('invalid')
    })
    await button('替换导入').tap()
    await page.getByText(/文件不是 SQLite/).waitFor()
    await page.reload()
    await page.locator('.popup').waitFor()
    const result = await send('GET_WORDS')
    assert.equal(result.length, count)
    assert.equal(result.find((row) => row.id === word.id).schedule.reps, 1)
    assert.equal((await send('LIBRARY', { action: 'list' })).list.length, 1)
    assert.deepEqual(errors, [])
  } catch (e) {
    console.log((await page.innerText('body')).slice(0, 800))
    throw e
  }
  console.log('Mobile study, storage, reader and backup checks passed')
}
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    headless: true,
  })
  try {
    await check(browser)
  } finally {
    await browser.close()
  }
})()
