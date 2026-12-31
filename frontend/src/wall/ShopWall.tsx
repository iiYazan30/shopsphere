import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import type { WallReturn } from '../app/usePageTitle'
import { sections, sectionPath, wall, type Rect, type Section } from './sections'
import whole from './images/wall-1774.avif'
import sharp from './images/wall-3548.avif'
import fallback from './images/wall-1774.webp'
import bay1 from './images/bay-1.avif'
import bay2 from './images/bay-2.avif'
import bay3 from './images/bay-3.avif'
import bay4 from './images/bay-4.avif'
import fallback1 from './images/bay-1.webp'
import fallback2 from './images/bay-2.webp'
import fallback3 from './images/bay-3.webp'
import fallback4 from './images/bay-4.webp'
import './wall.css'

const wide = '(min-width: 900px)'
const narrow = '(max-width: 899px)'
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const blank = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22/%3E'
const stageStyle = { '--blur': 'url("data:image/webp;base64,UklGRpYAAABXRUJQVlA4IIoAAAAQBACdASogABAAPu1iqU2ppaQiMAgBMB2JQBYdghlJbaHIwFbP5/X8AAD+PGrzEQziGKFp+NNq+k9dbUzKKrZp+VI76C1CUDMlJ65aCY7eCwZandkQTmcBzUK9Yxu987wq8T+Ed3ckfsDoQEeOQjje2Ac3es8g5gAXkp78MSEDwQ5eEj3MVTSQAAA=")' } as CSSProperties

function placement([x, y, right, bottom]: Rect, [left, top, endX, endY]: Rect, prefix: 'd' | 'p') {
  const width = right - x
  const height = bottom - y
  const areaWidth = endX - left
  const areaHeight = endY - top
  // The light extends 3% past each edge of the shelf.
  const lightWidth = width * 1.06
  const lightHeight = height * 1.06
  return {
    [`--${prefix}x`]: (x - left) / areaWidth * 100 + '%',
    [`--${prefix}y`]: (y - top) / areaHeight * 100 + '%',
    [`--${prefix}w`]: width / areaWidth * 100 + '%',
    [`--${prefix}h`]: height / areaHeight * 100 + '%',
    [`--${prefix}lx`]: (left - x + width * .03) / lightWidth * 100 + '%',
    [`--${prefix}ly`]: (top - y + height * .03) / lightHeight * 100 + '%',
    [`--${prefix}lw`]: areaWidth / lightWidth * 100 + '%',
    [`--${prefix}lh`]: areaHeight / lightHeight * 100 + '%',
  }
}

function position({ zone, label, crop }: Section) {
  const [l, t, r, b] = zone
  return {
    ...placement(zone, [0, 0, wall.width, wall.height], 'd'),
    ...placement(zone, crop, 'p'),
    '--lx': (label[0] - l) / (r - l) * 100 + '%',
    '--ly': (label[1] - t) / (b - t) * 100 + '%',
  } as CSSProperties
}

const bays = [[bay1, fallback1], [bay2, fallback2], [bay3, fallback3], [bay4, fallback4]].map(([avif, webp], index) => {
  const shelves = sections.filter(section => section.bay === index)
  const [l, t, r, b] = shelves[0].crop
  const style = { '--ratio': `${r - l}/${b - t}` } as CSSProperties
  return { avif, webp, style, spots: shelves.map(section => ({ section, style: position(section) })) }
})

