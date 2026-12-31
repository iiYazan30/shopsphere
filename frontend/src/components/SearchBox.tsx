import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { apiFetch } from '../api/client'
import type { Product } from '../api/types'
import { firstPhoto, photoUrl } from '../photos/photos'
import { findOnWall } from '../wall/sections'
import { localSuggestions, storeSuggestions, type Suggestion } from './suggestions'

export type SearchBoxProps = {
  match?: ReturnType<typeof findOnWall>
  onMatch?: (match: ReturnType<typeof findOnWall>) => void
}

type Answer = { items: Product[]; total: number }

export function SearchBox(props: SearchBoxProps) {
  const { pathname, search } = useLocation()
  const query = pathname === '/search' ? new URLSearchParams(search).get('q') ?? '' : ''
  return <SearchField key={pathname + query} {...props} query={query} onMatch={pathname === '/' ? props.onMatch : undefined} />
}

function SearchField({ onMatch, query }: SearchBoxProps & { query: string }) {
  const navigate = useNavigate()
  const [value, setValue] = useState(query)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState('')
  const [answer, setAnswer] = useState<Answer | null>()
  const input = useRef<HTMLInputElement>(null)
  const id = useId()
  const text = value.trim()
  const params = new URLSearchParams(text ? { q: text } : {})
  const all = text ? `/search?${params}` : '/search'
  const { products, categories } = localSuggestions(text)
  const stores = storeSuggestions(text, answer?.items ?? [])
  const options = [...products, ...categories, ...stores]
  const empty = answer?.total === 0 && !options.length
  const message = `No products match “${text}”. Check the spelling, or browse the shop.`
  const count = answer ? (answer.total === 1 ? '1 result' : `${answer.total.toLocaleString('en')} results`)
    : text.length >= 2 && answer === undefined ? 'Searching…' : ''
  const last = empty ? { name: 'Browse all products', to: '/products' }
    : { name: `Search all products for “${text}”`, to: all }
  const choices = [...options, last]
  // The last row keeps its selection when "Search all" turns into "Browse all".
  const index = active === 'last' ? options.length : options.findIndex(item => item.to === active)
  const activeId = index >= 0 ? `${id}-${index}` : undefined

  const wallText = options[index]?.category ?? text
  useEffect(() => {
    onMatch?.(wallText ? findOnWall(wallText) : null)
  }, [onMatch, wallText])

  useEffect(() => {
    if (!open || text.length < 2) return
    const controller = new AbortController()
    const { signal } = controller
    const timer = setTimeout(async () => {
      try {
        const data = await apiFetch<Answer>(`/search?${new URLSearchParams({ q: text, limit: '8' })}`, { signal })
        if (!signal.aborted) setAnswer(data)
      } catch {
        if (!signal.aborted) setAnswer(null)
      }
    }, 180)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [open, text])

  useEffect(() => {
    if (!open) return
    function outside(event: Event) {
      if (!input.current?.form?.contains(event.target as Node)) close()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('click', outside)
    document.addEventListener('focusin', outside)
    // A phone's keyboard covers the page without making it smaller, so the list follows the part that can be seen.
    const view = window.visualViewport
    const fit = () => input.current?.form?.style.setProperty('--visible', `${view?.height}px`)
    if (view) fit()
    view?.addEventListener('resize', fit)
    return () => {
      view?.removeEventListener('resize', fit)
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('click', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [open])

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView?.({ block: 'nearest' })
  }, [activeId])

  function close() {
    setOpen(false)
    setActive('')
    setAnswer(undefined)
  }

  function type(next: string) {
    setValue(next)
    setOpen(!!next.trim())
    setActive('')
    if (next.trim() !== text) setAnswer(undefined)
  }

  function go(to: string) {
    close()
    setValue(to === all ? text : query)
    void navigate(to)
  }

  function keyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        if (!text) return
        event.preventDefault()
        setOpen(true)
        const previous = index <= 0 ? choices.length - 1 : index - 1
        const next = event.key === 'ArrowDown' ? (index + 1) % choices.length : previous
        const option = choices[next]
        setActive(option === last ? 'last' : option.to)
        break
      }
      case 'Home':
      case 'End':
      case 'ArrowLeft':
      case 'ArrowRight':
        if (!active) return
        setActive('')
        break
      case 'Enter':
        event.preventDefault()
        go(choices[index]?.to ?? all)
        break
      case 'Escape':
        event.preventDefault()
        if (open) close()
        else type('')
        break
      case 'Tab':
        close()
    }
  }

  function group(title: string, items: Suggestion[]) {
    if (!items.length) return null
    const titleId = `${id}-${title}`
    return (
      <div role="group" aria-labelledby={titleId}>
        <p className="suggest-title" id={titleId} role="presentation">{title}</p>
        {items.map(item => {
          const { name, start, end, to } = item
          const photo = item.photo && firstPhoto(item.photo)
          return (
            <div key={to} role="option" aria-label={`${name} ${item.note}`} id={`${id}-${options.indexOf(item)}`} aria-selected={active === to}
              className="suggest-option" onPointerDown={event => event.preventDefault()} onClick={() => go(to)}>
              {photo ? <span className="suggest-photo"><img src={photoUrl(photo)} alt="" width={48} height={48} /></span>
                : <span className={`suggest-photo ${item.category ? 'is-category' : 'is-store'}`} aria-hidden="true" />}
              <span className="suggest-text">
                {start > 0 && <b>{name.slice(0, start)}</b>}
                <span className="suggest-typed">{name.slice(start, end)}</span>
                {end < name.length && <b>{name.slice(end)}</b>}
              </span>
              <span className="suggest-note">{item.note}</span>
            </div>
          )
        })}
      </div>
    )
  }

  return (
    <form className="site-search" role="search" aria-label="Product search" onSubmit={event => {
      event.preventDefault()
      go(all)
    }}>
      <input ref={input} className="field" type="search" role="combobox" name="q" aria-label="Search products"
        aria-autocomplete="list" aria-expanded={open} aria-controls={open ? id : undefined} aria-activedescendant={activeId}
        autoComplete="off" enterKeyHint="search" placeholder="Search for a mug, boots or honey" maxLength={100}
        value={value} onChange={event => type(event.target.value)} onKeyDown={keyDown}
        onClick={() => {
          setActive('')
          setOpen(!!text)
        }} />
      <button className="search-submit" type="submit" aria-label="Search the shop"><span className="icon-search" aria-hidden="true" /></button>
      {open && (
        <div className="suggest">
          {empty && <p className="suggest-empty">{message}</p>}
          <div role="listbox" id={id} aria-label="Suggestions">
            {group('Products', products)}
            {group('Categories', categories)}
            {group('Stores', stores)}
            <div role="option" id={`${id}-${options.length}`} aria-selected={active === 'last'}
              className="suggest-option suggest-all" onPointerDown={event => event.preventDefault()} onClick={() => go(last.to)}>
              <span className="suggest-text">{last.name}</span>
              {!empty && <span className="suggest-note">{count}</span>}
            </div>
          </div>
          <p className="visually-hidden" role="status">
            {empty ? message : choices.length === 1 ? '1 suggestion' : `${choices.length} suggestions`}
          </p>
        </div>
      )}
    </form>
  )
}
