import { parseAnswers } from './answers'

const STORAGE_KEY = 'unknown-answers'

export function wordFromText(value: string) {
  return parseAnswers(value)[0] ?? null
}

function readUnknown() {
  const stored = GM_getValue<unknown>(STORAGE_KEY, [])
  if (!Array.isArray(stored)) return []

  const words = new Set<string>()
  for (const item of stored) {
    if (typeof item !== 'string') continue
    const word = wordFromText(item)
    if (word) words.add(word)
  }

  return [...words].sort((left, right) => left.localeCompare(right, 'ru'))
}

function sameWords(left: readonly string[], right: readonly string[]) {
  return left.length === right.length && left.every((word, index) => word === right[index])
}

export function syncUnknownAnswers(candidates: readonly string[], known: ReadonlySet<string>) {
  const current = readUnknown()
  const next = new Set(current.filter(word => !known.has(word)))

  for (const candidate of candidates) {
    const word = wordFromText(candidate)
    if (word && !known.has(word)) next.add(word)
  }

  const saved = [...next].sort((left, right) => left.localeCompare(right, 'ru'))
  if (!sameWords(current, saved)) GM_setValue(STORAGE_KEY, saved)
  return saved
}
