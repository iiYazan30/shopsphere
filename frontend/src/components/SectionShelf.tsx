import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { firstPhoto } from '../photos/photos'
import { ProductPhoto } from './ProductPhoto'

type Section = { name: string; to: string; type: string; note?: ReactNode }

/** A small shelf that leads to other shelves: one product stands for each category or type. */
export function SectionShelf({ label, sections }: { label: string; sections: Section[] }) {
  return (
    <nav className="section-shelf" aria-label={label}>
      {sections.map(({ name, to, type, note }) => (
        <Link key={name} to={to}>
          <ProductPhoto photo={firstPhoto(type)} />
          <span className="section-name">{name}</span>
          {note && <span className="section-note number">{note}</span>}
        </Link>
      ))}
    </nav>
  )
}
