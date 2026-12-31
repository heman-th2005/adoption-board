export async function fetchJson(path, options) {
  const response = await fetch('/api' + path, options)
  const data = await response.json()
  if (!response.ok) {
    const error = new Error(data?.error?.message ?? `HTTP ${response.status}`)
    error.status = response.status
    error.data = data
    throw error
  }
  return data
}
