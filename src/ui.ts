import type { Suggestion } from './solver'
import { loadAnswers } from './answers'
import { guessFromTiles, suggest, WORD_LENGTH } from './solver'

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

function paint(panel: HTMLElement, suggestion: Suggestion) {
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

  panel.replaceChildren(head, list)
}

const wideScreen = window.matchMedia('(min-width: 1280px)')

function place(panel: HTMLElement) {
  const aside = document.querySelector('.wordle-play > aside')
  if (aside instanceof HTMLElement && getComputedStyle(aside).display !== 'none') {
    const rest = [...aside.children].filter(child => child !== panel)
    const before = rest[1] ?? null
    const settled = panel.parentElement === aside
      && panel.previousElementSibling === (rest[0] ?? null)
      && panel.nextElementSibling === before
    if (!settled) aside.insertBefore(panel, before)
    panel.dataset.slot = 'side'
    return true
  }

  if (wideScreen.matches) {
    const practice = document.querySelector('.wordle-practice')
    if (practice) {
      const settled = panel.parentElement === practice && practice.lastElementChild === panel
      if (!settled) practice.append(panel)
      panel.dataset.slot = 'rail'
      return true
    }
  }

  const keyboard = document.querySelector('[aria-label="Клавиатура"]')
  const column = keyboard?.parentElement
  if (column && keyboard) {
    const settled = panel.parentElement === column && panel.nextElementSibling === keyboard
    if (!settled) column.insertBefore(panel, keyboard)
    panel.dataset.slot = 'flow'
    return true
  }

  return false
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
  let signature = ''
  let scheduled = false

  const render = () => {
    scheduled = false
    const board = document.querySelector('[data-wordle-board]')
    if (!board) {
      panel.hidden = true
      signature = ''
      return
    }

    if (!place(panel)) {
      panel.hidden = true
      return
    }

    panel.hidden = false
    if (dictionary.status !== 'ready') {
      const message = dictionary.status === 'loading'
        ? 'Загрузка словаря…'
        : 'Не удалось загрузить словарь'
      if (dictionary.status === signature && panel.childElementCount > 0) return
      signature = dictionary.status
      panel.replaceChildren(paintHead(message))
      return
    }

    const suggestion = suggest(dictionary.words, readBoard(board))
    const next = `${suggestion.remaining}:${suggestion.only}:${suggestion.words.join(',')}`
    if (next === signature && panel.childElementCount > 0) return

    signature = next
    paint(panel, suggestion)
  }

  const schedule = () => {
    if (scheduled) return
    scheduled = true
    requestAnimationFrame(render)
  }

  const observer = new MutationObserver(schedule)
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['class'],
  })

  wideScreen.addEventListener('change', schedule)
  schedule()

  loadAnswers().then((words) => {
    dictionary = { status: 'ready', words }
    signature = ''
    schedule()
  }).catch(() => {
    dictionary = { status: 'error' }
    signature = ''
    schedule()
  })
}
