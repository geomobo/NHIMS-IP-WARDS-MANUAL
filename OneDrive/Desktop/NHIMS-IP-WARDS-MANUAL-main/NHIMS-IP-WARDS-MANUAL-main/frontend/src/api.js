export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

export async function api(path, { body, method = 'GET', signal } = {}) {
  const headers = { Accept: 'application/json' }
  if (method !== 'GET') {
    headers['Content-Type'] = 'application/json'
    const token = document.cookie.split('; ').find((cookie) => cookie.startsWith('XSRF-TOKEN='))
    if (token) headers['X-XSRF-TOKEN'] = decodeURIComponent(token.slice('XSRF-TOKEN='.length))
  }

  let response
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      credentials: 'same-origin',
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    })
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new ApiError('The IP/Wards service could not be reached. Try again.', 0)
  }

  if (response.status === 204) return null
  const data = await response.json().catch(() => null)
  if (!response.ok || data === null) {
    const fieldError = Object.values(data?.errors ?? {}).flat()[0]
    const message = response.status >= 500 || data === null
      ? 'The IP/Wards service is currently unavailable. Try again.'
      : fieldError || data.message || 'The request could not be completed.'
    if (response.status === 401 && path !== '/login' && path !== '/session') {
      window.dispatchEvent(new Event('ipwards-session-ended'))
    }
    throw new ApiError(message, response.status)
  }
  return data
}
