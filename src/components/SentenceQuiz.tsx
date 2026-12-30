import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  CheckCircle2,
  Flame,
  Lightbulb,
  RotateCcw,
  Sparkles,
  Timer,
  Volume2,
} from 'lucide-react'
import type { MistakeEntry, SceneMood, SentenceQuestion, SentenceToken } from '../types'
import { UNITS } from '../data/curriculum'
import { soundEngine } from '../utils/audio'
import { formatDuration, SENTENCE_MAX_OVERLAP } from '../utils/gameEngine'

export interface SentenceQuizResult {
  durationSec: number
  totalCount: number
  firstTryCorrect: number
  score: number
  maxCombo: number
  mistakes: MistakeEntry[]
}

interface SentenceQuizProps {
  questions: SentenceQuestion[]
  batchNumber: number
  overlapWithPrev: number
  scopeLabel: string
  soundEnabled: boolean
  speechEnabled: boolean
  onSceneMood: (mood: SceneMood, combo?: number) => void
  onComplete: (result: SentenceQuizResult) => void
  onExit: () => void
}

export function SentenceQuiz({
  questions,
  batchNumber,
  overlapWithPrev,
  scopeLabel,
  soundEnabled,
  speechEnabled,
  onSceneMood,
  onComplete,
  onExit,
}: SentenceQuizProps) {
  const [index, setIndex] = useState(0)
  const [selected, setSelected] = useState<SentenceToken[]>([])
  const [status, setStatus] = useState<'answering' | 'wrong' | 'correct'>('answering')
  const [wrongIdx, setWrongIdx] = useState<number | null>(null)
  const [hadMistakeOnCurrent, setHadMistakeOnCurrent] = useState(false)

  const [firstTryCorrect, setFirstTryCorrect] = useState(0)
  const [combo, setCombo] = useState(0)
  const [maxCombo, setMaxCombo] = useState(0)
  const [mistakes, setMistakes] = useState<MistakeEntry[]>([])
  const [elapsedSec, setElapsedSec] = useState(0)

  const startTimeRef = useRef<number>(Date.now())
  const advanceTimerRef = useRef<number | null>(null)

  const current = questions[index]
  const unitMeta = useMemo(
    () => UNITS.find((u) => u.unit === current?.item.unit) ?? UNITS[0],
    [current]
  )

  useEffect(() => {
    startTimeRef.current = Date.now()
    const id = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startTimeRef.current) / 1000))
    }, 500)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    setSelected([])
    setStatus('answering')
    setWrongIdx(null)
    setHadMistakeOnCurrent(false)
  }, [index])

  useEffect(() => {
    return () => {
      if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current)
    }
  }, [])

  if (!current) return null

  const usedIds = new Set(selected.map((t) => t.id))

  const finishQuestion = (
    nextFirstTry: number,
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
        score,
        maxCombo: nextMaxCombo,
        mistakes: nextMistakes,
      })
    } else {
      setIndex((prev) => prev + 1)
    }
  }

  const validateSequence = (candidate: SentenceToken[]) => {
    let firstBad = -1
    for (let i = 0; i < current.correctTokens.length; i++) {
      if (candidate[i]?.text !== current.correctTokens[i]) {
        firstBad = i
        break
      }
    }

    if (firstBad === -1) {
      setStatus('correct')
      setWrongIdx(null)
      const isFirstTry = !hadMistakeOnCurrent
      const nextFirstTry = isFirstTry ? firstTryCorrect + 1 : firstTryCorrect
      const nextCombo = isFirstTry ? combo + 1 : 0
      const nextMaxCombo = Math.max(maxCombo, nextCombo)

      setFirstTryCorrect(nextFirstTry)
      setCombo(nextCombo)
      setMaxCombo(nextMaxCombo)

      soundEngine.playCorrect(soundEnabled, Math.max(1, nextCombo))
      soundEngine.speak(current.item.sentence, speechEnabled)
      onSceneMood(nextCombo >= 3 ? 'super-celebrate' : 'celebrate', nextCombo)

      advanceTimerRef.current = window.setTimeout(() => {
        finishQuestion(nextFirstTry, nextMaxCombo, mistakes)
      }, 1250)
    } else {
      setStatus('wrong')
      setWrongIdx(firstBad)
      setCombo(0)
      soundEngine.playWrong(soundEnabled)
      onSceneMood('encourage')

      if (!hadMistakeOnCurrent) {
        setHadMistakeOnCurrent(true)
        setMistakes((prev) => [
          ...prev,
          {
            id: current.item.id,
            prompt: current.item.translation,
            answer: current.item.sentence,
            unit: current.item.unit,
          },
        ])
      }

      window.setTimeout(() => {
        setStatus('answering')
      }, 500)
    }
  }

  const handlePickToken = (token: SentenceToken) => {
    if (status === 'correct' || usedIds.has(token.id)) return
    soundEngine.playPop(soundEnabled)
    setWrongIdx(null)
    const next = [...selected, token]
    setSelected(next)

    // Auto-validate immediately when all tokens are placed
    if (next.length === current.correctTokens.length) {
      validateSequence(next)
    }
  }

  const handleRemoveToken = (tokenId: string) => {
    if (status === 'correct') return
    soundEngine.playRemove(soundEnabled)
    setWrongIdx(null)
    setSelected((prev) => prev.filter((t) => t.id !== tokenId))
  }

  const handleReset = () => {
    if (status === 'correct') return
    soundEngine.playRemove(soundEnabled)
    setWrongIdx(null)
    setSelected([])
  }

  const handleHintNextWord = () => {
    if (status === 'correct') return
    // Find first index where selected differs from correctTokens
    let targetPos = 0
    while (
      targetPos < selected.length &&
      selected[targetPos].text === current.correctTokens[targetPos]
    ) {
      targetPos += 1
    }
    if (targetPos >= current.correctTokens.length) return

    // Keep valid prefix, then append the right next token from shuffledTokens
    const validPrefix = selected.slice(0, targetPos)
    const usedInPrefix = new Set(validPrefix.map((t) => t.id))
    const neededText = current.correctTokens[targetPos]
    const matchToken = current.shuffledTokens.find(
      (t) => t.text === neededText && !usedInPrefix.has(t.id)
    )
    if (!matchToken) return

    soundEngine.playPop(soundEnabled)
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
                prompt: current.item.translation,
                answer: current.item.sentence,
                unit: current.item.unit,
              },
            ]
      )
    }

    const next = [...validPrefix, matchToken]
    setSelected(next)
    setWrongIdx(null)
    if (next.length === current.correctTokens.length) {
      validateSequence(next)
    }
  }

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
            <div className="font-display rounded-full bg-purple-100 px-3 py-1 text-xs font-black text-purple-700">
              {index + 1} / {questions.length}
            </div>
          </div>
        </div>

        <div className="mt-2.5 flex items-center gap-2.5">
          <div className="h-3 flex-1 overflow-hidden rounded-full bg-purple-100 p-0.5">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-400 via-indigo-400 to-purple-500 transition-all duration-300"
              style={{ width: `${Math.max(5, progressPct)}%` }}
            />
          </div>
          <span className="text-[11px] font-bold text-slate-500">
            {scopeLabel} · 第{batchNumber}批 · 重复{overlapWithPrev}句
            {overlapWithPrev <= SENTENCE_MAX_OVERLAP ? ' ✓' : ''}
          </span>
        </div>
      </div>

      {/* Spacer for 3D Island & Sparky */}
      <div className="pointer-events-none h-20 sm:h-32" />

      {/* Main Card */}
      <div
        key={current.item.id}
        className={`glass-panel animate-pop rounded-[2rem] p-4 sm:p-6 ${status === 'wrong' ? 'animate-wiggle' : ''}`}
      >
        {/* Top Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="rounded-full px-3 py-1 text-xs font-black text-white shadow-sm"
              style={{ backgroundColor: unitMeta.color }}
            >
              {unitMeta.emoji} Unit {current.item.unit} · {unitMeta.islandZone}
            </span>
            <span className="rounded-full bg-indigo-100 px-2.5 py-1 text-xs font-extrabold text-indigo-700">
              🧩 句子排序 · 共 {current.correctTokens.length} 词
            </span>
          </div>

          <button
            type="button"
            onClick={() => soundEngine.speak(current.item.sentence, true)}
            className="btn-toy flex items-center gap-1.5 rounded-2xl bg-indigo-500 px-3.5 py-1.5 text-xs font-black text-white shadow-[0_4px_0_#4338ca]"
          >
            <Volume2 className="h-4 w-4" />
            听原句
          </button>
        </div>

        {/* Chinese Prompt */}
        <div className="mt-4 flex items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-indigo-50 via-sky-50 to-purple-50 px-4 py-3 text-center">
          <span className="text-3xl">{current.item.emoji}</span>
          <div className="text-lg font-black text-slate-800 sm:text-xl">
            {current.item.translation}
          </div>
        </div>

        {/* Assembly Track */}
        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-xs font-bold text-slate-500">
            <span>👇 点选下方词块按正确顺序排好（点击已排词块可退回）：</span>
            <span>
              {selected.length} / {current.correctTokens.length}
            </span>
          </div>

          <div
            className={`flex min-h-20 flex-wrap items-center gap-2 rounded-3xl border-3 p-3 transition-colors ${
              status === 'correct'
                ? 'border-emerald-400 bg-emerald-50/90'
                : wrongIdx !== null
                  ? 'border-rose-300 bg-rose-50/70'
                  : 'border-dashed border-sky-300 bg-sky-50/70'
            }`}
          >
            {selected.length === 0 ? (
              <div className="w-full py-2 text-center text-sm font-bold text-sky-400">
                点击下面的单词积木，把它们拼成完整句子吧！
              </div>
            ) : (
              selected.map((tok, idx) => {
                const isBad = wrongIdx === idx
                return (
                  <button
                    key={tok.id}
                    type="button"
                    disabled={status === 'correct'}
                    onClick={() => handleRemoveToken(tok.id)}
                    className={`btn-toy font-display rounded-2xl px-3.5 py-2 text-lg font-bold sm:px-4 sm:py-2.5 sm:text-xl ${
                      status === 'correct'
                        ? 'bg-emerald-500 text-white shadow-[0_4px_0_#059669]'
                        : isBad
                          ? 'bg-rose-500 text-white shadow-[0_4px_0_#be123c]'
                          : 'bg-sky-500 text-white shadow-[0_4px_0_#0284c7]'
                    }`}
                  >
                    {tok.text}
                  </button>
                )
              })
            )}
          </div>
        </div>

        {/* Status Message */}
        <div className="mt-3 flex min-h-7 items-center justify-center">
          {status === 'correct' ? (
            <div className="animate-pop flex items-center gap-1.5 rounded-full bg-emerald-100 px-4 py-1 text-sm font-black text-emerald-700">
              <Sparkles className="h-4 w-4 text-emerald-500" />
              完美拼装！{!hadMistakeOnCurrent ? '首次全对 +10分！' : '订正成功！'}
            </div>
          ) : wrongIdx !== null ? (
            <div className="rounded-full bg-rose-100 px-4 py-1 text-sm font-black text-rose-600">
              第 {wrongIdx + 1} 个词顺序不太对哦，点红色词块退回调整一下！
            </div>
          ) : null}
        </div>

        {/* Shuffled Word Pool */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5">
          {current.shuffledTokens.map((tok) => {
            const isUsed = usedIds.has(tok.id)
            return (
              <button
                key={tok.id}
                type="button"
                disabled={isUsed || status === 'correct'}
                onClick={() => handlePickToken(tok)}
                className={`btn-toy font-display rounded-2xl px-4 py-2.5 text-lg font-bold sm:px-5 sm:py-3 sm:text-xl ${
                  isUsed
                    ? 'border-2 border-dashed border-slate-200 bg-slate-100/70 text-transparent shadow-none'
                    : 'bg-gradient-to-b from-white to-amber-50 text-slate-800 ring-2 ring-amber-300 shadow-[0_5px_0_#f59e0b]'
                }`}
              >
                {tok.text}
              </button>
            )
          })}
        </div>

        {/* Bottom Utility Actions */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={status === 'correct' || selected.length === 0}
              onClick={handleReset}
              className="btn-toy flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-extrabold text-slate-600 shadow-[0_3px_0_#cbd5e1]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              清空重排
            </button>
            <button
              type="button"
              disabled={status === 'correct'}
              onClick={handleHintNextWord}
              className="btn-toy flex items-center gap-1 rounded-xl bg-amber-50 px-3 py-1.5 text-xs font-extrabold text-amber-700 ring-1 ring-amber-200"
            >
              <Lightbulb className="h-3.5 w-3.5" />
              帮我放下一个词
            </button>
          </div>

          {selected.length === current.correctTokens.length && status !== 'correct' && (
            <button
              type="button"
              onClick={() => validateSequence(selected)}
              className="btn-toy flex items-center gap-1.5 rounded-2xl bg-emerald-500 px-4 py-2 text-sm font-black text-white shadow-[0_4px_0_#059669]"
            >
              <CheckCircle2 className="h-4 w-4" />
              再次检查
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
