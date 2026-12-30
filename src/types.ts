export type SkillLevel = 'four' | 'three'

export type PracticeMode = 'word' | 'sentence'

export type ScopeKey = 'u0-u4' | 'u5-u9' | 'all' | `u${number}`

export interface UnitMeta {
  unit: number
  title: string
  cnTitle: string
  islandZone: string
  emoji: string
  color: string
  group: 'core' | 'bonus'
}

export interface WordItem {
  id: string
  word: string
  meaning: string
  skill: SkillLevel
  unit: number
  emoji: string
  note?: string
}

export interface SentenceItem {
  id: string
  sentence: string
  translation: string
  unit: number
  emoji: string
}

export interface BlankSlot {
  charIndex: number
  expected: string
}

export interface WordQuestion {
  item: WordItem
  blanks: BlankSlot[]
  options: { id: string; letter: string }[]
}

export interface SentenceToken {
  id: string
  text: string
}

export interface SentenceQuestion {
  item: SentenceItem
  correctTokens: string[]
  shuffledTokens: SentenceToken[]
}

export interface MistakeEntry {
  id: string
  prompt: string
  answer: string
  unit: number
}

export interface PracticeRecord {
  id: string
  mode: PracticeMode
  scope: ScopeKey
  scopeLabel: string
  completedAt: string // ISO string
  durationSec: number
  totalCount: number
  firstTryCorrect: number
  score: number // 0 - 100
  stars: 1 | 2 | 3
  maxCombo: number
  overlapWithPrev: number
  batchNumber: number
  mistakes: MistakeEntry[]
}

export interface RotationState {
  queue: string[]
  lastSessionIds: string[]
  batchCount: number
  completedCycles: number
  seenAllIds: string[]
}

export interface AchievementDef {
  id: string
  title: string
  desc: string
  emoji: string
  tier: 'bronze' | 'silver' | 'gold' | 'diamond'
  xpReward: number
}

export interface PlayerProgress {
  playerName: string
  xp: number
  totalStars: number
  fourSkillCorrectTotal: number
  unlockedAchievements: Record<string, string> // id -> ISO date
  records: PracticeRecord[]
  rotations: Record<string, RotationState> // `${mode}:${scope}` -> state
  settings: {
    soundEnabled: boolean
    speechEnabled: boolean
    autoSpeak: boolean
    enable3D: boolean
  }
}

export type SceneMood =
  | 'idle'
  | 'playing'
  | 'celebrate'
  | 'super-celebrate'
  | 'encourage'
  | 'victory'

export interface SceneSignal {
  type: SceneMood
  combo?: number
  nonce: number
}