function setPhoto(image: HTMLImageElement, property: string) {
  const src = image.currentSrc
  if (!/\.(avif|webp)(?:[?#]|$)/i.test(src)) return false
  image.parentElement?.parentElement?.style.setProperty(property, `url("${src}")`)
  return true
}

let greeted = false

function greet(stage: HTMLElement) {
  if (greeted || reduced() || !window.matchMedia?.(wide).matches) return
  const timers: number[] = []
  const spots = stage.querySelectorAll('.wall-spot')
  spots.forEach((spot, i) => {
    timers.push(window.setTimeout(() => {
      greeted = true
      spot.classList.add('is-waving')
    }, 300 + i * 80))
    timers.push(window.setTimeout(() => spot.classList.remove('is-waving'), 1000 + i * 80))
  })
  return () => {
    timers.forEach(clearTimeout)
    spots.forEach(spot => spot.classList.remove('is-waving'))
  }
}

function headerBottom() {
  return Math.max(0, document.querySelector('.site-header')?.getBoundingClientRect().bottom ?? 0)
}

function camera(stage: HTMLElement, spot: HTMLElement) {
  const base = stage.getBoundingClientRect()
  const box = spot.getBoundingClientRect()
  const top = headerBottom()
  const height = window.innerHeight - top
  const scale = Math.max(1, Math.min(4, window.innerWidth / box.width, height / box.height))
  const x = window.innerWidth / 2 - base.left - (box.left + box.width / 2 - base.left) * scale
  const y = top + height / 2 - base.top - (box.top + box.height / 2 - base.top) * scale
  return `translate(${x}px, ${y}px) scale(${scale})`
}

type ShopWallProps = {
  match?: string
  onOpen?: (slug: string) => void
  returning?: WallReturn
}

export function ShopWall({ match, onOpen, returning }: ShopWallProps) {
  const stage = useRef<HTMLDivElement>(null)
  const walking = useRef<Animation | null>(null)
  const opening = useRef(false)
  const [back] = useState(returning)
  const [loaded, setLoaded] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    if (loaded && !back && stage.current) return greet(stage.current)
  }, [loaded, back])

  async function walk(spot: HTMLElement, reverse: boolean) {
    const element = stage.current
    if (!element) return false
    const container = element.closest('.shop-wall')
    const frames = [
      { transform: 'none', opacity: 1 },
      { offset: reverse ? .2 : .8, opacity: 1 },
      { transform: camera(element, spot), opacity: 0 },
    ]
    const animation = element.animate(reverse ? frames.reverse() : frames, {
      duration: 620,
      easing: reverse ? 'cubic-bezier(.3,0,.2,1)' : 'cubic-bezier(.5,0,.15,1)',
      fill: 'both',
    })
    walking.current = animation
    container?.classList.add('is-walking')
    function stop() {
      if (walking.current !== animation) return
      walking.current = null
      container?.classList.remove('is-walking')
      animation.cancel()
    }
    try {
      await animation.finished
    } catch {
      stop()
      return false
    }
    if (walking.current !== animation) return false
    // After opening, the last frame stays until the category page replaces the wall: otherwise the wall flashes back.
    if (reverse) stop()
    return true
  }

  useLayoutEffect(() => {
    const element = stage.current!
    const spot = back && element.querySelector<HTMLAnchorElement>(`[data-slug="${back.slug}"]`)
    if (back && spot) {
      window.scrollTo(0, back.scroll)
      const box = spot.getBoundingClientRect()
      if (window.matchMedia?.(narrow).matches && (box.top < headerBottom() || box.bottom > window.innerHeight)) {
        spot.scrollIntoView?.({ block: 'center' })
      }
      spot.focus({ preventScroll: true })
      if (typeof element.animate === 'function' && !reduced()) void walk(spot, true)
    }
    return () => {
      walking.current?.cancel()
      walking.current = null
      element.closest('.shop-wall')?.classList.remove('is-walking')
    }
  }, [back])

  async function open(event: MouseEvent<HTMLAnchorElement>, section: Section) {
    if (event.button !== 0 || event.ctrlKey || event.shiftKey || event.metaKey || event.altKey ||
        event.currentTarget.target || event.defaultPrevented) return
    event.preventDefault()
    if (opening.current) return
    opening.current = true
    walking.current?.cancel()   // still stepping back from the last shelf
    if (typeof stage.current?.animate === 'function' && !reduced()) {
      const finished = await walk(event.currentTarget, false)
      if (!finished || !stage.current) {
        opening.current = false
        return
      }
    }
    onOpen?.(section.slug)
    void navigate(sectionPath(section.name))
  }

  return (
    <div className="wall-stage" ref={stage} style={stageStyle}>
      <picture className="wall-whole">
        <source media={wide} type="image/avif" srcSet={`${whole} 1774w, ${sharp} 3548w`} sizes="100vw" />
        <source media={wide} srcSet={fallback} />
        <img src={blank} alt="" fetchPriority="high" onLoad={event => {
          if (setPhoto(event.currentTarget, '--photo-wide')) setLoaded(true)
        }} />
      </picture>
      <div className="wall-dim" aria-hidden="true" />
      {bays.map(({ avif, webp, style, spots }, i) => (
        <div className="wall-bay" data-bay={i + 1} key={avif} style={style}>
          <picture>
            <source media={narrow} type="image/avif" srcSet={avif} />
            <source media={narrow} srcSet={webp} />
            <img src={blank} alt="" decoding="async" loading={i ? 'lazy' : undefined} fetchPriority={i ? undefined : 'high'}
              onLoad={event => setPhoto(event.currentTarget, '--photo-bay')} />
          </picture>
          {spots.map(({ section, style }) => (
            <Link key={section.slug} data-slug={section.slug} to={sectionPath(section.name)} style={style}
              className={match === section.slug ? 'wall-spot is-match' : 'wall-spot'}
              onClick={event => void open(event, section)}>
              <span className="wall-light" aria-hidden="true" />
              <span className="wall-label">{section.name}</span>
            </Link>
          ))}
        </div>
      ))}
    </div>
  )
}
