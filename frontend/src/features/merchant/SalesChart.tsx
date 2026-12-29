import { useRef, useState } from 'react'
import { money } from '../../money'
import { salesColumns, threads } from '../../theme/stitch.js'
import type { Dashboard } from './merchantApi'

const dayFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' })

export function salesUnit(values: number[]) {
  const peak = Math.max(0, ...values)
  if (peak === 0) return 1
  // salesColumns rounds to the nearest stitch, so 30.5 is the first height that does not fit.
  const exponent = Math.floor(Math.log10(peak / 30.5))
  for (const step of [1, 2, 5]) {
    const unit = Number(`${step}e${exponent}`)
    if (Math.round(peak / unit) <= 30) return unit
  }
  return Number(`1e${exponent + 1}`)
}

export function SalesChart({ days, currency }: { days: Dashboard['days']; currency: string }) {
  const [selected, setSelected] = useState(0)
  const [focused, setFocused] = useState<number>()
  const [hovered, setHovered] = useState<number>()
  const columns = useRef<(SVGGElement | null)[]>([])
  const values = days.map(day => day.revenue)
  const unit = salesUnit(values)
  const paths = salesColumns(values, unit, 31)
  const names = days.map(day => {
    const date = new Date(`${day.date}T00:00:00Z`)
    return { label: `${dayFormat.format(date)}: ${money(day.revenue, currency)}`, weekend: [5, 6].includes(date.getUTCDay()) }
  })
  const unitLabel = new Intl.NumberFormat('en', { style: 'currency', currency, minimumFractionDigits: 0, maximumFractionDigits: 20 }).format(unit)
  const active = hovered ?? focused

  return <figure className="sales-chart">
    <svg viewBox="0 0 119 31" role="group" aria-label="Daily sales">
      {paths.map((path, index) => <g key={days[index].date} ref={node => { columns.current[index] = node }}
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
        <path fill={`url(#st-${names[index].weekend ? 'rose' : 'linen'})`} d={path} />
      </g>)}
    </svg>
    <figcaption>
      <p className="sales-value">{active === undefined ? '' : names[active].label}</p>
      <span>Each stitch is {unitLabel}</span>
      <span className="sales-legend" style={{ color: threads.rose }}>Friday and Saturday</span>
      <span className="sales-legend" style={{ color: threads.linen }}>Other days</span>
    </figcaption>
  </figure>
}
