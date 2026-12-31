export async function fetchJson(path, options) {
  const response = await fetch('/api' + path, { credentials: 'same-origin', ...options })
  const data = await response.json()
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith('/auth/')) {
      window.dispatchEvent(new Event('session-expired'))
    }
    const error = new Error(data?.error?.message ?? `HTTP ${response.status}`)
    error.status = response.status
    error.data = data
    throw error
  }
  return data
}
