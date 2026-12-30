import type { PlayerProgress } from '../types'
import { isValidSyncCode, normalizeSyncCode } from './mergeProgress'

const CLOUD_CODE_KEY = 'super_island_cloud_code_v1'
const LAST_SYNC_KEY = 'super_island_last_sync_v1'

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error'

export interface PullResult {
  ok: boolean
  exists?: boolean
  updatedAt?: string
  progress?: PlayerProgress
  error?: string
}

export interface PushResult {
  ok: boolean
  updatedAt?: string
  progress?: PlayerProgress
  error?: string
}

export function loadSavedCloudCode(): string | null {
  if (typeof window === 'undefined') return null
  try {
    const val = window.localStorage.getItem(CLOUD_CODE_KEY)
    if (!val) return null
    const clean = normalizeSyncCode(val)
    return isValidSyncCode(clean) ? clean : null
  } catch {
    return null
  }
}

export function saveCloudCode(code: string | null): void {
  if (typeof window === 'undefined') return
  try {
    if (!code) {
      window.localStorage.removeItem(CLOUD_CODE_KEY)
      window.localStorage.removeItem(LAST_SYNC_KEY)
    } else {
      window.localStorage.setItem(CLOUD_CODE_KEY, normalizeSyncCode(code))
    }
  } catch {
    // Ignore storage errors
  }
}

export function loadLastSyncedAt(): string | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage.getItem(LAST_SYNC_KEY)
  } catch {
    return null
  }
}

export function saveLastSyncedAt(iso: string): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(LAST_SYNC_KEY, iso)
  } catch {
    // Ignore
  }
}

/**
 * Reads `?sync=<code>` from URL query parameters on initial load,
 * persists it, and cleans the URL so sharing/reloading stays neat.
 */
export function consumeSyncCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null
  try {
    const url = new URL(window.location.href)
    const param = url.searchParams.get('sync')
    if (!param) return null
    const clean = normalizeSyncCode(param)
    if (!isValidSyncCode(clean)) return null
    saveCloudCode(clean)
    url.searchParams.delete('sync')
    window.history.replaceState({}, '', url.pathname + url.search + url.hash)
    return clean
  } catch {
    return null
  }
}

export function buildShareSyncUrl(code: string): string {
  const origin =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://super-island-english.netlify.app'
  return `${origin}/?sync=${encodeURIComponent(normalizeSyncCode(code))}`
}

const CODE_WORDS = ['star', 'sparky', 'island', 'sunny', 'kite', 'frog', 'panda', 'cloud', 'magic']

export function generateFriendlySyncCode(): string {
  const word = CODE_WORDS[Math.floor(Math.random() * CODE_WORDS.length)]
  const num = Math.floor(1000 + Math.random() * 9000)
  return `${word}-${num}`
}

export async function pullProgressFromCloud(code: string): Promise<PullResult> {
  try {
    const res = await fetch(`/api/sync?code=${encodeURIComponent(normalizeSyncCode(code))}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    })
    const text = await res.text()
    const data = JSON.parse(text) as PullResult
    if (!res.ok) {
      return { ok: false, error: data.error || `请求失败 (${res.status})` }
    }
    return data
  } catch {
    return { ok: false, error: '当前环境未连接云端或网络离线，成绩已安全保存在本机' }
  }
}

export async function pushProgressToCloud(
  code: string,
  progress: PlayerProgress,
  replace = false
): Promise<PushResult> {
  try {
    const res = await fetch('/api/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        code: normalizeSyncCode(code),
        progress,
        replace,
      }),
    })
    const text = await res.text()
    const data = JSON.parse(text) as PushResult
    if (!res.ok) {
      return { ok: false, error: data.error || `保存失败 (${res.status})` }
    }
    return data
  } catch {
    return { ok: false, error: '网络离线，成绩已先保存在本机，联网后自动同步' }
  }
}
