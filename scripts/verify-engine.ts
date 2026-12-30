import assert from 'node:assert/strict'
import { getSentencesForScope, getWordsForScope } from '../src/data/curriculum.ts'
import {
  buildSentenceQuestion,
  buildWordQuestion,
  drawRotatedBatch,
  SENTENCE_BATCH_SIZE,
  SENTENCE_MAX_OVERLAP,
  WORD_BATCH_SIZE,
  WORD_MAX_OVERLAP,
} from '../src/utils/gameEngine.ts'

// 1. Check curriculum counts
const u04Words = getWordsForScope('u0-u4')
const u04Sentences = getSentencesForScope('u0-u4')
const u59Words = getWordsForScope('u5-u9')
const u59Sentences = getSentencesForScope('u5-u9')

console.log(`U0-U4: ${u04Words.length} unique words, ${u04Sentences.length} sentences`)
console.log(`U5-U9: ${u59Words.length} unique words, ${u59Sentences.length} sentences`)
assert.ok(u04Words.length >= 100, 'Expected >=100 unique words in U0-U4')
assert.ok(u04Sentences.length >= 45, 'Expected >=45 sentences in U0-U4')

// 2. Stress test 60 consecutive U0-U4 word batches (20 words/batch, overlap <= 10)
let wordState = undefined
let maxWordOverlap = 0
for (let i = 0; i < 60; i++) {
  const res = drawRotatedBatch(
    u04Words.map((w) => w.id),
    wordState,
    WORD_BATCH_SIZE,
    WORD_MAX_OVERLAP
  )
  assert.equal(res.selectedIds.length, WORD_BATCH_SIZE, `Batch ${i + 1} must have 20 words`)
  assert.equal(new Set(res.selectedIds).size, WORD_BATCH_SIZE, `Batch ${i + 1} must have 20 unique words`)
  assert.ok(
    res.overlapWithPrev <= WORD_MAX_OVERLAP,
    `Word batch ${i + 1} overlap ${res.overlapWithPrev} exceeded ${WORD_MAX_OVERLAP}`
  )
  maxWordOverlap = Math.max(maxWordOverlap, res.overlapWithPrev)
  wordState = res.nextState
}
console.log(`Word rotation 60 batches OK! Max overlap = ${maxWordOverlap} (limit <= ${WORD_MAX_OVERLAP}), full coverage = ${wordState?.seenAllIds.length}/${u04Words.length}`)
assert.equal(wordState?.seenAllIds.length, u04Words.length, 'All U0-U4 words must be seen')

// 3. Stress test 60 consecutive U0-U4 sentence batches (10 sentences/batch, overlap <= 5)
let sentState = undefined
let maxSentOverlap = 0
for (let i = 0; i < 60; i++) {
  const res = drawRotatedBatch(
    u04Sentences.map((s) => s.id),
    sentState,
    SENTENCE_BATCH_SIZE,
    SENTENCE_MAX_OVERLAP
  )
  assert.equal(res.selectedIds.length, SENTENCE_BATCH_SIZE, `Batch ${i + 1} must have 10 sentences`)
  assert.equal(new Set(res.selectedIds).size, SENTENCE_BATCH_SIZE, `Batch ${i + 1} must have 10 unique sentences`)
  assert.ok(
    res.overlapWithPrev <= SENTENCE_MAX_OVERLAP,
    `Sentence batch ${i + 1} overlap ${res.overlapWithPrev} exceeded ${SENTENCE_MAX_OVERLAP}`
  )
  maxSentOverlap = Math.max(maxSentOverlap, res.overlapWithPrev)
  sentState = res.nextState
}
console.log(`Sentence rotation 60 batches OK! Max overlap = ${maxSentOverlap} (limit <= ${SENTENCE_MAX_OVERLAP}), full coverage = ${sentState?.seenAllIds.length}/${u04Sentences.length}`)
assert.equal(sentState?.seenAllIds.length, u04Sentences.length, 'All U0-U4 sentences must be seen')

// 4. Verify every single word blank question across U0-U9 (10 iterations each)
const allWords = getWordsForScope('all')
for (const w of allWords) {
  for (let round = 0; round < 5; round++) {
    const q = buildWordQuestion(w)
    assert.ok(q.blanks.length === 1 || q.blanks.length === 2, `Invalid blanks count for ${w.word}`)
    const optBag = q.options.map((o) => o.letter)
    for (const b of q.blanks) {
      assert.equal(w.word[b.charIndex], b.expected, `Blank mismatch on ${w.word}`)
      const idx = optBag.indexOf(b.expected)
      assert.ok(idx !== -1, `Missing option letter ${b.expected} for ${w.word}`)
      optBag.splice(idx, 1) // Verify multiset multiplicity (e.g. two 'l's for balloon)
    }
  }
}
console.log(`All ${allWords.length} words x 5 blank generations verified OK!`)

// 5. Verify every single sentence shuffle across U0-U9 (10 iterations each)
const allSentences = getSentencesForScope('all')
for (const s of allSentences) {
  for (let round = 0; round < 10; round++) {
    const q = buildSentenceQuestion(s)
    assert.equal(q.shuffledTokens.length, q.correctTokens.length)
    const sameOrder = q.shuffledTokens.every((t, i) => t.text === q.correctTokens[i])
    assert.equal(sameOrder, false, `Sentence was NOT shuffled: "${s.sentence}"`)
  }
}
console.log(`All ${allSentences.length} sentences x 10 shuffle generations verified OK!`)
