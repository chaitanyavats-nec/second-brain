import Link from 'next/link'
import { prettyDate } from '@/lib/dates'
import type { FoodLog } from '@/lib/types'
import { Icon } from './ui'

export default function FoodRow({ x, place, placeId, today }: { x: FoodLog; place: string; placeId?: string; today: string }) {
  return (
    <div className="item" style={{ alignItems: 'flex-start' }}>
      <span className={`food-again ${x.again || ''}`} aria-hidden="true">
        <Icon name={x.again === 'yes' ? 'heart' : x.again === 'no' ? 'thumb-down' : 'tools-kitchen-2'} />
      </span>
      <div className="title">
        <div className="truncate">{x.dish}</div>
        <div className="small muted truncate">
          {place && placeId ? <Link href={`/food/place/${placeId}`}>{place}</Link> : null}
          {place ? ' · ' : ''}
          {x.date === today ? 'Today' : prettyDate(x.date, false)}
          {x.price ? ` · ₹${x.price}` : ''}
        </div>
        {x.notes && <div className="small" style={{ marginTop: 2 }}>{x.notes}</div>}
      </div>
      {x.rating && <span className="tag neutral">★ {x.rating}</span>}
    </div>
  )
}
