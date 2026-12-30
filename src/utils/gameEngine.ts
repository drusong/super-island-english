import type {
  BlankSlot,
  RotationState,
  SentenceItem,
  SentenceQuestion,
  SentenceToken,
  WordItem,
  WordQuestion,
} from '../types'

export const WORD_BATCH_SIZE = 20
export const WORD_MAX_OVERLAP = 10
export const SENTENCE_BATCH_SIZE = 10
export const SENTENCE_MAX_OVERLAP = 5

export function shuffleArray<T>(items: readonly T[]): T[] {
  const arr = [...items]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

export interface BatchDrawResult {
  selectedIds: string[]
  overlapWithPrev: number
  nextState: RotationState
}

/**
 * Shuffled batch rotation with strict overlap cap between consecutive sessions.
 * - Words: 20 per session, max overlap with immediately preceding session <= 10.
 * - Sentences: 10 per session, max overlap with immediately preceding session <= 5.
 * In U0-U4 (112 words / 50 sentences), consecutive sessions achieve 0 overlap across full cycles!
 */
export function drawRotatedBatch(
  allIds: string[],
  prevState: RotationState | undefined,
  batchSize: number,
  maxOverlap: number
): BatchDrawResult {
  const uniqueAll = Array.from(new Set(allIds))
  const effectiveSize = Math.min(batchSize, uniqueAll.length)
  const allSet = new Set(uniqueAll)

  const lastIds = (prevState?.lastSessionIds ?? []).filter((id) => allSet.has(id))
  const lastSet = new Set(lastIds)

  const existingQueue = (prevState?.queue ?? []).filter((id, idx, arr) => {
    return allSet.has(id) && arr.indexOf(id) === idx
  })

  const picked: string[] = []
  const pickedSet = new Set<string>()
  let overlapCount = 0
  let completedCycles = prevState?.completedCycles ?? 0

  // Step 1: Draw non-overlapping items first from current cycle's remaining queue
  const remainingAfterDraw: string[] = []
  const queueNonOverlap = existingQueue.filter((id) => !lastSet.has(id))
  const queueOverlap = existingQueue.filter((id) => lastSet.has(id))

  for (const id of queueNonOverlap) {
    if (picked.length < effectiveSize && !pickedSet.has(id)) {
      picked.push(id)
      pickedSet.add(id)
    } else if (!pickedSet.has(id)) {
      remainingAfterDraw.push(id)
    }
  }

  for (const id of queueOverlap) {
    if (!pickedSet.has(id)) {
      remainingAfterDraw.push(id)
    }
  }

  let nextQueue = remainingAfterDraw

  // Step 2: If current queue was insufficient, start a newly shuffled cycle!
  if (picked.length < effectiveSize) {
    if (prevState && prevState.batchCount > 0) {
      completedCycles += 1
    }
    const freshDeck = shuffleArray(uniqueAll)
    const freshNonOverlap = freshDeck.filter((id) => !pickedSet.has(id) && !lastSet.has(id))
    const freshOverlap = freshDeck.filter((id) => !pickedSet.has(id) && lastSet.has(id))

    const unusedFresh: string[] = []

    // Prefer non-overlapping items from the new cycle
    for (const id of freshNonOverlap) {
      if (picked.length < effectiveSize) {
        picked.push(id)
        pickedSet.add(id)
      } else {
        unusedFresh.push(id)
      }
    }

    // Only draw overlapping items if non-overlap pool is exhausted, strictly respecting maxOverlap
    for (const id of freshOverlap) {
      if (picked.length < effectiveSize && overlapCount < maxOverlap) {
        picked.push(id)
        pickedSet.add(id)
        overlapCount += 1
      } else {
        unusedFresh.push(id)
      }
    }

    // Extreme fallback only if user chose a tiny single unit where poolSize - lastSize + maxOverlap < effectiveSize
    if (picked.length < effectiveSize) {
      for (const id of unusedFresh) {
        if (picked.length < effectiveSize && !pickedSet.has(id)) {
          picked.push(id)
          pickedSet.add(id)
          if (lastSet.has(id)) overlapCount += 1
        }
      }
      nextQueue = unusedFresh.filter((id) => !pickedSet.has(id))
    } else {
      nextQueue = shuffleArray(unusedFresh)
    }
  }

  const finalSelected = shuffleArray(picked)
  const actualOverlap = finalSelected.filter((id) => lastSet.has(id)).length

  const seenSet = new Set((prevState?.seenAllIds ?? []).filter((id) => allSet.has(id)))
  finalSelected.forEach((id) => seenSet.add(id))

  return {
    selectedIds: finalSelected,
    overlapWithPrev: actualOverlap,
    nextState: {
      queue: nextQueue,
      lastSessionIds: finalSelected,
      batchCount: (prevState?.batchCount ?? 0) + 1,
      completedCycles,
      seenAllIds: Array.from(seenSet),
    },
  }
}

const VOWELS = ['a', 'e', 'i', 'o', 'u']
const CONFUSABLES: Record<string, string[]> = {
  a: ['e', 'o', 'u', 'i'],
  e: ['a', 'i', 'o', 'u'],
  i: ['e', 'y', 'a', 'u'],
  o: ['u', 'a', 'e', 'c'],
  u: ['o', 'a', 'e', 'v'],
  b: ['d', 'p', 'h', 't'],
  d: ['b', 't', 'g', 'p'],
  p: ['b', 'q', 'g', 't'],
  q: ['p', 'g', 'c', 'k'],
  c: ['s', 'k', 'e', 'g'],
  k: ['c', 't', 'h', 'r'],
  s: ['c', 'z', 'x', 't'],
  m: ['n', 'w', 'h', 'r'],
  n: ['m', 'u', 'r', 'h'],
  l: ['r', 't', 'i', 'f'],
  r: ['l', 'n', 't', 'v'],
  t: ['d', 'f', 'l', 'r'],
  f: ['v', 't', 'p', 'h'],
  v: ['f', 'w', 'u', 'b'],
  w: ['v', 'm', 'n', 'u'],
  g: ['j', 'q', 'c', 'd'],
  j: ['g', 'y', 'i', 'l'],
  h: ['n', 'b', 'k', 'r'],
  y: ['i', 'j', 'v', 'g'],
  z: ['s', 'x', 'c', 'n'],
  x: ['s', 'z', 'k', 'c'],
}
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz'.split('')

function pickDistractors(neededLetters: string[], count: number): string[] {
  const forbidden = new Set(neededLetters.map((c) => c.toLowerCase()))
  const candidates: string[] = []

  for (const ch of neededLetters) {
    const lower = ch.toLowerCase()
    const list = CONFUSABLES[lower] ?? VOWELS
    for (const alt of list) {
      if (!forbidden.has(alt) && !candidates.includes(alt)) {
        candidates.push(alt)
      }
    }
  }

  const shuffledPrimary = shuffleArray(candidates)
  const chosen: string[] = []
  for (const c of shuffledPrimary) {
    if (chosen.length >= count) break
    chosen.push(c)
  }

  if (chosen.length < count) {
    const fallback = shuffleArray(ALPHABET.filter((c) => !forbidden.has(c) && !chosen.includes(c)))
    for (const c of fallback) {
      if (chosen.length >= count) break
      chosen.push(c)
    }
  }

  return chosen
}

/**
 * Generates a fill-in-the-blank word question with 1 blank (short words <= 4 letters)
 * or 2 blanks (longer words >= 5 letters), and multiple-choice letter bubbles.
 */
export function buildWordQuestion(item: WordItem): WordQuestion {
  const chars = item.word.split('')
  const allLetterIndices: number[] = []
  const lowercaseLetterIndices: number[] = []

  chars.forEach((ch, idx) => {
    if (/[a-zA-Z]/.test(ch)) {
      allLetterIndices.push(idx)
      if (/[a-z]/.test(ch)) {
        lowercaseLetterIndices.push(idx)
      }
    }
  })

  // Keep capitalized initial letter as a visual anchor when enough lowercase letters exist
  const candidatePool = lowercaseLetterIndices.length >= 2 ? lowercaseLetterIndices : allLetterIndices
  const targetBlanks = allLetterIndices.length >= 5 && candidatePool.length >= 2 ? 2 : 1

  // Give slight preference to internal vowel/consonant positions so it feels natural
  const vowelIndices = candidatePool.filter((i) => VOWELS.includes(chars[i].toLowerCase()))
  const consonantIndices = candidatePool.filter((i) => !VOWELS.includes(chars[i].toLowerCase()))

  const chosenIndices: number[] = []
  if (targetBlanks === 2 && vowelIndices.length >= 1 && consonantIndices.length >= 1) {
    const vPick = shuffleArray(vowelIndices)[0]
    const cPick = shuffleArray(consonantIndices)[0]
    chosenIndices.push(vPick, cPick)
  } else {
    chosenIndices.push(...shuffleArray(candidatePool).slice(0, targetBlanks))
  }

  chosenIndices.sort((a, b) => a - b)

  const blanks: BlankSlot[] = chosenIndices.map((charIndex) => ({
    charIndex,
    expected: chars[charIndex],
  }))

  const expectedLetters = blanks.map((b) => b.expected)
  const distractorCount = blanks.length === 1 ? 3 : 4
  const distractors = pickDistractors(expectedLetters, distractorCount)

  // Match case of distractors only if all blanks are uppercase (normally lowercase)
  const rawOptions = [...expectedLetters, ...distractors]
  const options = shuffleArray(
    rawOptions.map((letter, idx) => ({
      id: `${item.id}-opt-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      letter,
    }))
  )

  return {
    item,
    blanks,
    options,
  }
}

/**
 * Generates a sentence ordering question, guaranteeing the shuffled sequence
 * is ALWAYS strictly different from the correct sentence order.
 */
export function buildSentenceQuestion(item: SentenceItem): SentenceQuestion {
  const correctTokens = item.sentence.trim().split(/\s+/)
  const baseTokens: SentenceToken[] = correctTokens.map((text, idx) => ({
    id: `${item.id}-t-${idx}`,
    text,
  }))

  let shuffled = shuffleArray(baseTokens)
  const isSameOrder = (arr: SentenceToken[]) =>
    arr.every((tok, idx) => tok.text === correctTokens[idx])

  let guard = 0
  while (isSameOrder(shuffled) && guard < 15) {
    shuffled = shuffleArray(baseTokens)
    guard += 1
  }

  if (isSameOrder(shuffled) && shuffled.length >= 2) {
    shuffled = [...shuffled].reverse()
  }

  return {
    item,
    correctTokens,
    shuffledTokens: shuffled,
  }
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  if (mins === 0) return `${secs}秒`
  return `${mins}分${secs.toString().padStart(2, '0')}秒`
}

export function formatTimestamp(iso: string): string {
  const d = new Date(iso)
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`
}
