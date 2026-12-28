import { useEffect, useState } from 'react'
import { apiFetch } from '../../api/client'

const messages = {
  loading: 'Checking backend connection…',
  connected: 'Backend is available.',
  unavailable: 'Backend is unavailable.',
}

export function HomePage() {
  const [status, setStatus] = useState<keyof typeof messages>('loading')

  useEffect(() => {
    const controller = new AbortController()

    void apiFetch<unknown>('/ping', { signal: controller.signal }).then(
      () => {
        if (!controller.signal.aborted) setStatus('connected')
      },
      () => {
        if (!controller.signal.aborted) setStatus('unavailable')
      },
    )

    return () => controller.abort()
  }, [])

  return (
    <>
      <h1>ShopSphere</h1>
      <p role="status">{messages[status]}</p>
    </>
  )
}
