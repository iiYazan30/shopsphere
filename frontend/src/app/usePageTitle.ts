import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router'

export function usePageTitle(name: string) {
  useEffect(() => {
    document.title = `${name} · ShopSphere`
  }, [name])
}

export function usePageFocus() {
  const { pathname } = useLocation()
  const lastPath = useRef(pathname)
  const main = useRef<HTMLElement>(null)

  useEffect(() => {
    if (lastPath.current === pathname) return
    lastPath.current = pathname
    window.scrollTo(0, 0)
    main.current?.focus({ preventScroll: true })
  }, [pathname])

  return main
}
