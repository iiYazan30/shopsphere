export interface ProblemDetail {
  type?: string
  title?: string
  status?: number
  detail?: string
  instance?: string
  [extension: string]: unknown
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly problem: ProblemDetail | undefined,
  ) {
    super(problem?.detail ?? problem?.title ?? `HTTP ${status}`)
    this.name = 'ApiError'
  }
}

export async function apiFetch<T>(
  path: `/${string}`,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(`/api${path}`, init)

  if (!response.ok) {
    const body: unknown = await response.json().catch(() => undefined)
    const problem = body && typeof body === 'object' && !Array.isArray(body)
      ? body as ProblemDetail
      : undefined

    throw new ApiError(response.status, problem)
  }

  return response.json() as Promise<T>
}
