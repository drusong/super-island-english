// Web Audio API game sound effects + Web Speech API English pronunciation

class SoundEngine {
  private ctx: AudioContext | null = null
  private preferredVoice: SpeechSynthesisVoice | null = null

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (AudioCtx) {
        this.ctx = new AudioCtx()
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {})
    }
    return this.ctx
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.16,
    delay = 0,
    slideTo?: number
  ) {
    const ctx = this.getContext()
    if (!ctx) return
    const now = ctx.currentTime + delay
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, now)
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration)
    }
    gain.gain.setValueAtTime(0.001, now)
    gain.gain.linearRampToValueAtTime(volume, now + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + duration + 0.02)
  }

  playPop(enabled: boolean) {
    if (!enabled) return
    this.playTone(540, 0.09, 'triangle', 0.14, 0, 720)
  }

  playRemove(enabled: boolean) {
    if (!enabled) return
    this.playTone(420, 0.08, 'triangle', 0.1, 0, 300)
  }

  playCorrect(enabled: boolean, combo = 1) {
    if (!enabled) return
    const boost = Math.min(combo - 1, 8) * 32
    this.playTone(523.25 + boost, 0.12, 'triangle', 0.18, 0)
    this.playTone(659.25 + boost, 0.14, 'triangle', 0.18, 0.08)
    this.playTone(783.99 + boost, 0.24, 'sine', 0.2, 0.16)
  }

  playWrong(enabled: boolean) {
    if (!enabled) return
    this.playTone(280, 0.14, 'sine', 0.14, 0, 220)
    this.playTone(220, 0.18, 'sine', 0.12, 0.12, 185)
  }

  playRobotChirp(enabled: boolean) {
    if (!enabled) return
    this.playTone(660, 0.08, 'sine', 0.13, 0, 980)
    this.playTone(880, 0.1, 'triangle', 0.13, 0.09, 1240)
    this.playTone(1046, 0.12, 'sine', 0.11, 0.19, 880)
  }

  playAchievement(enabled: boolean) {
    if (!enabled) return
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5]
    notes.forEach((n, idx) => {
      this.playTone(n, 0.22, 'triangle', 0.16, idx * 0.075)
    })
  }

  playVictory(enabled: boolean) {
    if (!enabled) return
    const melody = [
      { f: 523.25, d: 0.14, t: 0 },
      { f: 659.25, d: 0.14, t: 0.12 },
      { f: 783.99, d: 0.14, t: 0.24 },
      { f: 1046.5, d: 0.32, t: 0.36 },
      { f: 783.99, d: 0.14, t: 0.56 },
      { f: 1046.5, d: 0.45, t: 0.68 },
    ]
    melody.forEach((m) => this.playTone(m.f, m.d, 'triangle', 0.18, m.t))
  }

  private resolveVoice(): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null
    if (this.preferredVoice) return this.preferredVoice
    const voices = window.speechSynthesis.getVoices()
    if (!voices.length) return null
    const pick =
      voices.find((v) => v.lang === 'en-GB' && /samantha|serena|daniel|google|martha/i.test(v.name)) ||
      voices.find((v) => v.lang === 'en-GB') ||
      voices.find((v) => v.lang === 'en-US' && /samantha|google|aria|ava/i.test(v.name)) ||
      voices.find((v) => v.lang.startsWith('en')) ||
      null
    this.preferredVoice = pick
    return pick
  }

  speak(text: string, enabled: boolean) {
    if (!enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return
    try {
      window.speechSynthesis.cancel()
      const utter = new SpeechSynthesisUtterance(text)
      const voice = this.resolveVoice()
      if (voice) {
        utter.voice = voice
        utter.lang = voice.lang
      } else {
        utter.lang = 'en-GB'
      }
      utter.rate = 0.86
      utter.pitch = 1.05
      window.speechSynthesis.speak(utter)
    } catch {
      // Ignore synthesis errors on restricted browsers
    }
  }
}

export const soundEngine = new SoundEngine()
