import { API_PREFIX, CLIENT_API_VERSION } from '../api/version'
import type { AppConfig } from '../config/appConfig'
import { DEFAULT_LOCAL_API_BASE } from '../constants'
import type {
  ExplainRequest,
  ExplainResponse,
  RewriteRequest,
  RewriteResponse,
  SaveWordRequest,
  UpdateWordRequest,
  Word,
} from '../types'

export type FetchWithTimeout = (
  url: string,
  init: RequestInit,
) => Promise<Response>

/**
 * Core abstraction: extension code depends on this contract, not on “local vs hosted”.
 * Use HTTPS for non-loopback deployments.
 */
export interface BackendClient {
  rewrite(input: RewriteRequest): Promise<RewriteResponse>
  explain(input: ExplainRequest): Promise<ExplainResponse>
  saveWord(input: SaveWordRequest | Word): Promise<Word>
  updateWord(input: UpdateWordRequest): Promise<Word>
}

export interface HttpBackendClient extends BackendClient {
  getWords(): Promise<unknown>
}

export class BackendError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const EXTENSION_KEY_HEADER = 'Extension-Key'
const CLIENT_VERSION_HEADER = 'Client-API-Version'

class BaseHttpBackendClient implements HttpBackendClient {
  protected readonly config: AppConfig
  private readonly fetchWithTimeout: FetchWithTimeout

  constructor(config: AppConfig, fetchWithTimeout: FetchWithTimeout) {
    this.config = config
    this.fetchWithTimeout = fetchWithTimeout
  }

  /** Subclasses override to add mode-specific auth headers. */
  protected authHeaders(): Record<string, string> {
    return {}
  }

  protected baseHeaders(): Record<string, string> {
    return {
      [CLIENT_VERSION_HEADER]: CLIENT_API_VERSION,
      ...this.authHeaders(),
    }
  }

  protected resolveBaseUrl(): string {
    const u = this.config.apiBaseUrl?.trim()
    const raw = u || DEFAULT_LOCAL_API_BASE
    return raw.replace(/\/$/, '')
  }

  private async request<T>(method: 'GET' | 'POST' | 'PATCH', path: string, body?: object): Promise<T> {
    const headers = this.baseHeaders()
    if (body) headers['Content-Type'] = 'application/json'
    const res = await this.fetchWithTimeout(`${this.resolveBaseUrl()}${path}`, {
      redirect: 'error',
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    })
    if (!res.ok) {
      const error = await res.json().catch(() => null)
      const fallback = res.status === 422 ? '请检查输入内容和长度' : `请求失败（${res.status}）`
      throw new BackendError(res.status, typeof error?.detail === 'string' ? error.detail : fallback)
    }
    return res.json()
  }

  async rewrite(input: RewriteRequest): Promise<RewriteResponse> {
    return this.request('POST', `${API_PREFIX}/rewrite`, {
      text: input.text,
      styles: input.styles,
    })
  }

  async explain(input: ExplainRequest): Promise<ExplainResponse> {
    return this.request('POST', `${API_PREFIX}/explain`, {
      text: input.text,
      sentence: input.sentence ?? '',
    })
  }

  async saveWord(input: SaveWordRequest | Word): Promise<Word> {
    return this.request('POST', `${API_PREFIX}/words`, {
      id: 'id' in input ? input.id : undefined,
      word: input.word,
      sentence: input.sentence,
      source_url: input.source_url,
      source_site: input.source_site,
      source_title: input.source_title,
    })
  }

  async updateWord(input: UpdateWordRequest): Promise<Word> {
    return this.request('PATCH', `${API_PREFIX}/words/${encodeURIComponent(input.id)}`, {
      translation: input.translation,
    })
  }

  async getWords(): Promise<unknown> {
    return this.request('GET', `${API_PREFIX}/words`)
  }
}

/** Self-hosted / LAN / localhost — optional extension-side key for gated deployments. */
export class LocalHttpBackendClient extends BaseHttpBackendClient {
  protected authHeaders(): Record<string, string> {
    const k = this.config.localApiKey?.trim()
    if (!k) {
      return {}
    }
    return { [EXTENSION_KEY_HEADER]: k }
  }
}

/** Remote API — no extension-stored secret in the default OSS UI (bring-your-own URL). */
export class HostedHttpBackendClient extends BaseHttpBackendClient {
  protected authHeaders(): Record<string, string> {
    return {}
  }
}

export function createBackendClient(
  config: AppConfig,
  fetchWithTimeout: FetchWithTimeout,
): HttpBackendClient {
  const Impl =
    config.backendMode === 'hosted'
      ? HostedHttpBackendClient
      : LocalHttpBackendClient
  return new Impl(config, fetchWithTimeout)
}
