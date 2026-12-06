import type { ScoredGuess, Suggestion } from './solver'
import { loadAnswers } from './answers'
import { guessFromTiles, suggest, WORD_LENGTH } from './solver'
import { syncUnknownAnswers, wordFromText } from './unknown-answers'

function labelOf(button: HTMLButtonElement) {
  return (button.getAttribute('aria-label') || button.textContent || '').trim().toLowerCase()
}

export function typeWord(word: string) {
  const keyboard = document.querySelector('[aria-label="Клавиатура"]')
  if (!(keyboard instanceof HTMLElement)) return

  const buttons = [...keyboard.querySelectorAll('button')]
  const buttonFor = (name: string) => buttons.find(button => labelOf(button) === name)

  const backspace = buttonFor('удалить')
  for (let index = 0; index < WORD_LENGTH; index += 1) backspace?.click()

  for (const letter of word) buttonFor(letter)?.click()
  buttonFor('ввод')?.click()
}

function readBoard(board: Element) {
  return [...board.children].flatMap((row) => {
    const guess = guessFromTiles([...row.children].map(cell => ({
      letter: cell.textContent ?? '',
      className: cell.getAttribute('class') ?? '',
    })))
    return guess ? [guess] : []
  })
}

function revealedAnswers(guesses: readonly ScoredGuess[]) {
  const found: string[] = []
  const status = wordFromText(document.querySelector('.wordle-play [role="status"] .font-mono.font-bold')?.textContent ?? '')
  if (status) found.push(status)

  const play = document.querySelector('.wordle-play')
  if (play) {
    for (const span of play.querySelectorAll('span')) {
      if (span.childNodes[0]?.textContent?.trim() !== 'Вчера:') continue
      const yesterday = wordFromText(span.querySelector('strong')?.textContent ?? '')
      if (yesterday) found.push(yesterday)
    }
  }

  for (const guess of guesses) {
    if (guess.states.every(state => state === 'correct')) found.push(guess.word)
  }

  return found
}

function paintHead(message: string) {
  const head = document.createElement('div')
  head.className = 'wordle-hints-head'

  const title = document.createElement('h3')
  title.className = 'wordle-hints-title'
  title.textContent = 'Подсказки'

  const count = document.createElement('p')
  count.className = 'wordle-hints-count'
  count.textContent = message

  head.append(title, count)
  return head
}

function paintUnknown(words: readonly string[]) {
  if (words.length === 0) return null

  const block = document.createElement('div')
  block.className = 'wordle-hints-unknown'

  const head = document.createElement('div')
  head.className = 'wordle-hints-head'

  const title = document.createElement('h3')
  title.className = 'wordle-hints-title'
  title.textContent = 'Нет в словаре'

  const copy = document.createElement('button')
  copy.type = 'button'
  copy.className = 'wordle-hints-copy'
  copy.textContent = 'Копировать'
  copy.addEventListener('click', () => {
    GM_setClipboard(words.join('\n'))
    copy.textContent = 'Скопировано'
    window.setTimeout(() => {
      copy.textContent = 'Копировать'
    }, 1500)
  })

  const list = document.createElement('p')
  list.className = 'wordle-hints-unknown-words'
  list.textContent = words.join(' ')

  head.append(title, copy)
  block.append(head, list)
  return block
}

function paint(panel: HTMLElement, suggestion: Suggestion, unknown: readonly string[]) {
  const head = paintHead(suggestion.remaining === 0
    ? 'Нет подходящих слов'
    : `Слов: ${suggestion.remaining}`)

  const list = document.createElement('ul')
  list.className = 'wordle-hints-list'

  for (const word of suggestion.words) {
    const item = document.createElement('li')
    const button = document.createElement('button')
    button.type = 'button'
    button.className = suggestion.only ? 'wordle-hints-word is-only' : 'wordle-hints-word'
    button.textContent = word
    button.addEventListener('click', () => typeWord(word))
    item.append(button)
    list.append(item)
  }

  const extra = paintUnknown(unknown)
  panel.replaceChildren(head, list, ...(extra ? [extra] : []))
}

const sidebar = window.matchMedia('(min-width: 1024px)')

const hintsTab = document.createElement('button')
hintsTab.type = 'button'
hintsTab.className = 'wordle-hints-tab'
hintsTab.setAttribute('role', 'tab')
hintsTab.setAttribute('aria-selected', 'false')

const hintsLabel = document.createElement('span')
hintsLabel.textContent = 'Подсказки'

const hintsCount = document.createElement('span')
hintsCount.className = 'wordle-hints-tab-count'
hintsCount.hidden = true

const hintsMark = document.createElement('span')
hintsMark.className = 'wordle-hints-tab-mark'
hintsMark.setAttribute('aria-hidden', 'true')
hintsTab.append(hintsLabel, hintsCount, hintsMark)

let pickTab = (_open: boolean) => {}

hintsTab.addEventListener('click', (event) => {
  event.preventDefault()
  event.stopPropagation()
  pickTab(true)
})

function tablistOf(host: Element) {
  const tablist = host.querySelector(':scope > [role="tablist"]')
  return tablist instanceof HTMLElement ? tablist : null
}

