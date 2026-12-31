import { useEffect } from 'react'
import { useLocation, useOutletContext } from 'react-router'
import { rememberShelf, usePageTitle, type WallReturn } from '../../app/usePageTitle'
import { ShopWall } from '../../wall/ShopWall'

export function HomePage() {
  usePageTitle('Home')
  const { key } = useLocation()
  const { match, returning } = useOutletContext<{ match?: string; returning?: WallReturn }>()

  // The wall puts the scroll back itself, together with the focus on the opened shelf.
  useEffect(() => {
    const previous = history.scrollRestoration
    history.scrollRestoration = 'manual'
    return () => { history.scrollRestoration = previous }
  }, [])

  return (
    <section className="shop-wall" aria-labelledby="wall-title">
      <div className="wall-intro">
        <h1 id="wall-title">What are you looking for?</h1>
        <p>Choose any shelf to open its section.</p>
      </div>
      <ShopWall match={match} returning={returning} onOpen={slug => rememberShelf(key, slug)} />
    </section>
  )
}
