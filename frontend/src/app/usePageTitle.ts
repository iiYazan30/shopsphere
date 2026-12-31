import { useEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router'

export function usePageTitle(name: string) {
  useEffect(() => {
    document.title = `${name} · ShopSphere`
  }, [name])
}

export type WallReturn = { key: string; slug: string; scroll: number }
let opened: WallReturn | undefined

export function rememberShelf(key: string, slug: string) {
  opened = { key, slug, scroll: window.scrollY }
}

export function usePageFocus() {
  const { pathname, key } = useLocation()
  const action = useNavigationType()
  const lastPath = useRef(pathname)
  const returning = lastPath.current !== pathname && pathname === '/' && action === 'POP' && opened?.key === key ? opened : undefined
  const main = useRef<HTMLElement>(null)

  useEffect(() => {
    if (lastPath.current === pathname) return
    lastPath.current = pathname
    if (pathname === '/') opened = undefined
    if (returning) return
    window.scrollTo(0, 0)
    main.current?.focus({ preventScroll: true })
  }, [pathname, key, returning])

  return { main, returning }
}
