import { Link } from 'react-router'
import { ApiError } from '../api/client'
import { usePageTitle } from '../app/usePageTitle'

export function LoadingState({ label }: { label: string }) {
  return (
    <div className="loading-state" role="status">
      <span className="visually-hidden">{label}</span>
      <div className="loading-line" aria-hidden="true" />
      <div className="loading-line loading-line-short" aria-hidden="true" />
    </div>
  )
}

/** Empty shelves that keep the place of the products to come. */
export function LoadingShelves({ label = 'Loading products', count = 24 }: { label?: string; count?: number }) {
  return (
    <div className="loading-state product-grid" role="status">
      <span className="visually-hidden">{label}</span>
      {Array.from({ length: count }, (_, index) => (
        <div className="product-card" key={index} aria-hidden="true">
          <span className="shelf" />
          <div className="loading-line" />
          <div className="loading-line loading-line-short" />
        </div>
      ))}
    </div>
  )
}

type EmptyStateProps = { message: string; actionLabel: string; onAction: () => void }

export function EmptyState({ message, actionLabel, onAction }: EmptyStateProps) {
  return (
    <div className="content-state empty-shelf">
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
    <div className="content-state empty-shelf">
      <h1>Page not found</h1>
      <p>This shelf is empty. The address may be old or mistyped.</p>
      <div className="content-actions">
        <Link className="button" to="/products">Browse products</Link>
        <Link className="button button-outline" to="/">Go to the shop wall</Link>
      </div>
    </div>
  )
}

export function LoadError({ error, detail, onRetry }: { error: unknown; detail: string; onRetry: () => void }) {
  return error instanceof ApiError && error.status === 404
    ? <NotFound />
    : <ErrorState detail={detail} onRetry={onRetry} />
}
