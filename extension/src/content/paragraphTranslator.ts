// One instance per reading session. The caller submits paragraphs serially.
export class ParagraphTranslator {
  private cache = new Map<string, string>()
  private sent = 0
  private failure?: Error

  private readonly request: (text: string) => Promise<string>

  constructor(request: (text: string) => Promise<string>) {
    this.request = request
  }

  resume() {
    this.failure = undefined
  }

  async translate(text: string) {
    const cached = this.cache.get(text)
    if (cached) return cached
    if (text.length > 5000) throw new Error('段落过长，请选择较短的文本翻译。')
    if (this.sent + text.length > 100_000) throw new Error('本轮已达翻译上限，请重新开启。')
    // Avoid repeating a billing, rate limit or language pack failure for every visible paragraph.
    if (this.failure) throw this.failure
    this.sent += text.length
    try {
      const value = await this.request(text)
      if (!value?.trim()) throw new Error('翻译未返回结果')
      this.cache.set(text, value)
      return value
    } catch (error) {
      this.failure = error instanceof Error ? error : new Error('翻译失败')
      throw this.failure
    }
  }
}
