import { useMemo } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../api/client'
import { usePageTitle } from '../app/usePageTitle'
import { Stitched } from '../theme/Stitched.jsx'
import { productTileBorder } from '../theme/stitch.js'

export function LoadingState({ label = 'Loading products', productId = 0 }: { label?: string; productId?: number }) {
  const art = useMemo(() => productTileBorder(productId), [productId])

  return (
    <div className="loading-state" role="status">
      <span className="visually-hidden">{label}</span>
      <Stitched art={art} className="product-art" />
      <div className="loading-line" aria-hidden="true" />
      <div className="loading-line loading-line-short" aria-hidden="true" />
    </div>
  )
}

type EmptyStateProps = { message: string; actionLabel: string; onAction: () => void }

export function EmptyState({ message, actionLabel, onAction }: EmptyStateProps) {
  return (
    <div className="content-state">
      <p role="status">{message}</p>
      <button className="button" type="button" onClick={onAction}>{actionLabel}</button>
    </div>
  )
}

type ErrorStateProps = { title?: string; detail: string; onRetry?: () => void }

export function ErrorState({ title, detail, onRetry }: ErrorStateProps) {
  return (
    <div className="content-state">
      <div role="alert">
        {title && <h2>{title}</h2>}
        <p>{detail}</p>
      </div>
      {onRetry && <button className="button" type="button" onClick={onRetry}>Try again</button>}
    </div>
  )
}

export function NotFound() {
  usePageTitle('Page not found')
  return (
    <div className="content-state">
      <h1>Page not found</h1>
      <Link className="button" to="/products">Browse products</Link>
    </div>
  )
}

export function LoadError({ error, detail, onRetry }: { error: unknown; detail: string; onRetry: () => void }) {
  return error instanceof ApiError && error.status === 404
    ? <NotFound />
    : <ErrorState detail={detail} onRetry={onRetry} />
}
