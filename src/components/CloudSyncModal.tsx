import { useEffect, useState } from 'react'
import {
  Check,
  Cloud,
  CloudOff,
  Copy,
  Dices,
  Link2,
  RefreshCw,
  Smartphone,
  Unlink,
  X,
} from 'lucide-react'
import {
  buildShareSyncUrl,
  generateFriendlySyncCode,
  type SyncStatus,
} from '../utils/cloudSync'
import { isValidSyncCode, normalizeSyncCode } from '../utils/mergeProgress'
import { formatTimestamp } from '../utils/gameEngine'

interface CloudSyncModalProps {
  open: boolean
  cloudCode: string | null
  syncStatus: SyncStatus
  lastSyncedAt: string | null
  syncError: string | null
  onClose: () => void
  onConnectCode: (code: string) => Promise<boolean>
  onManualSync: () => Promise<void>
  onDisconnect: () => void
}

export function CloudSyncModal({
  open,
  cloudCode,
  syncStatus,
  lastSyncedAt,
  syncError,
  onClose,
  onConnectCode,
  onManualSync,
  onDisconnect,
}: CloudSyncModalProps) {
  const [inputCode, setInputCode] = useState(cloudCode ?? '')
  const [switching, setSwitching] = useState(false)
  const [validationErr, setValidationErr] = useState<string | null>(null)
  const [copiedLink, setCopiedLink] = useState(false)
  const [copiedCode, setCopiedCode] = useState(false)

  useEffect(() => {
    if (open) {
      setInputCode(cloudCode ?? '')
      setSwitching(false)
      setValidationErr(null)
      setCopiedLink(false)
      setCopiedCode(false)
    }
  }, [open, cloudCode])

  if (!open) return null

  const showConnectForm = !cloudCode || switching
  const shareUrl = cloudCode ? buildShareSyncUrl(cloudCode) : ''

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const clean = normalizeSyncCode(inputCode)
    if (!isValidSyncCode(clean)) {
      setValidationErr('请输入 4–24 位字母、数字、下划线或连字符（例如 baobao2026）')
      return
    }
    setValidationErr(null)
    const ok = await onConnectCode(clean)
    if (ok) {
      setSwitching(false)
    }
  }

  const handleCopyLink = async () => {
    if (!shareUrl) return
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopiedLink(true)
      window.setTimeout(() => setCopiedLink(false), 2400)
    } catch {
      window.prompt('复制下面的同步链接发到微信或 iPad 打开即可：', shareUrl)
    }
  }

  const handleCopyCode = async () => {
    if (!cloudCode) return
    try {
      await navigator.clipboard.writeText(cloudCode)
      setCopiedCode(true)
      window.setTimeout(() => setCopiedCode(false), 2000)
    } catch {
      // Ignore
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-3 backdrop-blur-sm sm:p-5">
      <div className="glass-panel animate-pop w-full max-w-lg overflow-hidden rounded-[2rem]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200/80 bg-gradient-to-r from-sky-50 via-white to-indigo-50 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-400 to-indigo-500 text-white shadow-sm">
              <Cloud className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-slate-800">
                云端跨设备自动同步
              </h2>
              <p className="text-xs font-bold text-slate-500">
                电脑 · iPad · 手机自动共享成绩、成就与错题本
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

        {/* Body */}
        <div className="space-y-4 p-5">
          {showConnectForm ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="rounded-2xl bg-sky-50/90 p-3.5 text-xs font-bold leading-relaxed text-sky-900 ring-1 ring-sky-200">
                <div className="flex items-center gap-1.5 text-sm font-black text-sky-700">
                  <Smartphone className="h-4 w-4" />
                  免注册！一个「家庭专属档案码」搞定多设备同步
                </div>
                <p className="mt-1">
                  设一个专属暗号（如 <code className="rounded bg-white px-1.5 py-0.5 text-sky-700">baobao2026</code>），在电脑、iPad 或手机上输入同一个码，每次练完自动云端保存并无损合并双方记录！
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-black text-slate-600">
                  输入或生成家庭档案码（4–24位字母/数字）：
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={inputCode}
                    onChange={(e) => {
                      setInputCode(e.target.value)
                      setValidationErr(null)
                    }}
                    placeholder="例如：baobao2026 或 star-8888"
                    maxLength={24}
                    autoCapitalize="none"
                    autoCorrect="off"
                    className="font-display flex-1 rounded-2xl border-2 border-slate-200 bg-white px-4 py-2.5 text-base font-bold text-slate-800 focus:border-sky-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setInputCode(generateFriendlySyncCode())
                      setValidationErr(null)
                    }}
                    className="btn-toy flex items-center gap-1 rounded-2xl bg-amber-100 px-3.5 py-2 text-xs font-black text-amber-800 ring-1 ring-amber-300"
                    title="随机生成一个好记的档案码"
                  >
                    <Dices className="h-4 w-4" />
                    随机生成
                  </button>
                </div>
                {validationErr && (
                  <p className="mt-1.5 text-xs font-bold text-rose-600">{validationErr}</p>
                )}
              </div>

              {syncError && (
                <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-600 ring-1 ring-rose-200">
                  ⚠️ {syncError}
                </div>
              )}

              <div className="flex items-center gap-2.5">
                <button
                  type="submit"
                  disabled={syncStatus === 'syncing'}
                  className="btn-toy flex flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-sky-400 to-indigo-500 px-5 py-3 text-sm font-black text-white shadow-[0_5px_0_#3730a3]"
                >
                  {syncStatus === 'syncing' ? (
                    <>
                      <RefreshCw className="h-4 w-4 animate-spin" />
                      正在连接云端并合并档案...
                    </>
                  ) : (
                    <>
                      <Cloud className="h-4 w-4" />
                      开启云同步并合并数据
                    </>
                  )}
                </button>
                {switching && (
                  <button
                    type="button"
                    onClick={() => setSwitching(false)}
                    className="btn-toy rounded-2xl bg-slate-100 px-4 py-3 text-sm font-extrabold text-slate-600"
                  >
                    取消
                  </button>
                )}
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              {/* Connected Status Card */}
              <div className="rounded-3xl bg-gradient-to-br from-emerald-50 to-sky-50 p-4 ring-2 ring-emerald-200">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-3 w-3 rounded-full bg-emerald-500 ring-4 ring-emerald-200" />
                    <span className="text-sm font-black text-emerald-800">
                      {syncStatus === 'syncing'
                        ? '正在云端同步中...'
                        : syncStatus === 'offline' || syncStatus === 'error'
                          ? '本机已保存（等待联网重同步）'
                          : '云端跨设备自动同步已开启'}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={syncStatus === 'syncing'}
                    onClick={() => onManualSync()}
                    className="btn-toy flex items-center gap-1 rounded-xl bg-white px-2.5 py-1 text-xs font-black text-sky-700 shadow-xs ring-1 ring-sky-200"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
                    />
                    立即同步
                  </button>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl bg-white/90 px-3.5 py-2.5">
                  <div>
                    <div className="text-[11px] font-bold text-slate-500">当前家庭档案码</div>
                    <div className="font-display text-xl font-bold tracking-wider text-slate-800">
                      {cloudCode}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="btn-toy flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-black text-slate-700"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        已复制
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        复制暗号
                      </>
                    )}
                  </button>
                </div>

                {lastSyncedAt && (
                  <div className="mt-2 text-[11px] font-bold text-slate-500">
                    🕒 最近同步：{formatTimestamp(lastSyncedAt)} · 每次闯关完成后会自动上传
                  </div>
                )}
              </div>

              {syncError && (
                <div className="flex items-center gap-2 rounded-xl bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-800 ring-1 ring-amber-200">
                  <CloudOff className="h-4 w-4 shrink-0" />
                  {syncError}
                </div>
              )}

              {/* One-Click WeChat / iPad Magic Sync Link */}
              <div className="rounded-2xl bg-indigo-50/80 p-4 ring-1 ring-indigo-200">
                <div className="flex items-center gap-1.5 text-xs font-black text-indigo-800">
                  <Link2 className="h-4 w-4" />
                  一键发到 iPad / 另一台手机（打开即自动同步）
                </div>
                <div className="mt-1.5 truncate rounded-xl bg-white px-3 py-1.5 font-mono text-[11px] text-slate-600 ring-1 ring-indigo-100">
                  {shareUrl}
                </div>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="btn-toy mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-b from-indigo-500 to-purple-500 px-4 py-2.5 text-xs font-black text-white shadow-[0_4px_0_#4338ca]"
                >
                  {copiedLink ? (
                    <>
                      <Check className="h-4 w-4" />
                      同步链接已复制！发到微信或 iPad 浏览器打开即可
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      复制跨设备同步链接
                    </>
                  )}
                </button>
              </div>

              {/* Footer Actions */}
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => setSwitching(true)}
                  className="text-xs font-extrabold text-sky-600 hover:underline"
                >
                  🔀 切换其他档案码
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('断开后本机已有成绩仍会保留，只是不再同步云端。确定断开吗？')) {
                      onDisconnect()
                    }
                  }}
                  className="flex items-center gap-1 text-xs font-extrabold text-slate-400 hover:text-rose-500"
                >
                  <Unlink className="h-3.5 w-3.5" />
                  断开本机云同步
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
