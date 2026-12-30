import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Award,
  BookOpen,
  Box,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudOff,
  History,
  Play,
  RefreshCw,
  Sparkles,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react'
import type {
  AchievementDef,
  PlayerProgress,
  PracticeMode,
  PracticeRecord,
  RotationState,
  SceneMood,
  SceneSignal,
  ScopeKey,
  SentenceQuestion,
  WordQuestion,
} from './types'
import {
  getScopeLabel,
  getSentencesForScope,
  getWordsForScope,
  UNITS,
} from './data/curriculum'
import { ACHIEVEMENTS, evaluateNewAchievements, getLevelInfo } from './data/achievements'
import { AdventureIsland } from './scene/AdventureIsland'
import { WordQuiz, type WordQuizResult } from './components/WordQuiz'
import { SentenceQuiz, type SentenceQuizResult } from './components/SentenceQuiz'
import { VictoryModal } from './components/VictoryModal'
import { ProgressDrawer } from './components/ProgressDrawer'
import { CloudSyncModal } from './components/CloudSyncModal'
import { soundEngine } from './utils/audio'
import {
  buildSentenceQuestion,
  buildWordQuestion,
  drawRotatedBatch,
  formatDuration,
  formatTimestamp,
  SENTENCE_BATCH_SIZE,
  SENTENCE_MAX_OVERLAP,
  WORD_BATCH_SIZE,
  WORD_MAX_OVERLAP,
} from './utils/gameEngine'
import {
  consumeSyncCodeFromUrl,
  loadLastSyncedAt,
  loadSavedCloudCode,
  pullProgressFromCloud,
  pushProgressToCloud,
  saveCloudCode,
  saveLastSyncedAt,
  type SyncStatus,
} from './utils/cloudSync'
import { mergePlayerProgress } from './utils/mergeProgress'
import { createDefaultProgress, loadProgress, saveProgress } from './utils/storage'

const SPARKY_LINES = [
  { en: "Hi! Let's play!", cn: '嗨！一起闯关学英语吧！' },
  { en: 'You are amazing!', cn: '你太了不起啦！' },
  { en: 'Great job, explorer!', cn: '小小探险家真棒！' },
  { en: 'I like learning English!', cn: '我也超喜欢学英语！' },
  { en: 'What a nice day on the island!', cn: '冒险岛今天阳光真好！' },
]

interface ActiveSession {
  mode: PracticeMode
  scope: ScopeKey
  scopeLabel: string
  batchNumber: number
  overlapWithPrev: number
  nextRotationState: RotationState
  wordQuestions?: WordQuestion[]
  sentenceQuestions?: SentenceQuestion[]
}

interface VictorySummary {
  record: PracticeRecord
  xpGained: number
  newAchievements: AchievementDef[]
}

