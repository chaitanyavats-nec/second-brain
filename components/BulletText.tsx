'use client'

import { KeyboardEvent, TextareaHTMLAttributes, useEffect, useRef, useState } from 'react'

const B = '• '

/** Turns plain lines into bulleted ones, so each line reads as its own entry. */
export function bulletize(text: string): string {
  return text
    .split('\n')
    .map((l) => (l.trim() ? B + l.replace(/^\s*[•\-*]\s*/, '') : l))
    .join('\n')
}

type Props = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange' | 'defaultValue'> & {
  value?: string
  defaultValue?: string
  onValue?: (v: string) => void
}

/**
 * A textarea where every line is one entry: Enter starts a new bullet,
 * Enter on an empty bullet ends the list, Backspace on an empty bullet removes it.
 */
export default function BulletText({ value, defaultValue = '', onValue, onKeyDown, ...rest }: Props) {
  const [inner, setInner] = useState(() => (defaultValue ? bulletize(defaultValue) : ''))
  const text = value !== undefined ? value : inner
  const ref = useRef<HTMLTextAreaElement>(null)
  // React resets a form after its server action runs; follow it so the box empties
  useEffect(() => {
    const form = ref.current?.form
    if (!form || value !== undefined) return
    const reset = () => setInner(defaultValue ? bulletize(defaultValue) : '')
    form.addEventListener('reset', reset)
    return () => form.removeEventListener('reset', reset)
  }, [value, defaultValue])
  const set = (v: string) => {
    if (value === undefined) setInner(v)
    onValue?.(v)
  }

  const keyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    onKeyDown?.(e)
    if (e.defaultPrevented || e.nativeEvent.isComposing) return
    const ta = e.currentTarget
    const { selectionStart: a, selectionEnd: b } = ta
    const lineStart = text.lastIndexOf('\n', a - 1) + 1
    const line = text.slice(lineStart, a)
    const place = (v: string, caret: number) => {
      set(v)
      requestAnimationFrame(() => ta.setSelectionRange(caret, caret))
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (line === B || line === '') {
        // empty bullet: drop it rather than piling up blank entries
        if (line === B) place(text.slice(0, lineStart) + text.slice(b), lineStart)
        return
      }
      const ins = '\n' + B
      place(text.slice(0, a) + ins + text.slice(b), a + ins.length)
    } else if (e.key === 'Backspace' && a === b && line === B) {
      e.preventDefault()
      const cut = lineStart > 0 ? lineStart - 1 : 0
      place(text.slice(0, cut) + text.slice(a), cut)
    }
  }

  return (
    <textarea
      {...rest}
      ref={ref}
      className={`bullet-text ${rest.className || ''}`}
      value={text}
      onKeyDown={keyDown}
      onChange={(e) => {
        let v = e.target.value
        // first character typed into an empty box gets a bullet; pasted lines get one each
        if (!text && v.trim()) v = bulletize(v)
        else if (v.length - text.length > 1 && v.includes('\n')) v = bulletize(v)
        set(v)
      }}
    />
  )
}
