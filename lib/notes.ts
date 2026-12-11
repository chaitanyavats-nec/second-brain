/** First line of a note as plain text, for one-line previews. */
export function notePreview(text: string) {
  const first = text.split('\n').find((l) => l.trim()) || ''
  return first.replace(/^(#{1,3} |- \[[ xX]\] |- ! |[-*] )/, '')
}
