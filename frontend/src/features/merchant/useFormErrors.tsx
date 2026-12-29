import { useEffect, useId, useRef, useState } from 'react'
import { ApiError } from '../../api/client'

export function useFormErrors() {
  const form = useRef<HTMLFormElement>(null)
  const id = useId()
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [detail, setDetail] = useState('')

  useEffect(() => {
    if (Object.keys(errors).length) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [errors])

  function field(name: string) {
    return {
      name,
      id: `${id}-${name}`,
      'aria-invalid': errors[name] ? true : undefined,
      'aria-describedby': errors[name] ? `${id}-${name}-error` : undefined,
    }
  }

  function message(name: string) {
    return errors[name] && <p className="problem" id={`${id}-${name}-error`}>{errors[name]}</p>
  }

  function clear() {
    setErrors({})
    setDetail('')
  }

  function report(failure: unknown) {
    setDetail(failure instanceof Error ? failure.message : 'We could not submit the form.')
    if (failure instanceof ApiError) setErrors(failure.problem?.errors ?? {})
  }

  return { form, field, message, clear, report, setErrors, alert: detail && <p role="alert" className="problem">{detail}</p> }
}
