import { useEffect } from 'react'
import confetti from 'canvas-confetti'
import { Award, CheckCircle2, Clock, Cloud, Flame, Home, RefreshCw, Star, Volume2 } from 'lucide-react'
import type { AchievementDef, PracticeRecord } from '../types'
import { soundEngine } from '../utils/audio'
import { formatDuration, formatTimestamp, SENTENCE_MAX_OVERLAP, WORD_MAX_OVERLAP } from '../utils/gameEngine'

interface VictoryModalProps {
  record: PracticeRecord
  xpGained: number
  newAchievements: AchievementDef[]
  cloudCode: string | null
  cloudSyncing: boolean
  onOpenCloudSync: () => void
  onPlayNextBatch: () => void
  onBackHome: () => void
}

export function VictoryModal({
  record,
  xpGained,
  newAchievements,
  cloudCode,
  cloudSyncing,
  onOpenCloudSync,
  onPlayNextBatch,
  onBackHome,
}: VictoryModalProps) {
  useEffect(() => {
    const end = Date.now() + 900
    const frame = () => {
      confetti({
        particleCount: 4,
        angle: 60,
        spread: 58,
        origin: { x: 0.05, y: 0.7 },
        colors: ['#ff6b8a', '#ffd166', '#4da6ff', '#2ecc71', '#a55eea'],
      })
      confetti({
        particleCount: 4,
        angle: 120,
        spread: 58,
        origin: { x: 0.95, y: 0.7 },
        colors: ['#ff6b8a', '#ffd166', '#4da6ff', '#2ecc71', '#a55eea'],
      })
      if (Date.now() < end) requestAnimationFrame(frame)
    }
    frame()
  }, [])

  const maxAllowed = record.mode === 'word' ? WORD_MAX_OVERLAP : SENTENCE_MAX_OVERLAP
  const unitWord = record.mode === 'word' ? '词' : '句'

  return (
    <div className="relative z-20 mx-auto flex min-h-screen w-full max-w-2xl flex-col items-center justify-center px-3 py-6 sm:px-5">
      <div className="glass-panel animate-pop w-full rounded-[2.2rem] p-5 sm:p-7">
        {/* Stars & Title */}
        <div className="flex flex-col items-center text-center">
          <div className="flex items-center gap-2">
            {[1, 2, 3].map((s) => (
              <Star
                key={s}
                className={`h-11 w-11 transition-transform sm:h-14 sm:w-14 ${
                  s <= record.stars
                    ? 'scale-110 fill-amber-400 text-amber-500 drop-shadow-[0_4px_8px_rgba(245,158,11,0.45)]'
                    : 'fill-slate-200 text-slate-300'
                }`}
              />
            ))}
          </div>

          <h2 className="font-display mt-3 text-3xl font-bold text-slate-800 sm:text-4xl">
            {record.score === 100
              ? '完美满分！超级小英雄！🎉'
              : record.score >= 80
                ? '太厉害啦！冒险大成功！🌟'
                : '完成挑战！越练越熟练！💪'}
          </h2>
          <p className="mt-1 text-sm font-bold text-slate-500">
            {record.mode === 'word' ? '单词填空大闯关' : '重要句子排序'} · {record.scopeLabel} · 第{' '}
            {record.batchNumber} 批
          </p>
        </div>

        {/* Key Stats Grid */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl bg-gradient-to-br from-amber-50 to-orange-100 p-3 text-center">
            <div className="text-xs font-extrabold text-amber-700">本次得分</div>
            <div className="font-display mt-1 text-3xl font-bold text-amber-600">
              {record.score}
              <span className="text-base">分</span>
            </div>
          </div>

          <div className="rounded-2xl bg-gradient-to-br from-sky-50 to-blue-100 p-3 text-center">
            <div className="flex items-center justify-center gap-1 text-xs font-extrabold text-sky-700">
              <Clock className="h-3.5 w-3.5" />
              练习用时
            </div>
            <div className="font-display mt-1 text-2xl font-bold text-sky-600">
              {formatDuration(record.durationSec)}
            </div>
          </div>

          <div className="rounded-2xl bg-gradient-to-br from-emerald-50 to-green-100 p-3 text-center">
            <div className="flex items-center justify-center gap-1 text-xs font-extrabold text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" />
              首次答对
            </div>
            <div className="font-display mt-1 text-2xl font-bold text-emerald-600">
              {record.firstTryCorrect} / {record.totalCount}
            </div>
          </div>

          <div className="rounded-2xl bg-gradient-to-br from-rose-50 to-pink-100 p-3 text-center">
            <div className="flex items-center justify-center gap-1 text-xs font-extrabold text-rose-700">
              <Flame className="h-3.5 w-3.5" />
              最高连击
            </div>
            <div className="font-display mt-1 text-2xl font-bold text-rose-600">
              {record.maxCombo} 连击
            </div>
          </div>
        </div>

        {/* Timestamp & Rotation Check */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-600">
          <span>🕒 完成时间：{formatTimestamp(record.completedAt)}</span>
          <span className="text-emerald-600">
            🔄 与上次重复 {record.overlapWithPrev} {unitWord}（上限 ≤ {maxAllowed} ✓）
          </span>
          <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-purple-700">
            +{xpGained} XP 经验
          </span>
        </div>

        {/* Cloud Sync Strip */}
        <div className="mt-2.5 flex items-center justify-between gap-2 rounded-2xl bg-sky-50/90 px-4 py-2 text-xs font-bold text-sky-800">
          {cloudCode ? (
            <>
              <span className="flex items-center gap-1.5">
                <Cloud className="h-4 w-4 text-sky-500" />
                {cloudSyncing
                  ? `正在将本次成绩同步到云端 (${cloudCode})...`
                  : `本次成绩已自动云端同步（档案码：${cloudCode}）`}
              </span>
              <button
                type="button"
                onClick={onOpenCloudSync}
                className="shrink-0 font-black text-sky-600 hover:underline"
              >
                分享链接
              </button>
            </>
          ) : (
            <>
              <span className="flex items-center gap-1.5 text-slate-600">
                <Cloud className="h-4 w-4 text-slate-400" />
                成绩已存在本机，开启云同步即可在 iPad / 手机自动共享
              </span>
              <button
                type="button"
                onClick={onOpenCloudSync}
                className="shrink-0 rounded-xl bg-sky-500 px-2.5 py-1 text-[11px] font-black text-white"
              >
                开启云同步
              </button>
            </>
          )}
        </div>

        {/* Newly Unlocked Achievements */}
        {newAchievements.length > 0 && (
          <div className="mt-4 rounded-3xl bg-gradient-to-r from-amber-100 via-yellow-50 to-orange-100 p-4 ring-2 ring-amber-300">
            <div className="flex items-center gap-1.5 text-sm font-black text-amber-800">
              <Award className="h-5 w-5 text-amber-600" />
              恭喜解锁 {newAchievements.length} 枚新成就徽章！
            </div>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {newAchievements.map((ach) => (
                <div
                  key={ach.id}
                  className="flex items-center gap-2.5 rounded-2xl bg-white/90 px-3 py-2 shadow-sm"
                >
                  <span className="text-2xl">{ach.emoji}</span>
                  <div>
                    <div className="text-sm font-black text-slate-800">{ach.title}</div>
                    <div className="text-[11px] font-bold text-slate-500">
                      {ach.desc} (+{ach.xpReward} XP)
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Mistakes Review Box */}
        {record.mistakes.length > 0 && (
          <div className="mt-4 rounded-3xl bg-rose-50/80 p-4 ring-1 ring-rose-200">
            <div className="text-sm font-black text-rose-700">
              📝 小错题巩固（共 {record.mistakes.length} 题，点喇叭再听一遍吧）：
            </div>
            <div className="mt-2 max-h-40 space-y-1.5 overflow-y-auto pr-1">
              {record.mistakes.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-sm shadow-xs"
                >
                  <div>
                    <span className="font-display font-bold text-slate-800">{m.answer}</span>
                    <span className="ml-2 text-xs font-bold text-slate-500">{m.prompt}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => soundEngine.speak(m.answer, true)}
                    className="btn-toy rounded-lg bg-sky-100 p-1.5 text-sky-600"
                    title="朗读"
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={onPlayNextBatch}
            className="btn-toy flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-emerald-400 to-emerald-500 px-5 py-3.5 text-base font-black text-white shadow-[0_5px_0_#059669]"
          >
            <RefreshCw className="h-5 w-5" />
            再来下一批（换新题！）
          </button>

          <button
            type="button"
            onClick={onBackHome}
            className="btn-toy flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-sky-400 to-sky-500 px-5 py-3.5 text-base font-black text-white shadow-[0_5px_0_#0284c7]"
          >
            <Home className="h-5 w-5" />
            返回 3D 冒险岛
          </button>
        </div>
      </div>
    </div>
  )
}