function bindTablist(tablist: HTMLElement) {
  if (hintsTab.parentElement !== tablist) tablist.append(hintsTab)
  if (tablist.dataset.wordleHintsBound === '1') return

  tablist.dataset.wordleHintsBound = '1'
  tablist.addEventListener('click', (event) => {
    const tab = event.target instanceof Element ? event.target.closest('[role="tab"]') : null
    if (!(tab instanceof HTMLElement) || tab === hintsTab || !tablist.contains(tab)) return
    pickTab(false)
  })
}

function syncTab(open: boolean, count: string) {
  hintsTab.setAttribute('aria-selected', open ? 'true' : 'false')
  hintsCount.hidden = count.length === 0
  hintsCount.textContent = count

  const tablist = hintsTab.parentElement
  if (!(tablist instanceof HTMLElement) || tablist.getAttribute('role') !== 'tablist') return

  if (open) tablist.dataset.wordleHintsOpen = ''
  else delete tablist.dataset.wordleHintsOpen

  const tabpanel = tablist.parentElement?.querySelector(':scope > [role="tabpanel"]')
  if (tabpanel instanceof HTMLElement) tabpanel.hidden = open
}

function releaseTab() {
  const tablist = hintsTab.parentElement
  if (!(tablist instanceof HTMLElement) || tablist.getAttribute('role') !== 'tablist') return
  delete tablist.dataset.wordleHintsOpen
  const tabpanel = tablist.parentElement?.querySelector(':scope > [role="tabpanel"]')
  if (tabpanel instanceof HTMLElement) tabpanel.hidden = false
}

function place(panel: HTMLElement) {
  const aside = document.querySelector('.wordle-play aside')
  if (aside instanceof HTMLElement && getComputedStyle(aside).display !== 'none') {
    const column = [...aside.children].find(child => child instanceof HTMLElement && child !== panel)
    const host = column instanceof HTMLElement ? column : aside
    const tablist = tablistOf(host)
    if (tablist) {
      bindTablist(tablist)
      const settled = panel.parentElement === host && panel.previousElementSibling === tablist
      if (!settled) host.insertBefore(panel, tablist.nextSibling)
      panel.dataset.slot = 'side'
      return 'side' as const
    }
  }

  releaseTab()

  const keyboard = document.querySelector('[aria-label="Клавиатура"]')
  const column = keyboard?.parentElement
  if (column && keyboard) {
    const settled = panel.parentElement === column && panel.nextElementSibling === keyboard
    if (!settled) column.insertBefore(panel, keyboard)
    panel.dataset.slot = 'flow'
    return 'flow' as const
  }

  return null
}

function roundIsOpen() {
  const key = document.querySelector('[aria-label="Клавиатура"] button')
  return key instanceof HTMLButtonElement && !key.disabled
}

type Dictionary
  = | { status: 'loading' }
    | { status: 'error' }
    | { status: 'ready', words: readonly string[] }

export function mountHints() {
  const panel = document.createElement('section')
  panel.className = 'wordle-hints'
  panel.setAttribute('aria-label', 'Подсказки')
  panel.hidden = true

  let dictionary: Dictionary = { status: 'loading' }
  let known = new Set<string>()
  let signature = ''
  let scheduled = false
  let hintsOpen = false
  let chose = false

  const render = () => {
    scheduled = false
    const board = document.querySelector('[data-wordle-board]')
    if (!board) {
      panel.hidden = true
      signature = ''
      syncTab(false, '')
      return
    }

    const slot = place(panel)
    if (!slot) {
      panel.hidden = true
      return
    }

    if (slot === 'side' && !chose && roundIsOpen()) {
      hintsOpen = true
      chose = true
    }

    const open = slot === 'flow' || hintsOpen
    panel.hidden = !open

    if (dictionary.status !== 'ready') {
      syncTab(slot === 'side' && hintsOpen, '')
      const message = dictionary.status === 'loading'
        ? 'Загрузка словаря…'
        : 'Не удалось загрузить словарь'
      if (dictionary.status === signature && panel.childElementCount > 0) return
      signature = dictionary.status
      panel.replaceChildren(paintHead(message))
      return
    }

    const guesses = readBoard(board)
    const unknown = syncUnknownAnswers(revealedAnswers(guesses), known)
    const suggestion = suggest(dictionary.words, guesses)
    syncTab(slot === 'side' && hintsOpen, String(suggestion.remaining))
    const next = `${suggestion.remaining}:${suggestion.only}:${suggestion.words.join(',')}|${unknown.join(',')}`
    if (next === signature && panel.childElementCount > 0) return

    signature = next
    paint(panel, suggestion, unknown)
  }

  const schedule = () => {
    if (scheduled) return
    scheduled = true
    requestAnimationFrame(render)
  }

  pickTab = (open) => {
    hintsOpen = open
    chose = true
    schedule()
  }

  const observer = new MutationObserver(schedule)
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['class'],
  })

  sidebar.addEventListener('change', schedule)
  schedule()

  loadAnswers().then((words) => {
    known = new Set(words)
    syncUnknownAnswers([], known)
    dictionary = { status: 'ready', words }
    signature = ''
    schedule()
  }).catch(() => {
    dictionary = { status: 'error' }
    signature = ''
    schedule()
  })
}
