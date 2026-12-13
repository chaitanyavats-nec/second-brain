import { DB, FoodLog, Place } from './types'

export function placeOptions(db: DB) {
  return [...db.places].sort((a, b) => a.name.localeCompare(b.name)).map((p) => ({ id: p.id, label: p.area ? `${p.name}, ${p.area}` : p.name }))
}

export function placeStats(db: DB, p: Place) {
  const logs = db.food.filter((f) => f.placeId === p.id)
  const rated = logs.filter((f) => f.rating)
  const avg = rated.length ? rated.reduce((a, f) => a + (f.rating || 0), 0) / rated.length : 0
  const last = logs.map((f) => f.date).sort().at(-1)
  const favourites = logs.filter((f) => f.again === 'yes' || (f.rating || 0) >= 4)
  const avoid = logs.filter((f) => f.again === 'no' || (f.rating && f.rating <= 2))
  return { logs, avg, last, favourites, avoid }
}

export const PLACE_ICON: Record<Place['kind'], string> = {
  restaurant: 'tools-kitchen-2',
  cafe: 'coffee',
  street: 'building-store',
  bar: 'glass-full',
  bakery: 'bread',
  home: 'home',
  other: 'map-pin',
}

export function foodLine(db: DB, f: FoodLog) {
  const place = db.places.find((p) => p.id === f.placeId)
  const bits = [f.rating ? `${'★'.repeat(f.rating)}` : '', f.again === 'yes' ? 'order again' : f.again === 'no' ? 'skip next time' : '']
  return `- ${f.dish}${place ? ` at ${place.name}` : ''}${bits.filter(Boolean).length ? ` (${bits.filter(Boolean).join(', ')})` : ''}`
}
