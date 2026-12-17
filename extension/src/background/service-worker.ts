import { createBackendClient } from '../backend'
import { loadAppConfig } from '../config/appConfig'
import { syncWord } from './optionalServerSync'
import {
  createWord,
  listWords,
  updateWordTranslation,
} from '../repository/wordRepository'
import { notifyWordsChanged } from './wordsChanged'
import type {
  ExplainRequest,
  Message,
  RewriteRequest,
  SaveWordRequest,
  UpdateWordRequest,
} from '../types'

/** Avoid hung fetch when the backend is down so popup never spins forever. */
const API_TIMEOUT_MS = 15_000

function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  // Keep the deadline active while the backend client consumes the response body.
  return fetch(url, { ...init, signal: AbortSignal.timeout(API_TIMEOUT_MS) })
}

async function handleMessage(message: Message): Promise<unknown> {
  const cfg = await loadAppConfig()
  const client = createBackendClient(cfg, fetchWithTimeout)

  switch (message.type) {
    case 'REWRITE_TEXT': {
      const payload = message.payload as RewriteRequest
      return client.rewrite(payload)
    }
    case 'EXPLAIN_TEXT': {
      const payload = message.payload as ExplainRequest
      return client.explain(payload)
    }
    case 'SAVE_WORD': {
      const payload = message.payload as SaveWordRequest
      const word = await createWord(payload)
      notifyWordsChanged()
      void syncWord(cfg, word, 'create')
      return word
    }
    case 'UPDATE_WORD': {
      const payload = message.payload as UpdateWordRequest
      const word = await updateWordTranslation(payload.id, payload.translation)
      notifyWordsChanged()
      void syncWord(cfg, word, 'edit')
      return word
    }
    case 'GET_WORDS':
      return listWords()
    default:
      return { error: 'Unknown message type' }
  }
}

chrome.runtime.onMessage.addListener(
  (message: Message, _s, sendResponse) => {
    if (
      message &&
      typeof message === 'object' &&
      'type' in message &&
      (message as { type: string }).type === 'WORDS_CHANGED'
    ) {
      return false
    }
    void handleMessage(message)
      .then(sendResponse)
      .catch((e: unknown) => {
        sendResponse({ error: e instanceof Error ? e.message : String(e) })
      })
    return true
  },
)
