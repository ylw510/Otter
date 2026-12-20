import { useEffect, useMemo, useState } from 'react'
import { contentPreferences,loadAppConfig } from '../config/appConfig'
import { STORAGE_KEYS } from '../constants'
import { dailyReview, defaultStudy, localDay, readStudySettings } from '../learning'
import { getActivity, getWords } from '../utils/storage'
import type { Activity, Word } from '../types'
import { defaults } from './readingPreferences'

// One live queue for the header, practice hub and review screen.
export function useStudy() {
  const [words, setWords] = useState<Word[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [now, setNow] = useState(Date.now)
  const [settings, setSettings] = useState(defaultStudy)
  const [preferences, setPreferences] = useState(defaults)
  const day = localDay(new Date(now))
  const plan = useMemo(() => dailyReview(words, now, settings), [words, now, settings])
  const [retry, setRetry] = useState(0)
  const reload = () => setRetry(n => n + 1)

  useEffect(() => {
    void chrome.runtime.sendMessage({ type: 'GET_PREFERENCES' })
      .then(value => { if (value?.speech && value.translationMode) setPreferences(value) }).catch(() => {})
    void chrome.storage.local.get(STORAGE_KEYS.study)
      .then(data => setSettings(readStudySettings(data[STORAGE_KEYS.study]))).catch(() => {})
    const update=(changes:Record<string,unknown>)=>{
      if (Object.values(STORAGE_KEYS).some(key=>key in changes)) void loadAppConfig().then(cfg=>{
        setSettings(cfg.study)
        setPreferences(contentPreferences(cfg))
      }).catch(()=>{})
    }
    chrome.storage.onChanged.addListener(update)
    return ()=>chrome.storage.onChanged.removeListener(update)
  }, [])

  useEffect(() => {
    let version = 0
    async function refresh() {
      const current = ++version
      try {
        const list = await getWords()
        if (current === version) {
          setWords(list)
          setNow(Date.now())
          setError('')
          setLoading(false)
        }
      } catch (e) {
        if (current === version) {
          setError(e instanceof Error ? e.message : '读取词库失败')
          setLoading(false)
        }
      }
    }
    const update = (msg: { type?: string }) => { if (msg?.type === 'WORDS_CHANGED') void refresh() }
    void refresh()
    chrome.runtime.onMessage.addListener(update)
    return () => {
      version++
      chrome.runtime.onMessage.removeListener(update)
    }
  }, [retry])

  const nextDue = plan.nextDue
  useEffect(() => {
    const midnight = new Date(now)
    midnight.setHours(24, 0, 0, 0)
    const wakeAt = Math.min(midnight.getTime(), nextDue > now ? nextDue : Infinity)
    const update = () => setNow(Date.now())
    const timer = window.setTimeout(update, Math.max(1, wakeAt - Date.now()))
    window.addEventListener('focus', update)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('focus', update)
    }
  }, [now, nextDue])

  return { words, loading, error, reload, now, day, settings, preferences, plan, setSettings, setPreferences }
}

export function useActivity(words: Word[], day: string) {
  const [activity, setActivity] = useState<Activity[]>()
  const [error, setError] = useState('')
  useEffect(() => {
    let version = 0
    async function refresh() {
      const current = ++version
      try {
        const data = await getActivity()
        if (current === version) {
          setActivity(data)
          setError('')
        }
      } catch (e) {
        if (current === version) setError(e instanceof Error ? e.message : '统计读取失败')
      }
    }
    void refresh()
    const timer = setInterval(refresh, 60_000)
    return () => {
      version++
      clearInterval(timer)
    }
  }, [words, day])
  return { activity, error }
}
