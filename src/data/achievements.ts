import type { AchievementDef, PlayerProgress, PracticeRecord } from '../types'
import { getSentencesForScope, getWordsForScope } from './curriculum'

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_voyage',
    title: '初次启航',
    desc: '完成你的第 1 次英语冒险练习',
    emoji: '⛵',
    tier: 'bronze',
    xpReward: 40,
  },
  {
    id: 'word_hunter',
    title: '单词小猎手',
    desc: '完成 1 轮单词字母填空挑战',
    emoji: '🔤',
    tier: 'bronze',
    xpReward: 40,
  },
  {
    id: 'sentence_builder',
    title: '造句小建筑师',
    desc: '完成 1 轮重要句子排序挑战',
    emoji: '🧩',
    tier: 'bronze',
    xpReward: 40,
  },
  {
    id: 'combo_5',
    title: '连击小超人',
    desc: '单轮练习达成 5 连击首次答对',
    emoji: '🔥',
    tier: 'bronze',
    xpReward: 50,
  },
  {
    id: 'perfect_100',
    title: '满分小冠军',
    desc: '单轮练习获得 100 分满分！',
    emoji: '🏆',
    tier: 'silver',
    xpReward: 80,
  },
  {
    id: 'speed_flash',
    title: '闪电小飞侠',
    desc: '2 分钟内完成练习且得分 ≥ 80 分',
    emoji: '⚡',
    tier: 'silver',
    xpReward: 70,
  },
  {
    id: 'combo_10',
    title: '连击魔法师',
    desc: '单轮练习达成 10 连击首次答对',
    emoji: '🌈',
    tier: 'silver',
    xpReward: 90,
  },
  {
    id: 'diligent_bee',
    title: '勤奋小蜜蜂',
    desc: '累计完成 5 次冒险练习',
    emoji: '🐝',
    tier: 'silver',
    xpReward: 80,
  },
  {
    id: 'star_collector_15',
    title: '星星收藏家',
    desc: '累计收集 15 颗金色星星',
    emoji: '⭐',
    tier: 'silver',
    xpReward: 80,
  },
  {
    id: 'four_skill_master',
    title: '四会核心王',
    desc: '累计首次答对 30 个四会重点单词',
    emoji: '💎',
    tier: 'gold',
    xpReward: 100,
  },
  {
    id: 'unstoppable_20',
    title: '20连击传说',
    desc: '单词填空单轮 20 题全连击通关！',
    emoji: '👑',
    tier: 'gold',
    xpReward: 150,
  },
  {
    id: 'veteran_captain',
    title: '冒险老船长',
    desc: '累计完成 15 次冒险练习',
    emoji: '🏴‍☠️',
    tier: 'gold',
    xpReward: 120,
  },
  {
    id: 'star_king_50',
    title: '超级星际王',
    desc: '累计收集 50 颗金色星星',
    emoji: '🌟',
    tier: 'gold',
    xpReward: 150,
  },
  {
    id: 'u04_words_complete',
    title: 'U0–U4 词汇通关',
    desc: '将 U0–U4 全部 112 个单词至少练完一轮',
    emoji: '🗺️',
    tier: 'diamond',
    xpReward: 200,
  },
  {
    id: 'u04_sentences_complete',
    title: 'U0–U4 句型大师',
    desc: '将 U0–U4 全部 50 句重点句至少练完一轮',
    emoji: '📜',
    tier: 'diamond',
    xpReward: 200,
  },
  {
    id: 'bonus_explorer',
    title: '进阶岛探险家',
    desc: '在 U5–U9 进阶岛屿完成一次练习',
    emoji: '🏝️',
    tier: 'gold',
    xpReward: 100,
  },
]

export interface LevelInfo {
  level: number
  title: string
  emoji: string
  currentXp: number
  nextLevelXp: number
  progressPct: number
}

const LEVELS = [
  { minXp: 0, title: '英语小萌新', emoji: '🐣' },
  { minXp: 120, title: '拼写小勇士', emoji: '🛡️' },
  { minXp: 300, title: '魔法词匠', emoji: '🪄' },
  { minXp: 560, title: '造句小骑士', emoji: '🐴' },
  { minXp: 900, title: '星光岛主', emoji: '🏝️' },
  { minXp: 1350, title: '彩虹大法师', emoji: '🧙' },
  { minXp: 1900, title: '超级英语王', emoji: '👑' },
]

export function getLevelInfo(xp: number): LevelInfo {
  let idx = 0
  for (let i = LEVELS.length - 1; i >= 0; i--) {
    if (xp >= LEVELS[i].minXp) {
      idx = i
      break
    }
  }
  const curr = LEVELS[idx]
  const next = LEVELS[idx + 1]
  if (!next) {
    return {
      level: idx + 1,
      title: curr.title,
      emoji: curr.emoji,
      currentXp: xp,
      nextLevelXp: xp,
      progressPct: 100,
    }
  }
  const span = next.minXp - curr.minXp
  const gained = xp - curr.minXp
  return {
    level: idx + 1,
    title: curr.title,
    emoji: curr.emoji,
    currentXp: xp,
    nextLevelXp: next.minXp,
    progressPct: Math.min(100, Math.round((gained / span) * 100)),
  }
}

export function evaluateNewAchievements(
  progress: PlayerProgress,
  latestRecord: PracticeRecord
): AchievementDef[] {
  const already = progress.unlockedAchievements
  const newlyUnlocked: AchievementDef[] = []

  const totalSessions = progress.records.length
  const u04WordTotal = getWordsForScope('u0-u4').length
  const u04SentenceTotal = getSentencesForScope('u0-u4').length
  const u04WordSeen = progress.rotations['word:u0-u4']?.seenAllIds.length ?? 0
  const u04SentenceSeen = progress.rotations['sentence:u0-u4']?.seenAllIds.length ?? 0

  const checks: Record<string, boolean> = {
    first_voyage: totalSessions >= 1,
    word_hunter: progress.records.some((r) => r.mode === 'word'),
    sentence_builder: progress.records.some((r) => r.mode === 'sentence'),
    combo_5: latestRecord.maxCombo >= 5,
    perfect_100: latestRecord.score === 100,
    speed_flash: latestRecord.durationSec <= 120 && latestRecord.score >= 80,
    combo_10: latestRecord.maxCombo >= 10,
    diligent_bee: totalSessions >= 5,
    star_collector_15: progress.totalStars >= 15,
    four_skill_master: progress.fourSkillCorrectTotal >= 30,
    unstoppable_20: latestRecord.mode === 'word' && latestRecord.maxCombo >= 20,
    veteran_captain: totalSessions >= 15,
    star_king_50: progress.totalStars >= 50,
    u04_words_complete: u04WordSeen >= u04WordTotal,
    u04_sentences_complete: u04SentenceSeen >= u04SentenceTotal,
    bonus_explorer:
      latestRecord.scope === 'u5-u9' ||
      latestRecord.scope === 'all' ||
      ['u5', 'u6', 'u7', 'u8', 'u9'].includes(latestRecord.scope),
  }

  for (const def of ACHIEVEMENTS) {
    if (!already[def.id] && checks[def.id]) {
      newlyUnlocked.push(def)
    }
  }

  return newlyUnlocked
}
