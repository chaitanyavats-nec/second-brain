'use client'

import { toggleTaskNoteLine } from '@/app/actions'
import { NoteView } from './Notes'

export default function TaskNotes({ id, text }: { id: string; text: string }) {
  return <NoteView text={text} onToggleLine={(line, done) => toggleTaskNoteLine(id, line, done)} />
}
