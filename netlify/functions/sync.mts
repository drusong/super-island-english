import { createHash } from 'node:crypto'
import { getStore } from '@netlify/blobs'
import type { Config, Context } from '@netlify/functions'
import type { PlayerProgress } from '../../src/types'
import { isValidSyncCode, mergePlayerProgress, normalizeSyncCode } from '../../src/utils/mergeProgress'

interface StoredCloudEnvelope {
  version: 1
  updatedAt: string
  progress: PlayerProgress
}

const MAX_BODY_BYTES = 512 * 1024 // 512 KB cap

const JSON_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store, max-age=0',
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: JSON_HEADERS,
  })
}

function blobKeyForCode(code: string): string {
  const hash = createHash('sha256').update(`super-island-v1:${code}`).digest('hex')
  return `profile_${hash}`
}

function isValidProgressShape(data: unknown): data is PlayerProgress {
  if (!data || typeof data !== 'object') return false
  const p = data as Partial<PlayerProgress>
  return (
    typeof p.playerName === 'string' &&
    typeof p.xp === 'number' &&
    typeof p.totalStars === 'number' &&
    Array.isArray(p.records) &&
    typeof p.unlockedAchievements === 'object' &&
    p.unlockedAchievements !== null &&
    typeof p.rotations === 'object' &&
    p.rotations !== null
  )
}

export default async (req: Request, _context: Context): Promise<Response> => {
  try {
    const store = getStore({
      name: 'super-island-progress',
      consistency: 'strong',
    })

    if (req.method === 'GET') {
      const url = new URL(req.url)
      const rawCode = url.searchParams.get('code') ?? ''
      const code = normalizeSyncCode(rawCode)
      if (!isValidSyncCode(code)) {
        return jsonResponse(
          { ok: false, error: '档案码格式不正确（需 4–24 位字母、数字、下划线或连字符）' },
          400
        )
      }

      const key = blobKeyForCode(code)
      const existing = (await store.get(key, { type: 'json' })) as StoredCloudEnvelope | null
      if (!existing || !existing.progress) {
        return jsonResponse({ ok: true, exists: false })
      }

      return jsonResponse({
        ok: true,
        exists: true,
        updatedAt: existing.updatedAt,
        progress: existing.progress,
      })
    }

    if (req.method === 'POST') {
      const rawText = await req.text()
      if (rawText.length > MAX_BODY_BYTES) {
        return jsonResponse({ ok: false, error: '同步数据过大' }, 413)
      }

      let payload: { code?: string; progress?: unknown; replace?: boolean }
      try {
        payload = JSON.parse(rawText)
      } catch {
        return jsonResponse({ ok: false, error: '无效的 JSON 请求体' }, 400)
      }

      const code = normalizeSyncCode(payload.code ?? '')
      if (!isValidSyncCode(code)) {
        return jsonResponse(
          { ok: false, error: '档案码格式不正确（需 4–24 位字母、数字、下划线或连字符）' },
          400
        )
      }

      if (!isValidProgressShape(payload.progress)) {
        return jsonResponse({ ok: false, error: '学习档案数据结构无效' }, 400)
      }

      const key = blobKeyForCode(code)
      const existing = (await store.get(key, { type: 'json' })) as StoredCloudEnvelope | null

      const finalProgress =
        payload.replace || !existing?.progress
          ? payload.progress
          : mergePlayerProgress(existing.progress, payload.progress, {
              keepExistingSettings: false,
              preferIncomingName: true,
            })

      const updatedAt = new Date().toISOString()
      const envelope: StoredCloudEnvelope = {
        version: 1,
        updatedAt,
        progress: finalProgress,
      }

      await store.setJSON(key, envelope)

      return jsonResponse({
        ok: true,
        updatedAt,
        progress: finalProgress,
      })
    }

    return jsonResponse({ ok: false, error: 'Method Not Allowed' }, 405)
  } catch (err) {
    console.error('[api/sync] error:', err)
    return jsonResponse(
      { ok: false, error: '云端同步服务暂时不可用，已为您保存在本机浏览器中' },
      500
    )
  }
}

export const config: Config = {
  path: '/api/sync',
}
