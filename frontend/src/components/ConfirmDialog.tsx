import { useId, useLayoutEffect, useRef } from 'react'

export function ConfirmDialog({ message, confirmLabel, cancelLabel = 'Keep unchanged', danger, onAnswer }: {
  message?: string
  confirmLabel: string
  cancelLabel?: string
  /** The step takes something away: its button is red. */
  danger?: boolean
  onAnswer: (confirmed: boolean) => void
}) {
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)

  useLayoutEffect(() => {
    const element = dialog.current
    if (!message || !element) return
    const trigger = document.activeElement
    element.showModal()
    cancel.current?.focus()
    return () => {
      element.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
    }
  }, [message])

  return <dialog ref={dialog} className="confirm-dialog" aria-labelledby={id}
    onCancel={event => { event.preventDefault(); onAnswer(false) }}>
    <p id={id}>{message}</p>
    <div className="dialog-actions">
      <button className={danger ? 'button button-danger' : 'button'} type="button" onClick={() => onAnswer(true)}>{confirmLabel}</button>
      <button className="button button-outline" type="button" ref={cancel} onClick={() => onAnswer(false)}>{cancelLabel}</button>
    </div>
  </dialog>
}
