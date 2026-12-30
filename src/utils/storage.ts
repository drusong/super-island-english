import type { PlayerProgress } from '../types'

const STORAGE_KEY = 'super_island_english_progress_v1'

export function createDefaultProgress(): PlayerProgress {
  return {
    playerName: '小小探险家',
    xp: 0,
    totalStars: 0,
    fourSkillCorrectTotal: 0,
    unlockedAchievements: {},
    records: [],
    rotations: {},
    settings: {
      soundEnabled: true,
      speechEnabled: true,
      autoSpeak: true,
      enable3D: true,
    },
  }
}

export function loadProgress(): PlayerProgress {
  if (typeof window === 'undefined') return createDefaultProgress()
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return createDefaultProgress()
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>
    const def = createDefaultProgress()
    return {
      ...def,
      ...parsed,
      settings: {
        ...def.settings,
        ...(parsed.settings ?? {}),
      },
      unlockedAchievements: parsed.unlockedAchievements ?? {},
      records: Array.isArray(parsed.records) ? parsed.records : [],
      rotations: parsed.rotations ?? {},
    }
  } catch {
    return createDefaultProgress()
  }
}

export function saveProgress(progress: PlayerProgress): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress))
  } catch {
    // Ignore quota errors
  }
}
