'use client'

import BulletText from '@/components/BulletText'
import { useEffect, useState, useTransition } from 'react'
import { createPortal } from 'react-dom'
import { deleteTaskById, getTaskForEdit, restoreTask, saveTaskSheet } from '@/app/actions'
import { taskGroupIds, taskLinks, type Task } from '@/lib/types'
import { toast } from '@/lib/toast'
import { GroupPicker, PersonPicker, type Option } from './Pickers'
import { NoteEditor } from './Notes'
import { DateInput } from './TaskControls'

type Loaded = { task: Task; groups: Option[]; people: Option[] }

/** Bottom sheet with every task field. Opened from any task row, on any screen. */
function TaskSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const [data, setData] = useState<Loaded | null>(null)
  const [missing, setMissing] = useState(false)
  const [saving, start] = useTransition()

  useEffect(() => {
    let live = true
    getTaskForEdit(id).then((d) => {
      if (!live) return
      if (d) setData(d)
      else setMissing(true)
    })
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    document.body.classList.add('sheet-open')
    return () => {
      live = false
      window.removeEventListener('keydown', onKey)
      document.body.classList.remove('sheet-open')
    }
  }, [id, onClose])

  const t = data?.task
  return createPortal(
    <div className="sheet-scrim" onClick={onClose}>
      <div className="sheet tall" role="dialog" aria-modal="true" aria-label="Edit task" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grip" aria-hidden="true" />
        <div className="row">
          <b className="grow">Edit task</b>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <i className="ti ti-x" aria-hidden="true" />
          </button>
        </div>
        {missing && <div className="empty">This task was deleted.</div>}
        {!t && !missing && (
          <div className="stack">
            <div className="sk" style={{ height: 44 }} />
            <div className="sk" style={{ height: 44 }} />
            <div className="sk" style={{ height: 90 }} />
          </div>
        )}
        {t && data && (
          <form
            className="form-grid sheet-body"
            action={(form) =>
              start(async () => {
                await saveTaskSheet(form)
                toast({ text: 'Task saved' })
                onClose()
              })
            }
          >
            <input type="hidden" name="id" value={t.id} />
            <input type="hidden" name="reminderField" value="1" />
            <input type="hidden" name="pinnedField" value="1" />
            <label className="field full">
              Title
              <input type="text" name="title" defaultValue={t.title} required />
            </label>
            <label className="field">
              Due
              <DateInput name="due" defaultValue={t.due || ''} label="Due" />
            </label>
            <label className="field">
              Plan for
              <DateInput name="planned" defaultValue={t.planned || ''} label="Plan for" />
            </label>
            <label className="field">
              Time
              <input type="time" name="time" defaultValue={t.time || ''} />
            </label>
            <label className="field">
              Area
              <select name="area" defaultValue={t.area}>
                <option value="personal">Personal</option>
                <option value="work">Work</option>
              </select>
            </label>
            <div className="full row wrap" style={{ gap: 16 }}>
              <label className="row small">
                <input type="checkbox" name="reminder" defaultChecked={Boolean(t.reminder)} /> Remind me at the time
              </label>
              <label className="row small">
                <input type="checkbox" name="pinned" defaultChecked={Boolean(t.pinned)} /> Starred
              </label>
            </div>
            <label className="field full">
              Waiting on
              <input type="text" name="waitingOn" defaultValue={t.waitingOn || ''} placeholder="Nobody" />
            </label>
            <div className="field full">
              Groups
              <GroupPicker options={data.groups} selected={taskGroupIds(t)} />
            </div>
            <label className="field full">
              For someone
              <PersonPicker options={data.people} defaultValue={t.personId || ''} />
            </label>
            <label className="field full">
              Links, one per line
              <BulletText name="links" defaultValue={taskLinks(t).join('\n')} rows={2} inputMode="url" placeholder="One link per line" />
            </label>
            <div className="field full">
              Notes
              <NoteEditor name="notes" defaultValue={t.notes || ''} rows={3} />
            </div>
            <div className="full row sheet-actions">
              <button
                type="button"
                className="btn ghost danger"
                onClick={() =>
                  start(async () => {
                    const removed = await deleteTaskById(t.id)
                    onClose()
                    if (removed) toast({ text: `Deleted: ${removed.title}`, undo: () => restoreTask(removed) })
                  })
                }
              >
                Delete
              </button>
              <button className="btn primary grow" disabled={saving}>
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body,
  )
}

/** The tappable title area of a task row. Tapping opens the edit sheet. */
export function TaskOpen({ id, children }: { id: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        className="title task-open"
        onClick={(e) => {
          // Links inside the row keep working.
          if ((e.target as HTMLElement).closest('a')) return
          e.preventDefault()
          e.stopPropagation()
          setOpen(true)
        }}
        aria-label="Edit task"
      >
        {children}
      </button>
      {open && <TaskSheet id={id} onClose={() => setOpen(false)} />}
    </>
  )
}
