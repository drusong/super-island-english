import { useEffect, useMemo, useState } from 'react'
import {
  Award,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Download,
  History,
  Lock,
  Star,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react'
import type { PlayerProgress, PracticeMode } from '../types'
import { ACHIEVEMENTS, getLevelInfo } from '../data/achievements'
import { ALL_SENTENCES, ALL_WORDS, UNITS } from '../data/curriculum'
import { soundEngine } from '../utils/audio'
import { formatDuration, formatTimestamp } from '../utils/gameEngine'

interface ProgressDrawerProps {
  open: boolean
  initialTab: 'history' | 'achievements' | 'book'
  progress: PlayerProgress
  onClose: () => void
  onUpdateName: (name: string) => void
  onImportProgress: (data: PlayerProgress) => void
  onResetProgress: () => void
}

const TIER_STYLES = {
  bronze: 'from-amber-100 to-orange-100 border-amber-300 text-amber-800',
  silver: 'from-slate-100 to-sky-100 border-sky-300 text-sky-800',
  gold: 'from-yellow-100 to-amber-200 border-amber-400 text-amber-900',
  diamond: 'from-purple-100 via-pink-100 to-sky-100 border-purple-400 text-purple-900',
}

export function ProgressDrawer({
  open,
  initialTab,
  progress,
  onClose,
  onUpdateName,
  onImportProgress,
  onResetProgress,
}: ProgressDrawerProps) {
  const [tab, setTab] = useState<'history' | 'achievements' | 'book'>(initialTab)
  const [modeFilter, setModeFilter] = useState<'all' | PracticeMode>('all')
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [bookUnit, setBookUnit] = useState<number>(0)
  const [nameInput, setNameInput] = useState(progress.playerName)
  const [importMsg, setImportMsg] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setTab(initialTab)
      setNameInput(progress.playerName)
    }
  }, [open, initialTab, progress.playerName])

  const levelInfo = useMemo(() => getLevelInfo(progress.xp), [progress.xp])

  if (!open) return null

  const filteredRecords = progress.records.filter(
    (r) => modeFilter === 'all' || r.mode === modeFilter
  )

  const avgScore =
    progress.records.length > 0
      ? Math.round(
          progress.records.reduce((acc, r) => acc + r.score, 0) / progress.records.length
        )
      : 0

  const unlockedCount = Object.keys(progress.unlockedAchievements).length

  const unitWords = ALL_WORDS.filter((w) => w.unit === bookUnit)
  const unitSentences = ALL_SENTENCES.filter((s) => s.unit === bookUnit)

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(progress, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `super-island-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as PlayerProgress
        if (!Array.isArray(parsed.records)) throw new Error('Invalid format')
        onImportProgress(parsed)
        setImportMsg('✅ 档案导入成功！')
      } catch {
        setImportMsg('❌ 文件格式不对，请选择本网站导出的 JSON 档案')
      }
      window.setTimeout(() => setImportMsg(null), 3000)
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/45 p-3 backdrop-blur-sm sm:p-5">
      <div className="glass-panel animate-pop flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-[2rem]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200/80 bg-white/70 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="text-3xl">{levelInfo.emoji}</span>
            <div>
              <h2 className="font-display text-xl font-bold text-slate-800 sm:text-2xl">
                {progress.playerName}的冒险档案
              </h2>
              <p className="text-xs font-bold text-slate-500">
                Lv.{levelInfo.level} {levelInfo.title} · ⭐ {progress.totalStars} 颗星 · 🏅{' '}
                {unlockedCount}/{ACHIEVEMENTS.length} 成就
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-toy rounded-2xl bg-slate-100 p-2 text-slate-600 shadow-[0_3px_0_#cbd5e1]"
            aria-label="关闭"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-3 gap-2 bg-slate-50/80 px-5 py-3">
          {[
            { key: 'history' as const, label: '成绩记录', icon: History },
            { key: 'achievements' as const, label: `成就徽章 (${unlockedCount}/${ACHIEVEMENTS.length})`, icon: Award },
            { key: 'book' as const, label: '词句图鉴 & 档案', icon: BookOpen },
          ].map((item) => {
            const Icon = item.icon
            const active = tab === item.key
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`btn-toy flex items-center justify-center gap-1.5 rounded-2xl px-3 py-2 text-xs font-black sm:text-sm ${
                  active
                    ? 'bg-sky-500 text-white shadow-[0_4px_0_#0284c7]'
                    : 'bg-white text-slate-600 ring-1 ring-slate-200'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            )
          })}
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {tab === 'history' && (
            <div>
              {/* Summary Strip */}
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-2xl bg-sky-50 p-3 text-center">
                  <div className="text-xs font-bold text-sky-600">累计练习</div>
                  <div className="font-display text-2xl font-bold text-sky-700">
                    {progress.records.length} 次
                  </div>
                </div>
                <div className="rounded-2xl bg-amber-50 p-3 text-center">
                  <div className="text-xs font-bold text-amber-600">平均得分</div>
                  <div className="font-display text-2xl font-bold text-amber-700">
                    {avgScore} 分
                  </div>
                </div>
                <div className="rounded-2xl bg-emerald-50 p-3 text-center">
                  <div className="text-xs font-bold text-emerald-600">累计星星</div>
                  <div className="font-display text-2xl font-bold text-emerald-700">
                    ⭐ {progress.totalStars}
                  </div>
                </div>
              </div>

              {/* Recent 10 Score Mini Bar Chart */}
              {progress.records.length > 0 && (
                <div className="mt-4 rounded-2xl bg-white p-3.5 ring-1 ring-slate-200/80">
                  <div className="mb-2 text-xs font-extrabold text-slate-500">
                    📈 最近练习得分曲线（最多显示近 10 次）
                  </div>
                  <div className="flex h-20 items-end gap-2">
                    {[...progress.records]
                      .slice(0, 10)
                      .reverse()
                      .map((r) => (
                        <div key={r.id} className="flex flex-1 flex-col items-center gap-1">
                          <span className="text-[10px] font-black text-slate-600">{r.score}</span>
                          <div
                            className={`w-full max-w-8 rounded-t-lg ${
                              r.mode === 'word'
                                ? 'bg-gradient-to-t from-amber-400 to-orange-400'
                                : 'bg-gradient-to-t from-sky-400 to-indigo-500'
                            }`}
                            style={{ height: `${Math.max(12, Math.round(r.score * 0.56))}px` }}
                          />
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* Mode Filter */}
              <div className="mt-4 flex items-center gap-2">
                {(
                  [
                    ['all', '全部记录'],
                    ['word', '🔤 单词填空'],
                    ['sentence', '🧩 句子排序'],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setModeFilter(k)}
                    className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                      modeFilter === k
                        ? 'bg-slate-800 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Record List */}
              {filteredRecords.length === 0 ? (
                <div className="mt-6 rounded-3xl bg-slate-50 py-10 text-center text-sm font-bold text-slate-400">
                  还没有练习记录哦，快去 3D 冒险岛完成第一次挑战吧！🚀
                </div>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {filteredRecords.map((r) => {
                    const isOpen = expandedId === r.id
                    return (
                      <div
                        key={r.id}
                        className="rounded-2xl bg-white p-3.5 shadow-xs ring-1 ring-slate-200/80"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`rounded-xl px-2.5 py-1 text-xs font-black text-white ${
                                r.mode === 'word' ? 'bg-amber-500' : 'bg-indigo-500'
                              }`}
                            >
                              {r.mode === 'word' ? '单词填空' : '句子排序'}
                            </span>
                            <div>
                              <div className="text-sm font-black text-slate-800">
                                {r.scopeLabel} · 第 {r.batchNumber} 批
                              </div>
                              <div className="text-xs font-bold text-slate-500">
                                完成时间：{formatTimestamp(r.completedAt)} · 用时{' '}
                                {formatDuration(r.durationSec)} · 重复 {r.overlapWithPrev}
                                {r.mode === 'word' ? '词' : '句'}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-3">
                            <div className="text-right">
                              <div className="font-display text-xl font-bold text-amber-600">
                                {r.score} 分
                              </div>
                              <div className="flex items-center justify-end gap-0.5">
                                {[1, 2, 3].map((s) => (
                                  <Star
                                    key={s}
                                    className={`h-3.5 w-3.5 ${
                                      s <= r.stars
                                        ? 'fill-amber-400 text-amber-500'
                                        : 'fill-slate-200 text-slate-200'
                                    }`}
                                  />
                                ))}
                              </div>
                            </div>

                            {r.mistakes.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setExpandedId(isOpen ? null : r.id)}
                                className="flex items-center gap-1 rounded-xl bg-rose-50 px-2.5 py-1.5 text-xs font-extrabold text-rose-600"
                              >
                                错题 {r.mistakes.length}
                                {isOpen ? (
                                  <ChevronUp className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                )}
                              </button>
                            )}
                          </div>
                        </div>

                        {isOpen && r.mistakes.length > 0 && (
                          <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-2.5">
                            {r.mistakes.map((m) => (
                              <div
                                key={m.id}
                                className="flex items-center justify-between rounded-xl bg-rose-50/60 px-3 py-1.5 text-xs"
                              >
                                <div>
                                  <span className="font-display text-sm font-bold text-slate-800">
                                    {m.answer}
                                  </span>
                                  <span className="ml-2 font-bold text-slate-500">{m.prompt}</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => soundEngine.speak(m.answer, true)}
                                  className="rounded-lg bg-white p-1 text-sky-600 shadow-xs"
                                >
                                  <Volume2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'achievements' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {ACHIEVEMENTS.map((ach) => {
                const unlockedAt = progress.unlockedAchievements[ach.id]
                return (
                  <div
                    key={ach.id}
                    className={`flex items-center gap-3 rounded-2xl border-2 p-3.5 transition-all ${
                      unlockedAt
                        ? `bg-gradient-to-br ${TIER_STYLES[ach.tier]}`
                        : 'border-slate-200 bg-slate-50/80 opacity-70'
                    }`}
                  >
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl ${
                        unlockedAt ? 'bg-white/85 shadow-sm' : 'bg-slate-200/80 grayscale'
                      }`}
                    >
                      {unlockedAt ? ach.emoji : <Lock className="h-5 w-5 text-slate-400" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-black">{ach.title}</span>
                        <span className="shrink-0 rounded-full bg-white/75 px-2 py-0.5 text-[10px] font-black">
                          +{ach.xpReward} XP
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs font-bold opacity-80">{ach.desc}</p>
                      {unlockedAt && (
                        <p className="mt-1 text-[10px] font-extrabold opacity-75">
                          🎉 解锁于 {formatTimestamp(unlockedAt)}
                        </p>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {tab === 'book' && (
            <div className="space-y-5">
              {/* Unit Vocabulary & Sentence Reference */}
              <div>
                <div className="mb-2 text-sm font-black text-slate-700">
                  📚 单元知识图鉴（点击任意词句即可发音磨耳朵）
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {UNITS.map((u) => (
                    <button
                      key={u.unit}
                      type="button"
                      onClick={() => setBookUnit(u.unit)}
                      className={`rounded-xl px-2.5 py-1 text-xs font-black transition-all ${
                        bookUnit === u.unit
                          ? 'text-white shadow-sm'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                      style={bookUnit === u.unit ? { backgroundColor: u.color } : undefined}
                    >
                      {u.emoji} U{u.unit}
                    </button>
                  ))}
                </div>

                <div className="mt-3 rounded-2xl bg-white p-3.5 ring-1 ring-slate-200">
                  <div className="text-xs font-black text-amber-700">
                    ⭐ 四会单词 ({unitWords.filter((w) => w.skill === 'four').length}) & 🔹 三会单词 (
                    {unitWords.filter((w) => w.skill === 'three').length})
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {unitWords.map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => soundEngine.speak(w.word, true)}
                        className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-bold transition-transform hover:scale-105 ${
                          w.skill === 'four'
                            ? 'bg-amber-50 text-amber-900 ring-1 ring-amber-300'
                            : 'bg-sky-50 text-sky-900 ring-1 ring-sky-200'
                        }`}
                      >
                        <span>{w.emoji}</span>
                        <span className="font-display font-bold">{w.word}</span>
                        <span className="text-slate-500">{w.meaning}</span>
                      </button>
                    ))}
                  </div>

                  <div className="mt-4 text-xs font-black text-indigo-700">
                    🧩 重点句子 ({unitSentences.length})
                  </div>
                  <div className="mt-2 space-y-1.5">
                    {unitSentences.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => soundEngine.speak(s.sentence, true)}
                        className="flex w-full items-center justify-between gap-2 rounded-xl bg-indigo-50/60 px-3 py-2 text-left text-xs transition-colors hover:bg-indigo-100/70"
                      >
                        <div>
                          <span className="font-display text-sm font-bold text-slate-800">
                            {s.sentence}
                          </span>
                          <span className="ml-2 font-bold text-slate-500">{s.translation}</span>
                        </div>
                        <Volume2 className="h-4 w-4 shrink-0 text-indigo-500" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Profile & Backup Controls */}
              <div className="rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200">
                <div className="text-sm font-black text-slate-700">⚙️ 探险家昵称与档案备份</div>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={nameInput}
                    maxLength={14}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="输入小朋友昵称"
                    className="rounded-xl border-2 border-slate-200 bg-white px-3 py-1.5 text-sm font-bold text-slate-700 focus:border-sky-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => onUpdateName(nameInput.trim() || '小小探险家')}
                    className="btn-toy rounded-xl bg-sky-500 px-3.5 py-1.5 text-xs font-black text-white shadow-[0_3px_0_#0284c7]"
                  >
                    保存昵称
                  </button>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExport}
                    className="btn-toy flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-extrabold text-slate-700 ring-1 ring-slate-300"
                  >
                    <Download className="h-3.5 w-3.5" />
                    导出学习档案
                  </button>

                  <label className="btn-toy flex cursor-pointer items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-extrabold text-slate-700 ring-1 ring-slate-300">
                    <Upload className="h-3.5 w-3.5" />
                    导入档案恢复
                    <input type="file" accept="application/json" onChange={handleImportFile} className="hidden" />
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm('确定要清空所有练习记录、星星和成就吗？此操作无法撤销。')) {
                        onResetProgress()
                      }
                    }}
                    className="btn-toy ml-auto flex items-center gap-1 rounded-xl bg-rose-50 px-3 py-1.5 text-xs font-extrabold text-rose-600 ring-1 ring-rose-200"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    清空重置
                  </button>
                </div>
                {importMsg && <div className="mt-2 text-xs font-black text-sky-700">{importMsg}</div>}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
