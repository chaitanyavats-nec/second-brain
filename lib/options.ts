import { DB } from './types'

/** Groups and trips for pickers, subgroups labelled "Parent › Child". */
export function groupOptions(db: DB) {
  return db.projects
    .filter((p) => !p.archived)
    .map((p) => {
      const parent = p.parentId ? db.projects.find((x) => x.id === p.parentId) : undefined
      return { id: p.id, label: parent ? `${parent.name} › ${p.name}` : p.name, trip: p.kind === 'trip' }
    })
    .sort((a, b) => Number(b.trip) - Number(a.trip) || a.label.localeCompare(b.label))
}

export function personOptions(db: DB) {
  return [...db.people].sort((a, b) => a.name.localeCompare(b.name)).map((p) => ({ id: p.id, label: p.name }))
}
