export const WORD_LENGTH = 5

export type LetterState = 'absent' | 'correct' | 'present'

export interface ScoredGuess {
  word: string
  states: LetterState[]
}

export interface Suggestion {
  remaining: number
  words: string[]
  only: boolean
}

const OPENER_LIMIT = 8
const SHOW_ALL_LIMIT = 24

const patternKey = (states: readonly LetterState[]) => states.join('')

export function scoreGuess(answer: string, guess: string): LetterState[] {
  const states = Array.from<LetterState>({ length: guess.length }).fill('absent')
  const remaining = new Map<string, number>()

  for (let index = 0; index < guess.length; index += 1) {
    const guessLetter = guess[index]
    const answerLetter = answer[index]
    if (guessLetter === undefined || answerLetter === undefined) continue
    if (guessLetter === answerLetter) {
      states[index] = 'correct'
    } else {
      remaining.set(answerLetter, (remaining.get(answerLetter) ?? 0) + 1)
    }
  }

  for (let index = 0; index < guess.length; index += 1) {
    if (states[index] === 'correct') continue
    const guessLetter = guess[index]
    if (guessLetter === undefined) continue
    const left = remaining.get(guessLetter) ?? 0
    if (left > 0) {
      states[index] = 'present'
      remaining.set(guessLetter, left - 1)
    }
  }

  return states
}

export function tileState(className: string): LetterState | null {
  if (className.includes('bg-[#538d4e]') || className.includes('bg-blue-600')) return 'correct'
  if (className.includes('bg-[#b59f3b]') || className.includes('bg-orange-600')) return 'present'
  if (className.includes('bg-zinc-700')) return 'absent'
  return null
}

export interface Tile {
  letter: string
  className: string
}

export function guessFromTiles(tiles: readonly Tile[]): ScoredGuess | null {
  if (tiles.length !== WORD_LENGTH) return null

  const letters = tiles.map(tile => tile.letter.trim().toLowerCase().replaceAll('ё', 'е'))
  if (letters.some(letter => !/^[а-я]$/.test(letter))) return null

  const states = tiles.map(tile => tileState(tile.className))
  if (states.includes(null)) return null

  return {
    word: letters.join(''),
    states: states as LetterState[],
  }
}

export function filterAnswers(answers: readonly string[], guesses: readonly ScoredGuess[]) {
  return answers.filter(answer => guesses.every((guess) => {
    const scored = scoreGuess(answer, guess.word)
    return patternKey(scored) === patternKey(guess.states)
  }))
}

function entropy(guess: string, pool: readonly string[]) {
  const buckets = new Map<string, number>()

  for (const answer of pool) {
    const key = patternKey(scoreGuess(answer, guess))
    buckets.set(key, (buckets.get(key) ?? 0) + 1)
  }

  let value = 0
  for (const count of buckets.values()) {
    const probability = count / pool.length
    value -= probability * Math.log2(probability)
  }

  return value
}

export function rankAnswers(pool: readonly string[]) {
  if (pool.length <= 1) return [...pool]

  return pool
    .map(word => ({ word, score: entropy(word, pool) }))
    .sort((left, right) => right.score - left.score || left.word.localeCompare(right.word, 'ru'))
    .map(item => item.word)
}

let cachedOpeners: string[] | undefined

export function suggest(answers: readonly string[], guesses: readonly ScoredGuess[]): Suggestion {
  if (guesses.length === 0) {
    cachedOpeners ??= rankAnswers(answers).slice(0, OPENER_LIMIT)
    return {
      remaining: answers.length,
      words: cachedOpeners,
      only: false,
    }
  }

  const remaining = filterAnswers(answers, guesses)
  const ranked = rankAnswers(remaining)
  const words = ranked.length > SHOW_ALL_LIMIT ? ranked.slice(0, OPENER_LIMIT) : ranked

  return {
    remaining: remaining.length,
    words,
    only: remaining.length === 1,
  }
}
