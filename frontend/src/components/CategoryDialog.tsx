import { useRef, useState, type MouseEvent } from 'react'
import { createPortal } from 'react-dom'
import { Link, NavLink } from 'react-router'
import type { Category } from '../api/types'
import { useLoad } from '../api/useLoad'
import { typesOf } from '../photos/photos'
import wall from '../wall/images/wall-1774.avif'
import { sectionPath } from '../wall/sections'
import { TypeThumb } from './ProductThumb'
import { EmptyState, ErrorState, LoadingState } from './States'

export function CategoryDialog() {
  const trigger = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const [requested, setRequested] = useState(false)
  const categories = useLoad<Category[]>(requested ? '/categories' : null)

  function open() {
    setRequested(true)
    dialog.current?.showModal()
  }

  function dismiss() {
    dialog.current?.close()
    trigger.current?.focus({ preventScroll: true })
  }

  function handleClick(event: MouseEvent<HTMLDialogElement>) {
    const element = event.currentTarget
    if ((event.target as Element).closest('a')) {
      element.close()
      return
    }
    if (event.target !== element) return
    // Native backdrop clicks target the dialog itself, as do clicks on its padding.
    const { left, top, right, bottom } = element.getBoundingClientRect()
    if (event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom) {
      dismiss()
    }
  }

  return (
    <>
      <button ref={trigger} className="button button-outline open-categories" type="button" aria-haspopup="dialog" onClick={open}>
        All categories
      </button>
      {createPortal(
        <dialog ref={dialog} className="category-dialog" aria-labelledby="categories-title"
          onClick={handleClick} onCancel={event => {
            event.preventDefault()
            dismiss()
          }}>
          <div className="category-dialog-head">
            <h2 id="categories-title">All categories</h2>
            <button className="icon-button" type="button" aria-label="Close" onClick={dismiss}><span className="icon-close" aria-hidden="true" /></button>
          </div>
          <NavLink className="category-dialog-wall" to="/" end>
            <img src={wall} alt="" loading="lazy" />
            <span>Shop wall <span>The front page, with every section on its shelf</span></span>
          </NavLink>
          {categories.loading && <LoadingState label="Loading categories" />}
          {!!categories.error && <ErrorState detail="We could not load categories." onRetry={categories.reload} />}
          {categories.data && (categories.data.length ? (
            <ul>
              {categories.data.map(({ name, products }) => (
                <li key={name}>
                  <Link to={sectionPath(name)}>
                    {typesOf[name] ? <TypeThumb type={typesOf[name][0]} /> : <span />}
                    <span>{name} <span className="number">{products.toLocaleString('en')} {products === 1 ? 'product' : 'products'}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <EmptyState message="There are no categories to show." actionLabel="Check again" onAction={categories.reload} />)}
          <div className="category-dialog-more">
            <Link to="/products">All products</Link>
            <Link to="/stores">All stores</Link>
          </div>
        </dialog>, document.body,
      )}
    </>
  )
}
