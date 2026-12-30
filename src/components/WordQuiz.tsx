import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Flame, Lightbulb, Sparkles, Timer, Volume2 } from 'lucide-react'
import type { MistakeEntry, SceneMood, WordQuestion } from '../types'
import { UNITS } from '../data/curriculum'
import { soundEngine } from '../utils/audio'
import { formatDuration, WORD_MAX_OVERLAP } from '../utils/gameEngine'

export interface WordQuizResult {
  durationSec: number
  totalCount: number
  firstTryCorrect: number
  fourSkillFirstTryCorrect: number
  score: number
  maxCombo: number
  mistakes: MistakeEntry[]
}

interface WordQuizProps {
  questions: WordQuestion[]
  batchNumber: number
  overlapWithPrev: number
  scopeLabel: string
  soundEnabled: boolean
  speechEnabled: boolean
  autoSpeak: boolean
  onSceneMood: (mood: SceneMood, combo?: number) => void
  onComplete: (result: WordQuizResult) => void
  onExit: () => void
}

export function WordQuiz({
  questions,
  batchNumber,
  overlapWithPrev,
  scopeLabel,
  soundEnabled,
  speechEnabled,
  autoSpeak,
  onSceneMood,
  onComplete,
  onExit,
}: WordQuizProps) {
  const [index, setIndex] = useState(0)
  // Filled option per blank index (0 or 1)
  const [filled, setFilled] = useState<({ id: string; letter: string } | null)[]>([])
  const [status, setStatus] = useState<'answering' | 'wrong' | 'correct'>('answering')
  const [wrongBlankIndexes, setWrongBlankIndexes] = useState<number[]>([])
  const [hadMistakeOnCurrent, setHadMistakeOnCurrent] = useState(false)
  const [hintFlash, setHintFlash] = useState<string | null>(null)

  const [firstTryCorrect, setFirstTryCorrect] = useState(0)
  const [fourSkillFirstTry, setFourSkillFirstTry] = useState(0)
  const [combo, setCombo] = useState(0)
  const [maxCombo, setMaxCombo] = useState(0)
  const [mistakes, setMistakes] = useState<MistakeEntry[]>([])
  const [elapsedSec, setElapsedSec] = useState(0)

  const startTimeRef = useRef<number>(Date.now())
  const advanceTimerRef = useRef<number | null>(null)
  const clearWrongTimerRef = useRef<number | null>(null)

  const current = questions[index]
  const unitMeta = useMemo(
    () => UNITS.find((u) => u.unit === current?.item.unit) ?? UNITS[0],
    [current]
  )

  // Live timer
  useEffect(() => {
    startTimeRef.current = Date.now()
    const id = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startTimeRef.current) / 1000))
    }, 500)
    return () => window.clearInterval(id)
  }, [])

  // Reset per question & optional auto-speak
  useEffect(() => {
    if (!current) return
    setFilled(current.blanks.map(() => null))
    setStatus('answering')
    setWrongBlankIndexes([])
    setHadMistakeOnCurrent(false)
    setHintFlash(null)
    if (autoSpeak && speechEnabled) {
      const t = window.setTimeout(() => {
        soundEngine.speak(current.item.word, speechEnabled)
      }, 220)
      return () => window.clearTimeout(t)
    }
  }, [index, current, autoSpeak, speechEnabled])

  useEffect(() => {
    return () => {
      if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current)
      if (clearWrongTimerRef.current) window.clearTimeout(clearWrongTimerRef.current)
    }
  }, [])

  if (!current) return null

  const activeBlankIdx = filled.findIndex((f) => f === null)
  const usedOptionIds = new Set(filled.filter(Boolean).map((f) => f!.id))

  const finishQuestion = (
    nextFirstTry: number,
    nextFourSkill: number,
    nextMaxCombo: number,
    nextMistakes: MistakeEntry[]
  ) => {
    if (index + 1 >= questions.length) {
      const durationSec = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000))
      const score = Math.round((nextFirstTry / questions.length) * 100)
      onComplete({
        durationSec,
        totalCount: questions.length,
        firstTryCorrect: nextFirstTry,
        fourSkillFirstTryCorrect: nextFourSkill,
        score,
        maxCombo: nextMaxCombo,
        mistakes: nextMistakes,
      })
    } else {
      setIndex((prev) => prev + 1)
    }
  }

  const handleSelectOption = (opt: { id: string; letter: string }) => {
    if (status !== 'answering' || usedOptionIds.has(opt.id)) return
    const targetSlot = filled.findIndex((f) => f === null)
    if (targetSlot === -1) return

    soundEngine.playPop(soundEnabled)
    const nextFilled = [...filled]
    nextFilled[targetSlot] = opt
    setFilled(nextFilled)

    // Auto-check as soon as all blanks are filled
    if (nextFilled.every((f) => f !== null)) {
      const wrongPositions: number[] = []
      current.blanks.forEach((blank, bIdx) => {
        const picked = nextFilled[bIdx]?.letter ?? ''
        if (picked.toLowerCase() !== blank.expected.toLowerCase()) {
          wrongPositions.push(bIdx)
        }
      })

      if (wrongPositions.length === 0) {
        // Correct!
        setStatus('correct')
        const isFirstTry = !hadMistakeOnCurrent
        const nextFirstTry = isFirstTry ? firstTryCorrect + 1 : firstTryCorrect
        const nextFourSkill =
          isFirstTry && current.item.skill === 'four' ? fourSkillFirstTry + 1 : fourSkillFirstTry
        const nextCombo = isFirstTry ? combo + 1 : 0
        const nextMaxCombo = Math.max(maxCombo, nextCombo)

        setFirstTryCorrect(nextFirstTry)
        setFourSkillFirstTry(nextFourSkill)
        setCombo(nextCombo)
        setMaxCombo(nextMaxCombo)

        soundEngine.playCorrect(soundEnabled, Math.max(1, nextCombo))
        soundEngine.speak(current.item.word, speechEnabled)
        onSceneMood(nextCombo >= 3 ? 'super-celebrate' : 'celebrate', nextCombo)

        advanceTimerRef.current = window.setTimeout(() => {
          finishQuestion(nextFirstTry, nextFourSkill, nextMaxCombo, mistakes)
        }, 900)
      } else {
        // Wrong — keep any right blank, gently clear wrong blank(s)
        setStatus('wrong')
        setWrongBlankIndexes(wrongPositions)
        setCombo(0)
        soundEngine.playWrong(soundEnabled)
        onSceneMood('encourage')

        if (!hadMistakeOnCurrent) {
          setHadMistakeOnCurrent(true)
          setMistakes((prev) => [
            ...prev,
            {
              id: current.item.id,
              prompt: current.item.meaning,
              answer: current.item.word,
              unit: current.item.unit,
            },
          ])
        }

        clearWrongTimerRef.current = window.setTimeout(() => {
          setFilled((prev) =>
            prev.map((item, idx) => (wrongPositions.includes(idx) ? null : item))
          )
          setWrongBlankIndexes([])
          setStatus('answering')
        }, 620)
      }
    }
  }

  const handleClearBlank = (blankIdx: number) => {
    if (status !== 'answering' || !filled[blankIdx]) return
    soundEngine.playRemove(soundEnabled)
    const next = [...filled]
    next[blankIdx] = null
    setFilled(next)
  }

  const handleHint = () => {
    if (status !== 'answering') return
    const targetIdx = activeBlankIdx >= 0 ? activeBlankIdx : 0
    const expected = current.blanks[targetIdx]?.expected
    if (!expected) return
    soundEngine.playPop(soundEnabled)
    setHintFlash(`第 ${targetIdx + 1} 空提示字母：${expected}`)
    if (!hadMistakeOnCurrent) {
      setHadMistakeOnCurrent(true)
      setCombo(0)
      setMistakes((prev) =>
        prev.some((m) => m.id === current.item.id)
          ? prev
          : [
              ...prev,
              {
                id: current.item.id,
                prompt: current.item.meaning,
                answer: current.item.word,
                unit: current.item.unit,
              },
            ]
      )
    }
    window.setTimeout(() => setHintFlash(null), 1600)
  }

  const chars = current.item.word.split('')
  const blankMap = new Map<number, number>()
  current.blanks.forEach((b, idx) => blankMap.set(b.charIndex, idx))

  const progressPct = Math.round(((index + (status === 'correct' ? 1 : 0)) / questions.length) * 100)

  return (
    <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-2xl flex-col justify-between px-3 py-3 sm:px-5 sm:py-5">
      {/* Top HUD Bar */}
      <div className="glass-panel rounded-3xl px-3.5 py-2.5 sm:px-5 sm:py-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onExit}
            className="btn-toy flex items-center gap-1.5 rounded-2xl bg-slate-100 px-3 py-1.5 text-sm font-extrabold text-slate-600 shadow-[0_3px_0_#cbd5e1]"
          >
            <ArrowLeft className="h-4 w-4" />
            返回岛屿
          </button>

          <div className="flex items-center gap-2 sm:gap-3">
            {combo >= 2 && (
              <div className="animate-pop flex items-center gap-1 rounded-full bg-gradient-to-r from-orange-400 to-rose-500 px-3 py-1 text-xs font-black text-white shadow-sm">
                <Flame className="h-3.5 w-3.5 fill-yellow-200 text-yellow-200" />
                {combo} 连击!
              </div>
            )}
            <div className="flex items-center gap-1 rounded-full bg-sky-100 px-3 py-1 text-xs font-extrabold text-sky-700">
              <Timer className="h-3.5 w-3.5" />
              {formatDuration(elapsedSec)}
            </div>
            <div className="font-display rounded-full bg-amber-100 px-3 py-1 text-xs font-black text-amber-700">
              {index + 1} / {questions.length}
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-2.5 flex items-center gap-2.5">
          <div className="h-3 flex-1 overflow-hidden rounded-full bg-sky-100 p-0.5">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-400 via-orange-400 to-pink-500 transition-all duration-300"
              style={{ width: `${Math.max(4, progressPct)}%` }}
            />
          </div>
          <span className="text-[11px] font-bold text-slate-500">
            {scopeLabel} · 第{batchNumber}批 · 重复{overlapWithPrev}词
            {overlapWithPrev <= WORD_MAX_OVERLAP ? ' ✓' : ''}
          </span>
        </div>
      </div>

      {/* Spacer letting 3D Sparky shine above the quiz card */}
      <div className="pointer-events-none h-24 sm:h-36" />

      {/* Main Quiz Card */}
      <div
        key={current.item.id}
        className={`glass-panel animate-pop rounded-[2rem] p-4 sm:p-6 ${status === 'wrong' ? 'animate-wiggle' : ''}`}
      >
        {/* Header Badges & Audio */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="rounded-full px-3 py-1 text-xs font-black text-white shadow-sm"
              style={{ backgroundColor: unitMeta.color }}
            >
              {unitMeta.emoji} Unit {current.item.unit} · {unitMeta.islandZone}
            </span>
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${
                current.item.skill === 'four'
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-sky-100 text-sky-700'
              }`}
            >
              {current.item.skill === 'four' ? '⭐ 四会单词' : '🔹 三会单词'}
            </span>
            <span className="rounded-full bg-purple-100 px-2.5 py-1 text-xs font-bold text-purple-700">
              挖空 {current.blanks.length} 个字母
            </span>
          </div>

          <button
            type="button"
            onClick={() => soundEngine.speak(current.item.word, true)}
            className="btn-toy flex items-center gap-1.5 rounded-2xl bg-sky-500 px-3.5 py-1.5 text-xs font-black text-white shadow-[0_4px_0_#0284c7]"
          >
            <Volume2 className="h-4 w-4" />
            听读音
          </button>
        </div>

        {/* Meaning Prompt */}
        <div className="mt-4 flex flex-col items-center text-center">
          <div className="flex items-center gap-3">
            <span className="text-4xl sm:text-5xl" role="img" aria-label={current.item.meaning}>
              {current.item.emoji}
            </span>
            <div className="text-left">
              <div className="text-2xl font-black tracking-wide text-slate-800 sm:text-3xl">
                {current.item.meaning}
              </div>
              {current.item.note && (
                <div className="text-xs font-bold text-slate-500">{current.item.note}</div>
              )}
            </div>
          </div>
        </div>

        {/* Word Letter Tiles with Blanks */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
          {chars.map((ch, charIdx) => {
            if (ch === ' ') {
              return <div key={`sp-${charIdx}`} className="w-4 sm:w-5" />
            }
            const bIdx = blankMap.get(charIdx)
            if (bIdx === undefined) {
              return (
                <div
                  key={`ch-${charIdx}`}
                  className={`font-display flex h-12 min-w-9 items-center justify-center rounded-2xl border-2 px-2 text-2xl font-bold sm:h-14 sm:min-w-11 sm:text-3xl ${
                    status === 'correct'
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                      : 'border-slate-200 bg-white text-slate-800 shadow-[0_3px_0_#e2e8f0]'
                  }`}
                >
                  {ch}
                </div>
              )
            }

            const picked = filled[bIdx]
            const isActive = status === 'answering' && activeBlankIdx === bIdx
            const isWrongSlot = wrongBlankIndexes.includes(bIdx)

            return (
              <button
                key={`blank-${charIdx}`}
                type="button"
                onClick={() => handleClearBlank(bIdx)}
                title={picked ? '点击退回重选' : '请从下方选择字母'}
                className={`font-display relative flex h-12 min-w-11 items-center justify-center rounded-2xl border-3 px-2.5 text-2xl font-bold transition-all sm:h-14 sm:min-w-13 sm:text-3xl ${
                  status === 'correct'
                    ? 'border-emerald-500 bg-emerald-400 text-white shadow-[0_4px_0_#059669]'
                    : isWrongSlot
                      ? 'border-rose-500 bg-rose-100 text-rose-600'
                      : picked
                        ? 'cursor-pointer border-sky-500 bg-sky-500 text-white shadow-[0_4px_0_#0284c7]'
                        : isActive
                          ? 'animate-pulse-slot border-amber-400 bg-amber-50 text-amber-500'
                          : 'border-dashed border-amber-300 bg-amber-50/60 text-amber-400'
                }`}
              >
                {picked ? picked.letter : '?'}
                {isActive && !picked && (
                  <span className="absolute -bottom-5 text-[11px] font-black text-amber-600">
                    ▲
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {/* Feedback Banner */}
        <div className="mt-5 flex min-h-7 items-center justify-center">
          {status === 'correct' ? (
            <div className="animate-pop flex items-center gap-1.5 rounded-full bg-emerald-100 px-4 py-1 text-sm font-black text-emerald-700">
              <Sparkles className="h-4 w-4 text-emerald-500" />
              太棒了！{current.item.word}
              {!hadMistakeOnCurrent ? ' · 满分答对 +5分！' : ' · 复习巩固成功！'}
            </div>
          ) : status === 'wrong' ? (
            <div className="rounded-full bg-rose-100 px-4 py-1 text-sm font-black text-rose-600">
              差一点点哦，再选一次试试看！💪
            </div>
          ) : hintFlash ? (
            <div className="animate-pop rounded-full bg-amber-100 px-4 py-1 text-sm font-black text-amber-700">
              💡 {hintFlash}
            </div>
          ) : (
            <span className="text-xs font-bold text-slate-500">
              点击下方字母泡泡填入空缺位置（点已填字母可退回）
            </span>
          )}
        </div>

        {/* Selectable Letter Bubbles */}
        <div className="mt-4 grid grid-cols-4 gap-2.5 sm:grid-cols-6 sm:gap-3">
          {current.options.map((opt) => {
            const isUsed = usedOptionIds.has(opt.id)
            return (
              <button
                key={opt.id}
                type="button"
                disabled={isUsed || status !== 'answering'}
                onClick={() => handleSelectOption(opt)}
                className={`btn-toy font-display flex h-14 items-center justify-center rounded-2xl text-2xl font-bold sm:h-16 sm:text-3xl ${
                  isUsed
                    ? 'border-2 border-dashed border-slate-200 bg-slate-100/70 text-slate-300 shadow-none'
                    : 'bg-gradient-to-b from-amber-300 to-amber-400 text-amber-950 shadow-[0_5px_0_#d97706]'
                }`}
              >
                {opt.letter}
              </button>
            )
          })}
        </div>

        {/* Gentle Hint Action */}
        <div className="mt-4 flex items-center justify-between text-xs font-bold text-slate-500">
          <span>
            当前首次答对：<strong className="text-emerald-600">{firstTryCorrect}</strong> 题
          </span>
          <button
            type="button"
            disabled={status !== 'answering'}
            onClick={handleHint}
            className="btn-toy flex items-center gap-1 rounded-xl bg-amber-50 px-3 py-1.5 text-xs font-extrabold text-amber-700 ring-1 ring-amber-200"
          >
            <Lightbulb className="h-3.5 w-3.5" />
            给个小提示
          </button>
        </div>
      </div>
    </div>
  )
}
