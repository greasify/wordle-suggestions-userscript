function answersUrl() {
  if (import.meta.env.MODE === 'development') return 'http://localhost:5173/answers.txt'

  const home = GM_info.script.homepage
  if (!home) throw new Error('Script homepage is missing')
  const base = home.endsWith('/') ? home : `${home}/`
  return new URL('answers.txt', base).href
}

export function parseAnswers(source: string) {
  return source
    .split('\n')
    .map(line => line.trim().toLowerCase().replaceAll('ё', 'е'))
    .filter(word => /^[а-я]{5}$/.test(word))
}

function fetchAnswers() {
  return new Promise<string>((resolve, reject) => {
    GM_xmlhttpRequest({
      method: 'GET',
      url: answersUrl(),
      onload: (response) => {
        if (response.status < 200 || response.status >= 300) {
          reject(new Error(`Answers request failed: ${response.status}`))
          return
        }
        resolve(response.responseText)
      },
      onerror: () => reject(new Error('Answers request failed')),
      ontimeout: () => reject(new Error('Answers request timed out')),
    })
  })
}

let pending: Promise<readonly string[]> | undefined

export function loadAnswers() {
  pending ??= fetchAnswers().then((source) => {
    const words = parseAnswers(source)
    if (words.length === 0) throw new Error('Answers list is empty')
    return words
  })

  return pending
}