export default function App() {
  const [progress, setProgress] = useState<PlayerProgress>(() => loadProgress())
  const progressRef = useRef<PlayerProgress>(progress)
  progressRef.current = progress

  // Cloud Sync state (auto-binds `?sync=<code>` from shared link if present)
  const [initialUrlCode] = useState<string | null>(() => consumeSyncCodeFromUrl())
  const [cloudCode, setCloudCode] = useState<string | null>(
    () => initialUrlCode ?? loadSavedCloudCode()
  )
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle')
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() => loadLastSyncedAt())
  const [syncError, setSyncError] = useState<string | null>(null)
  const [cloudModalOpen, setCloudModalOpen] = useState(false)
  const [cloudToast, setCloudToast] = useState<string | null>(
    initialUrlCode ? `☁️ 已通过分享链接连接云端档案：${initialUrlCode}` : null
  )

  const [scope, setScope] = useState<ScopeKey>('u0-u4')
  const [showSingleUnits, setShowSingleUnits] = useState(false)
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(null)
  const [victory, setVictory] = useState<VictorySummary | null>(null)
  const [drawerState, setDrawerState] = useState<{
    open: boolean
    tab: 'history' | 'achievements' | 'book'
  }>({ open: false, tab: 'history' })

  const [sceneSignal, setSceneSignal] = useState<SceneSignal | null>(null)
  const [sparkyBubble, setSparkyBubble] = useState<{ en: string; cn: string } | null>(null)

  useEffect(() => {
    saveProgress(progress)
  }, [progress])

  useEffect(() => {
    if (!cloudToast) return
    const t = window.setTimeout(() => setCloudToast(null), 3800)
    return () => window.clearTimeout(t)
  }, [cloudToast])

  // Pull & losslessly merge cloud progress into local (and push back if local had unseen offline sessions)
  const syncBidirectional = useCallback(
    async (code: string, localSnapshot: PlayerProgress): Promise<boolean> => {
      setSyncStatus('syncing')
      setSyncError(null)
      const pullRes = await pullProgressFromCloud(code)
      if (!pullRes.ok) {
        setSyncStatus('offline')
        setSyncError(pullRes.error ?? '云端暂时无法连接')
        return false
      }

      if (!pullRes.exists || !pullRes.progress) {
        // Brand new cloud profile — push current local snapshot up
        const pushRes = await pushProgressToCloud(code, localSnapshot, false)
        if (!pushRes.ok) {
          setSyncStatus('error')
          setSyncError(pushRes.error ?? '上传云端失败')
          return false
        }
        const syncedTime = pushRes.updatedAt ?? new Date().toISOString()
        saveLastSyncedAt(syncedTime)
        setLastSyncedAt(syncedTime)
        setSyncStatus('synced')
        return true
      }

      // Cloud exists: merge cloud + local losslessly (keeping local device audio/3D settings)
      const merged = mergePlayerProgress(localSnapshot, pullRes.progress, {
        keepExistingSettings: true,
        preferIncomingName: true,
      })
      setProgress(merged)

      // Check if local contributed any record/achievement not yet in cloud
      const cloudRecordIds = new Set(pullRes.progress.records.map((r) => r.id))
      const localHasNewRecords = merged.records.some((r) => !cloudRecordIds.has(r.id))
      const localHasNewAch = Object.keys(merged.unlockedAchievements).some(
        (k) => !pullRes.progress!.unlockedAchievements[k]
      )
      const localChangedName =
        localSnapshot.playerName !== '小小探险家' &&
        localSnapshot.playerName !== pullRes.progress.playerName

      if (localHasNewRecords || localHasNewAch || localChangedName) {
        const pushRes = await pushProgressToCloud(code, merged, false)
        if (pushRes.ok && pushRes.progress) {
          const finalMerged = mergePlayerProgress(merged, pushRes.progress, {
            keepExistingSettings: true,
            preferIncomingName: true,
          })
          setProgress(finalMerged)
          const syncedTime = pushRes.updatedAt ?? new Date().toISOString()
          saveLastSyncedAt(syncedTime)
          setLastSyncedAt(syncedTime)
          setSyncStatus('synced')
          return true
        }
      }

      const syncedTime = pullRes.updatedAt ?? new Date().toISOString()
      saveLastSyncedAt(syncedTime)
      setLastSyncedAt(syncedTime)
      setSyncStatus('synced')
      return true
    },
    []
  )

  const pushLatestToCloud = useCallback(
    async (code: string, snapshot: PlayerProgress, replace = false) => {
      setSyncStatus('syncing')
      setSyncError(null)
      const res = await pushProgressToCloud(code, snapshot, replace)
      if (!res.ok) {
        setSyncStatus('offline')
        setSyncError(res.error ?? '网络离线，成绩已保存在本机')
        return
      }
      if (res.progress && !replace) {
        const merged = mergePlayerProgress(snapshot, res.progress, {
          keepExistingSettings: true,
          preferIncomingName: true,
        })
        setProgress(merged)
      }
      const syncedTime = res.updatedAt ?? new Date().toISOString()
      saveLastSyncedAt(syncedTime)
      setLastSyncedAt(syncedTime)
      setSyncStatus('synced')
    },
    []
  )

  // Initial auto-sync on boot when cloudCode exists
  useEffect(() => {
    if (!cloudCode) return
    void syncBidirectional(cloudCode, progressRef.current)
  }, [cloudCode, syncBidirectional])

  // Auto-refresh when returning to the tab (e.g. parent checking phone after kid finishes on iPad)
  useEffect(() => {
    if (!cloudCode) return
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && !activeSession) {
        void syncBidirectional(cloudCode, progressRef.current)
      }
    }
    const handleOnline = () => {
      void syncBidirectional(cloudCode, progressRef.current)
    }
    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener('online', handleOnline)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('online', handleOnline)
    }
  }, [cloudCode, activeSession, syncBidirectional])

  const handleConnectCloudCode = useCallback(
    async (code: string): Promise<boolean> => {
      const ok = await syncBidirectional(code, progressRef.current)
      if (ok) {
        saveCloudCode(code)
        setCloudCode(code)
        setCloudToast(`☁️ 云端同步已开启！档案码：${code}`)
      }
      return ok
    },
    [syncBidirectional]
  )

  const handleManualSync = useCallback(async () => {
    if (!cloudCode) return
    const ok = await syncBidirectional(cloudCode, progressRef.current)
    if (ok) {
      setCloudToast('✅ 云端成绩与成就已同步到最新！')
    }
  }, [cloudCode, syncBidirectional])

  const handleDisconnectCloud = useCallback(() => {
    saveCloudCode(null)
    setCloudCode(null)
    setSyncStatus('idle')
    setLastSyncedAt(null)
    setSyncError(null)
    setCloudToast('已断开本机云同步，本机成绩已保留')
  }, [])

  const emitSceneMood = useCallback((type: SceneMood, combo?: number) => {
    setSceneSignal({ type, combo, nonce: Date.now() + Math.random() })
  }, [])

  const levelInfo = useMemo(() => getLevelInfo(progress.xp), [progress.xp])
  const unlockedCount = Object.keys(progress.unlockedAchievements).length

  const scopeWords = useMemo(() => getWordsForScope(scope), [scope])
  const scopeSentences = useMemo(() => getSentencesForScope(scope), [scope])
  const scopeLabel = useMemo(() => getScopeLabel(scope), [scope])

  const wordRotKey = `word:${scope}`
  const sentRotKey = `sentence:${scope}`
  const wordRotState = progress.rotations[wordRotKey]
  const sentRotState = progress.rotations[sentRotKey]

  const viewMode: 'home' | 'playing' | 'victory' = victory
    ? 'victory'
    : activeSession
      ? 'playing'
      : 'home'

  const handleRobotTap = useCallback(() => {
    const pick = SPARKY_LINES[Math.floor(Math.random() * SPARKY_LINES.length)]
    soundEngine.playRobotChirp(progress.settings.soundEnabled)
    soundEngine.speak(pick.en, progress.settings.speechEnabled)
    setSparkyBubble(pick)
    window.setTimeout(() => {
      setSparkyBubble((prev) => (prev === pick ? null : prev))
    }, 3200)
  }, [progress.settings.soundEnabled, progress.settings.speechEnabled])

  const startPractice = useCallback(
    (mode: PracticeMode, targetScope: ScopeKey = scope) => {
      soundEngine.playPop(progress.settings.soundEnabled)
      setVictory(null)
      const label = getScopeLabel(targetScope)

      if (mode === 'word') {
        const pool = getWordsForScope(targetScope)
        const poolMap = new Map(pool.map((w) => [w.id, w]))
        const rotKey = `word:${targetScope}`
        const draw = drawRotatedBatch(
          pool.map((w) => w.id),
          progress.rotations[rotKey],
          WORD_BATCH_SIZE,
          WORD_MAX_OVERLAP
        )
        const wordQuestions = draw.selectedIds
          .map((id) => poolMap.get(id))
          .filter((w): w is NonNullable<typeof w> => Boolean(w))
          .map((item) => buildWordQuestion(item))

        setActiveSession({
          mode: 'word',
          scope: targetScope,
          scopeLabel: label,
          batchNumber: draw.nextState.batchCount,
          overlapWithPrev: draw.overlapWithPrev,
          nextRotationState: draw.nextState,
          wordQuestions,
        })
      } else {
        const pool = getSentencesForScope(targetScope)
        const poolMap = new Map(pool.map((s) => [s.id, s]))
        const rotKey = `sentence:${targetScope}`
        const draw = drawRotatedBatch(
          pool.map((s) => s.id),
          progress.rotations[rotKey],
          SENTENCE_BATCH_SIZE,
          SENTENCE_MAX_OVERLAP
        )
        const sentenceQuestions = draw.selectedIds
          .map((id) => poolMap.get(id))
          .filter((s): s is NonNullable<typeof s> => Boolean(s))
          .map((item) => buildSentenceQuestion(item))

        setActiveSession({
          mode: 'sentence',
          scope: targetScope,
          scopeLabel: label,
          batchNumber: draw.nextState.batchCount,
          overlapWithPrev: draw.overlapWithPrev,
          nextRotationState: draw.nextState,
          sentenceQuestions,
        })
      }
    },
    [progress.rotations, progress.settings.soundEnabled, scope]
  )

  const commitSessionResult = useCallback(
    (
      session: ActiveSession,
      payload: {
        durationSec: number
        totalCount: number
        firstTryCorrect: number
        fourSkillFirstTryCorrect?: number
        score: number
        maxCombo: number
        mistakes: PracticeRecord['mistakes']
      }
    ) => {
      const stars: 1 | 2 | 3 = payload.score >= 90 ? 3 : payload.score >= 70 ? 2 : 1
      const nowIso = new Date().toISOString()

      const record: PracticeRecord = {
        id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        mode: session.mode,
        scope: session.scope,
        scopeLabel: session.scopeLabel,
        completedAt: nowIso,
        durationSec: payload.durationSec,
        totalCount: payload.totalCount,
        firstTryCorrect: payload.firstTryCorrect,
        score: payload.score,
        stars,
        maxCombo: payload.maxCombo,
        overlapWithPrev: session.overlapWithPrev,
        batchNumber: session.batchNumber,
        mistakes: payload.mistakes,
      }

      const baseXp = Math.max(20, Math.round(payload.score * 0.6) + stars * 15)
      const rotKey = `${session.mode}:${session.scope}`

      const draftProgress: PlayerProgress = {
        ...progress,
        xp: progress.xp + baseXp,
        totalStars: progress.totalStars + stars,
        fourSkillCorrectTotal:
          progress.fourSkillCorrectTotal + (payload.fourSkillFirstTryCorrect ?? 0),
        records: [record, ...progress.records].slice(0, 300),
        rotations: {
          ...progress.rotations,
          [rotKey]: session.nextRotationState,
        },
      }

      const newAchievements = evaluateNewAchievements(draftProgress, record)
      const achXp = newAchievements.reduce((sum, a) => sum + a.xpReward, 0)
      const updatedUnlocked = { ...draftProgress.unlockedAchievements }
      newAchievements.forEach((a) => {
        updatedUnlocked[a.id] = nowIso
      })

      const finalProgress: PlayerProgress = {
        ...draftProgress,
        xp: draftProgress.xp + achXp,
        unlockedAchievements: updatedUnlocked,
      }

      setProgress(finalProgress)
      setActiveSession(null)
      setVictory({
        record,
        xpGained: baseXp + achXp,
        newAchievements,
      })

      // Automatically push to cloud if synced
      if (cloudCode) {
        void pushLatestToCloud(cloudCode, finalProgress, false)
      }

      emitSceneMood('victory')
      if (newAchievements.length > 0) {
        soundEngine.playAchievement(progress.settings.soundEnabled)
      } else {
        soundEngine.playVictory(progress.settings.soundEnabled)
      }
    },
    [cloudCode, emitSceneMood, progress, pushLatestToCloud]
  )

  const handleWordComplete = useCallback(
    (result: WordQuizResult) => {
      if (!activeSession) return
      commitSessionResult(activeSession, result)
    },
    [activeSession, commitSessionResult]
  )

  const handleSentenceComplete = useCallback(
    (result: SentenceQuizResult) => {
      if (!activeSession) return
      commitSessionResult(activeSession, result)
    },
    [activeSession, commitSessionResult]
  )

  const toggleSetting = (key: keyof PlayerProgress['settings']) => {
    setProgress((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        [key]: !prev.settings[key],
      },
    }))
  }

  const latestRecord = progress.records[0]

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden">
      {/* 3D Interactive Floating Adventure Island Canvas */}
      <AdventureIsland
        enabled={progress.settings.enable3D}
        viewMode={viewMode}
        scope={scope}
        level={levelInfo.level}
        unlockedCount={unlockedCount}
        signal={sceneSignal}
        onRobotTap={handleRobotTap}
      />

      {/* Cloud Toast Banner */}
      {cloudToast && (
        <div className="pointer-events-none fixed top-4 left-1/2 z-50 -translate-x-1/2">
          <div className="animate-pop rounded-full bg-slate-900/85 px-4 py-2 text-xs font-black text-white shadow-lg backdrop-blur-md">
            {cloudToast}
          </div>
        </div>
      )}

      {/* ==================== HOME VIEW ==================== */}
      {viewMode === 'home' && (
        <div className="pointer-events-none relative z-10 mx-auto flex min-h-screen w-full max-w-5xl flex-col justify-between px-3 py-3 sm:px-6 sm:py-5">
          {/* Top Navigation HUD */}
          <header className="pointer-events-auto flex flex-wrap items-center justify-between gap-2.5">
            {/* Explorer Profile Pill */}
            <button
              type="button"
              onClick={() => setDrawerState({ open: true, tab: 'achievements' })}
              className="glass-pill btn-toy flex items-center gap-3 rounded-3xl px-3.5 py-2 text-left"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 to-orange-400 text-2xl shadow-sm">
                {levelInfo.emoji}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-display text-sm font-bold text-slate-800 sm:text-base">
                    {progress.playerName}
                  </span>
                  <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-black text-sky-700">
                    Lv.{levelInfo.level} {levelInfo.title}
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-200 sm:w-32">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-400 to-pink-500 transition-all"
                      style={{ width: `${Math.max(8, levelInfo.progressPct)}%` }}
                    />
                  </div>
                  <span className="flex items-center gap-0.5 text-xs font-black text-amber-600">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                    {progress.totalStars}
                  </span>
                  <span className="flex items-center gap-0.5 text-xs font-black text-purple-600">
                    <Award className="h-3.5 w-3.5" />
                    {unlockedCount}/{ACHIEVEMENTS.length}
                  </span>
                </div>
              </div>
            </button>

            {/* Right Quick Action Pills */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Cloud Sync Pill */}
              <button
                type="button"
                onClick={() => setCloudModalOpen(true)}
                className={`glass-pill btn-toy flex items-center gap-1.5 rounded-2xl px-3 py-2 text-xs font-black sm:text-sm ${
                  cloudCode
                    ? syncStatus === 'offline' || syncStatus === 'error'
                      ? 'text-amber-700'
                      : 'text-emerald-700'
                    : 'text-indigo-600'
                }`}
                title="云端跨设备自动同步设置"
              >
                {syncStatus === 'syncing' ? (
                  <RefreshCw className="h-4 w-4 animate-spin text-sky-500" />
                ) : cloudCode && (syncStatus === 'offline' || syncStatus === 'error') ? (
                  <CloudOff className="h-4 w-4 text-amber-500" />
                ) : (
                  <Cloud className={`h-4 w-4 ${cloudCode ? 'text-emerald-500' : 'text-indigo-500'}`} />
                )}
                {cloudCode ? (
                  <span className="flex items-center gap-1.5">
                    <span className="max-w-24 truncate">{cloudCode}</span>
                    {syncStatus === 'synced' && (
                      <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    )}
                  </span>
                ) : (
                  <span>云同步</span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setDrawerState({ open: true, tab: 'history' })}
                className="glass-pill btn-toy flex items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-black text-slate-700 sm:text-sm"
              >
                <History className="h-4 w-4 text-sky-500" />
                成绩记录
                {progress.records.length > 0 && (
                  <span className="rounded-full bg-sky-500 px-1.5 py-0.2 text-[10px] text-white">
                    {progress.records.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setDrawerState({ open: true, tab: 'book' })}
                className="glass-pill btn-toy flex items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-black text-slate-700 sm:text-sm"
              >
                <BookOpen className="h-4 w-4 text-emerald-500" />
                词句图鉴
              </button>

              <button
                type="button"
                onClick={() => {
                  toggleSetting('soundEnabled')
                  toggleSetting('speechEnabled')
                }}
                title={progress.settings.soundEnabled ? '关闭音效与朗读' : '开启音效与朗读'}
                className="glass-pill btn-toy rounded-2xl p-2 text-slate-700"
              >
                {progress.settings.soundEnabled ? (
                  <Volume2 className="h-4 w-4 text-amber-500" />
                ) : (
                  <VolumeX className="h-4 w-4 text-slate-400" />
                )}
              </button>

              <button
                type="button"
                onClick={() => toggleSetting('enable3D')}
                title={progress.settings.enable3D ? '切换省电 2D 背景' : '开启 3D 冒险岛'}
                className={`glass-pill btn-toy flex items-center gap-1 rounded-2xl px-2.5 py-2 text-xs font-black ${
                  progress.settings.enable3D ? 'text-sky-600' : 'text-slate-400'
                }`}
              >
                <Box className="h-4 w-4" />
                {progress.settings.enable3D ? '3D开' : '省电'}
              </button>
            </div>
          </header>

          {/* Open Middle 3D Stage Showcase */}
          <div className="relative flex flex-1 flex-col items-center justify-between py-4">
            {/* Title Crest */}
            <div className="animate-float text-center">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3.5 py-1 text-xs font-black text-sky-700 shadow-sm backdrop-blur-sm">
                <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                Super Island · 3D 趣味英语闯关
              </div>
              <h1 className="font-display mt-1.5 text-3xl font-bold tracking-wide text-white drop-shadow-[0_4px_0_rgba(25,92,168,0.45)] sm:text-5xl">
                英语冒险岛
              </h1>
            </div>

            {/* Sparky Speech Bubble */}
            {sparkyBubble ? (
              <div className="animate-pop rounded-3xl bg-white/95 px-5 py-2.5 text-center shadow-lg ring-2 ring-amber-300">
                <div className="font-display text-base font-bold text-sky-700">
                  🤖 “{sparkyBubble.en}”
                </div>
                <div className="text-xs font-bold text-slate-500">{sparkyBubble.cn}</div>
              </div>
            ) : (
              <div className="h-24 sm:h-40" />
            )}

            {/* 3D Interaction Hint */}
            {progress.settings.enable3D && (
              <div className="rounded-full bg-slate-900/25 px-3.5 py-1 text-[11px] font-bold text-white backdrop-blur-xs">
                👆 拖动画面可 360° 旋转 3D 岛屿 · 点击小机器人 Sparky 打招呼！
              </div>
            )}
          </div>

          {/* Bottom Command Deck */}
          <section className="pointer-events-auto glass-panel rounded-[2rem] p-4 sm:p-5">
            {/* Scope Selector Row */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                {(
                  [
                    { key: 'u0-u4' as const, label: '🏝️ U0–U4 主线岛（默认）', badge: '112词·50句' },
                    { key: 'u5-u9' as const, label: '✨ U5–U9 进阶岛', badge: '147词·37句' },
                    { key: 'all' as const, label: '🌍 U0–U9 全册', badge: '254词·87句' },
                  ] as const
                ).map((item) => {
                  const active = scope === item.key
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        soundEngine.playPop(progress.settings.soundEnabled)
                        setScope(item.key)
                      }}
                      className={`btn-toy flex items-center gap-1.5 rounded-2xl px-3 py-1.5 text-xs font-black sm:text-sm ${
                        active
                          ? 'bg-gradient-to-b from-sky-400 to-sky-500 text-white shadow-[0_4px_0_#0284c7]'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
                      }`}
                    >
                      <span>{item.label}</span>
                      <span
                        className={`hidden rounded-full px-1.5 py-0.5 text-[10px] sm:inline ${
                          active ? 'bg-white/25 text-white' : 'bg-white text-slate-500'
                        }`}
                      >
                        {item.badge}
                      </span>
                    </button>
                  )
                })}
              </div>

              <button
                type="button"
                onClick={() => setShowSingleUnits((v) => !v)}
                className="flex items-center gap-1 rounded-xl bg-white/80 px-2.5 py-1.5 text-xs font-extrabold text-slate-600 ring-1 ring-slate-200 hover:bg-white"
              >
                按单单元专练
                {showSingleUnits ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            {/* Expandable Single-Unit Chips */}
            {showSingleUnits && (
              <div className="mt-2.5 flex flex-wrap gap-1.5 rounded-2xl bg-slate-50/90 p-2.5">
                {UNITS.map((u) => {
                  const key: ScopeKey = `u${u.unit}`
                  const active = scope === key
                  return (
                    <button
                      key={u.unit}
                      type="button"
                      onClick={() => {
                        soundEngine.playPop(progress.settings.soundEnabled)
                        setScope(key)
                      }}
                      className={`btn-toy rounded-xl px-2.5 py-1 text-xs font-black ${
                        active ? 'text-white shadow-sm' : 'bg-white text-slate-600 ring-1 ring-slate-200'
                      }`}
                      style={active ? { backgroundColor: u.color } : undefined}
                    >
                      {u.emoji} U{u.unit} {u.islandZone}
                    </button>
                  )
                })}
              </div>
            )}

            {/* Two Primary Game Mode Cards */}
            <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {/* Word Fill-in Challenge */}
              <button
                type="button"
                onClick={() => startPractice('word')}
                className="btn-toy group relative flex items-center justify-between overflow-hidden rounded-3xl bg-gradient-to-br from-amber-400 via-orange-400 to-rose-400 p-4 text-left text-white shadow-[0_6px_0_#d97706] sm:p-5"
              >
                <div className="relative z-10">
                  <div className="inline-flex items-center gap-1 rounded-full bg-white/25 px-2.5 py-0.5 text-[11px] font-black">
                    🔤 每次 {Math.min(WORD_BATCH_SIZE, scopeWords.length)} 词 · 重复 ≤{' '}
                    {WORD_MAX_OVERLAP}
                  </div>
                  <h2 className="font-display mt-1.5 text-2xl font-bold drop-shadow-xs">
                    单词填空大闯关
                  </h2>
                  <p className="mt-0.5 text-xs font-bold text-amber-50">
                    四会 & 三会单词挖空 1–2 字母，点选泡泡补全拼写
                  </p>
                  <div className="mt-2.5 flex items-center gap-2 text-[11px] font-black text-white/95">
                    <span className="rounded-lg bg-black/15 px-2 py-0.5">
                      范围：{scopeLabel}
                    </span>
                    <span className="rounded-lg bg-black/15 px-2 py-0.5">
                      已练 {wordRotState?.seenAllIds.length ?? 0}/{scopeWords.length} 词
                    </span>
                  </div>
                </div>
                <div className="relative z-10 flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-white/25 backdrop-blur-xs transition-transform group-hover:scale-110">
                  <Play className="h-7 w-7 fill-white text-white" />
                </div>
              </button>

              {/* Sentence Ordering Challenge */}
              <button
                type="button"
                onClick={() => startPractice('sentence')}
                className="btn-toy group relative flex items-center justify-between overflow-hidden rounded-3xl bg-gradient-to-br from-sky-400 via-indigo-500 to-purple-500 p-4 text-left text-white shadow-[0_6px_0_#4338ca] sm:p-5"
              >
                <div className="relative z-10">
                  <div className="inline-flex items-center gap-1 rounded-full bg-white/25 px-2.5 py-0.5 text-[11px] font-black">
                    🧩 每次 {Math.min(SENTENCE_BATCH_SIZE, scopeSentences.length)} 句 · 重复 ≤{' '}
                    {SENTENCE_MAX_OVERLAP}
                  </div>
                  <h2 className="font-display mt-1.5 text-2xl font-bold drop-shadow-xs">
                    重要句子排序
                  </h2>
                  <p className="mt-0.5 text-xs font-bold text-sky-50">
                    打乱重点句单词积木，按正确语序点选拼装朗读
                  </p>
                  <div className="mt-2.5 flex items-center gap-2 text-[11px] font-black text-white/95">
                    <span className="rounded-lg bg-black/15 px-2 py-0.5">
                      范围：{scopeLabel}
                    </span>
                    <span className="rounded-lg bg-black/15 px-2 py-0.5">
                      已练 {sentRotState?.seenAllIds.length ?? 0}/{scopeSentences.length} 句
                    </span>
                  </div>
                </div>
                <div className="relative z-10 flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-white/25 backdrop-blur-xs transition-transform group-hover:scale-110">
                  <Play className="h-7 w-7 fill-white text-white" />
                </div>
              </button>
            </div>

            {/* Latest Record Footer Strip */}
            {latestRecord && (
              <button
                type="button"
                onClick={() => setDrawerState({ open: true, tab: 'history' })}
                className="mt-3 flex w-full flex-wrap items-center justify-between gap-2 rounded-2xl bg-sky-50/90 px-3.5 py-2 text-xs font-bold text-slate-600 transition-colors hover:bg-sky-100/80"
              >
                <span>
                  📌 上次战绩：
                  <strong className="text-slate-800">
                    {latestRecord.mode === 'word' ? '单词填空' : '句子排序'}（{latestRecord.scopeLabel}）
                  </strong>
                </span>
                <span className="flex items-center gap-3">
                  <span>🕒 {formatTimestamp(latestRecord.completedAt)}</span>
                  <span>⏱ {formatDuration(latestRecord.durationSec)}</span>
                  <span className="font-display text-sm font-bold text-amber-600">
                    {latestRecord.score} 分 {'⭐'.repeat(latestRecord.stars)}
                  </span>
                </span>
              </button>
            )}
          </section>
        </div>
      )}

      {/* ==================== WORD QUIZ VIEW ==================== */}
      {activeSession && activeSession.mode === 'word' && activeSession.wordQuestions && (
        <WordQuiz
          questions={activeSession.wordQuestions}
          batchNumber={activeSession.batchNumber}
          overlapWithPrev={activeSession.overlapWithPrev}
          scopeLabel={activeSession.scopeLabel}
          soundEnabled={progress.settings.soundEnabled}
          speechEnabled={progress.settings.speechEnabled}
          autoSpeak={progress.settings.autoSpeak}
          onSceneMood={emitSceneMood}
          onComplete={handleWordComplete}
          onExit={() => setActiveSession(null)}
        />
      )}

      {/* ==================== SENTENCE QUIZ VIEW ==================== */}
      {activeSession && activeSession.mode === 'sentence' && activeSession.sentenceQuestions && (
        <SentenceQuiz
          questions={activeSession.sentenceQuestions}
          batchNumber={activeSession.batchNumber}
          overlapWithPrev={activeSession.overlapWithPrev}
          scopeLabel={activeSession.scopeLabel}
          soundEnabled={progress.settings.soundEnabled}
          speechEnabled={progress.settings.speechEnabled}
          onSceneMood={emitSceneMood}
          onComplete={handleSentenceComplete}
          onExit={() => setActiveSession(null)}
        />
      )}

      {/* ==================== VICTORY VIEW ==================== */}
      {victory && (
        <VictoryModal
          record={victory.record}
          xpGained={victory.xpGained}
          newAchievements={victory.newAchievements}
          cloudCode={cloudCode}
          cloudSyncing={syncStatus === 'syncing'}
          onOpenCloudSync={() => setCloudModalOpen(true)}
          onPlayNextBatch={() => startPractice(victory.record.mode, victory.record.scope)}
          onBackHome={() => setVictory(null)}
        />
      )}

      {/* ==================== PROGRESS / ACHIEVEMENTS DRAWER ==================== */}
      <ProgressDrawer
        open={drawerState.open}
        initialTab={drawerState.tab}
        progress={progress}
        onClose={() => setDrawerState((prev) => ({ ...prev, open: false }))}
        onUpdateName={(name) => {
          const updated = { ...progress, playerName: name }
          setProgress(updated)
          if (cloudCode) {
            void pushLatestToCloud(cloudCode, updated, false)
          }
        }}
        onImportProgress={(data) => {
          setProgress(data)
          if (cloudCode) {
            void pushLatestToCloud(cloudCode, data, true)
          }
        }}
        onResetProgress={() => {
          const fresh = createDefaultProgress()
          setProgress(fresh)
          if (cloudCode) {
            void pushLatestToCloud(cloudCode, fresh, true)
          }
          setDrawerState({ open: false, tab: 'history' })
        }}
      />

      {/* ==================== CLOUD SYNC MODAL ==================== */}
      <CloudSyncModal
        open={cloudModalOpen}
        cloudCode={cloudCode}
        syncStatus={syncStatus}
        lastSyncedAt={lastSyncedAt}
        syncError={syncError}
        onClose={() => setCloudModalOpen(false)}
        onConnectCode={handleConnectCloudCode}
        onManualSync={handleManualSync}
        onDisconnect={handleDisconnectCloud}
      />
    </div>
  )
}
