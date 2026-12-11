import { Marked } from 'marked'

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// Raw HTML inside notes is shown as text, never run.
const md = new Marked({
  gfm: true,
  async: false,
  renderer: {
    html({ text }) {
      return escape(text)
    },
  },
})

export function renderMarkdown(src: string): string {
  // Drop front matter; it's shown as structured fields on the page instead.
  const body = src.replace(/^---\n[\s\S]*?\n---\n?/, '')
  // "- ! text" is an avoid item
  return (md.parse(body) as string).replace(/<li>! /g, '<li class="avoid">')
}
