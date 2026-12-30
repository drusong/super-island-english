import type { PlayerProgress, PracticeRecord, RotationState } from '../types'

const ACHIEVEMENT_XP_MAP: Record<string, number> = {
  first_voyage: 40,
  word_hunter: 40,
  sentence_builder: 40,
  combo_5: 50,
  perfect_100: 80,
  speed_flash: 70,
  combo_10: 90,
  diligent_bee: 80,
  star_collector_15: 80,
  four_skill_master: 100,
  unstoppable_20: 150,
  veteran_captain: 120,
  star_king_50: 150,
  u04_words_complete: 200,
  u04_sentences_complete: 200,
  bonus_explorer: 100,
}

export const SYNC_CODE_REGEX = /^[a-z0-9][a-z0-9_-]{3,23}$/

export function normalizeSyncCode(raw: string): string {
  return raw.trim().toLowerCase()
}

export function isValidSyncCode(raw: string): boolean {
  return SYNC_CODE_REGEX.test(normalizeSyncCode(raw))
}

function mergeRotation(a?: RotationState, b?: RotationState): RotationState {
  if (!a) return b!
  if (!b) return a

  const primary = b.batchCount >= a.batchCount ? b : a
  const seen = Array.from(new Set([...a.seenAllIds, ...b.seenAllIds]))

  return {
    queue: primary.queue,
    lastSessionIds: primary.lastSessionIds,
    batchCount: Math.max(a.batchCount, b.batchCount),
    completedCycles: Math.max(a.completedCycles, b.completedCycles),
    seenAllIds: seen,
  }
}

/**
 * Losslessly merges two PlayerProgress snapshots across devices:
 * - Unions all practice records by unique `id` (newest first, up to 300)
 * - Unions all unlocked achievements (keeping earliest unlock time)
 * - Recomputes deterministic stars & XP from the merged union (never double-counting or losing offline sessions)
 * - Preserves whichever batch rotation state is further ahead while unioning seen items
 */
export function mergePlayerProgress(
  existing: PlayerProgress,
  incoming: PlayerProgress,
  options: { keepExistingSettings?: boolean; preferIncomingName?: boolean } = {}
): PlayerProgress {
  const { keepExistingSettings = false, preferIncomingName = true } = options

  // 1. Merge records by id
  const recordMap = new Map<string, PracticeRecord>()
  for (const r of existing.records ?? []) {
    if (r && r.id) recordMap.set(r.id, r)
  }
  for (const r of incoming.records ?? []) {
    if (r && r.id && !recordMap.has(r.id)) {
      recordMap.set(r.id, r)
    }
  }
  const mergedRecords = Array.from(recordMap.values())
    .sort((a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime())
    .slice(0, 300)

  // 2. Merge unlocked achievements (earliest timestamp wins)
  const mergedAchievements: Record<string, string> = {
    ...(existing.unlockedAchievements ?? {}),
  }
  for (const [achId, unlockedAt] of Object.entries(incoming.unlockedAchievements ?? {})) {
    const prev = mergedAchievements[achId]
    if (!prev || new Date(unlockedAt).getTime() < new Date(prev).getTime()) {
      mergedAchievements[achId] = unlockedAt
    }
  }

  // 3. Merge batch rotations per `${mode}:${scope}`
  const mergedRotations: Record<string, RotationState> = {}
  const allRotKeys = new Set([
    ...Object.keys(existing.rotations ?? {}),
    ...Object.keys(incoming.rotations ?? {}),
  ])
  for (const key of allRotKeys) {
    mergedRotations[key] = mergeRotation(existing.rotations?.[key], incoming.rotations?.[key])
  }

  // 4. Recompute deterministic stars & XP from merged unique records + achievements
  const computedStars = mergedRecords.reduce((sum, r) => sum + (r.stars || 0), 0)
  const computedSessionXp = mergedRecords.reduce(
    (sum, r) => sum + Math.max(20, Math.round((r.score || 0) * 0.6) + (r.stars || 1) * 15),
    0
  )
  const computedAchXp = Object.keys(mergedAchievements).reduce(
    (sum, id) => sum + (ACHIEVEMENT_XP_MAP[id] ?? 0),
    0
  )

  const totalStars = Math.max(computedStars, existing.totalStars ?? 0, incoming.totalStars ?? 0)
  const xp = Math.max(computedSessionXp + computedAchXp, existing.xp ?? 0, incoming.xp ?? 0)
  const fourSkillCorrectTotal = Math.max(
    existing.fourSkillCorrectTotal ?? 0,
    incoming.fourSkillCorrectTotal ?? 0
  )

  // 5. Name resolution (avoid clobbering a custom name with default placeholder)
  const DEFAULT_NAME = '小小探险家'
  let playerName = existing.playerName || DEFAULT_NAME
  if (preferIncomingName) {
    if (incoming.playerName && incoming.playerName !== DEFAULT_NAME) {
      playerName = incoming.playerName
    } else if (!existing.playerName || existing.playerName === DEFAULT_NAME) {
      playerName = incoming.playerName || DEFAULT_NAME
    }
  } else if (playerName === DEFAULT_NAME && incoming.playerName) {
    playerName = incoming.playerName
  }

  return {
    playerName,
    xp,
    totalStars,
    fourSkillCorrectTotal,
    unlockedAchievements: mergedAchievements,
    records: mergedRecords,
    rotations: mergedRotations,
    settings: keepExistingSettings ? existing.settings : incoming.settings ?? existing.settings,
  }
}
