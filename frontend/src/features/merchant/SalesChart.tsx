import { useRef, useState } from 'react'
import { money } from '../../money'
import type { Dashboard } from './merchantApi'

const dayFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' })

export function SalesChart({ days, currency }: { days: Dashboard['days']; currency: string }) {
  const [selected, setSelected] = useState(0)
  const [focused, setFocused] = useState<number>()
  const [hovered, setHovered] = useState<number>()
  const columns = useRef<(SVGGElement | null)[]>([])
  const peak = Math.max(...days.map(day => day.revenue))
  const names = days.map(day => {
    const date = new Date(`${day.date}T00:00:00Z`)
    return { label: `${dayFormat.format(date)}: ${money(day.revenue, currency)}`, weekend: [5, 6].includes(date.getUTCDay()) }
  })
  const active = hovered ?? focused

  return <figure className="sales-chart">
    <svg viewBox="0 0 119 31" role="group" aria-label="Daily sales">
      {days.map((day, index) => <g key={day.date} ref={node => { columns.current[index] = node }}
        role="img" aria-label={names[index].label} tabIndex={selected === index ? 0 : -1}
        onFocus={() => { setFocused(index); setSelected(index) }} onBlur={() => setFocused(undefined)}
        onMouseEnter={() => setHovered(index)} onMouseLeave={() => setHovered(undefined)}
        onKeyDown={event => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
          event.preventDefault()
          const step = event.key === 'ArrowRight' ? 1 : -1
          columns.current[Math.max(0, Math.min(days.length - 1, index + step))]?.focus()
        }}>
        <rect className="sales-hit" x={index * 4} y="0" width="3" height="31" fill="transparent" />
        <rect className={names[index].weekend ? 'sales-bar is-weekend' : 'sales-bar'} x={index * 4} width="3"
          y={31 - 31 * day.revenue / peak} height={31 * day.revenue / peak} />
      </g>)}
    </svg>
    <figcaption>
      <p className="sales-value">{active === undefined ? '' : names[active].label}</p>
      <span>Tallest bar: {money(peak, currency)}</span>
      <span className="sales-legend is-weekend">Friday and Saturday</span>
      <span className="sales-legend">Other days</span>
    </figcaption>
  </figure>
}
