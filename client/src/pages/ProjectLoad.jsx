import { useEffect, useState } from 'react'
import { fetchJson } from '../api'

export default function ProjectLoad({ path, children }) {
  const [result, setResult] = useState(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    fetchJson(path, { signal }).then(data => {
      if (!signal.aborted) setResult({ data, path })
    }).catch(error => {
      if (!signal.aborted) setResult({ error, path })
    })
    return () => controller.abort()
  }, [path, attempt])

  if (result?.path !== path) return <p role="status">Loading…</p>
  if (result.error) return <section role="alert">
    <p>{result.error.data?.error?.message || 'Could not load project data.'}</p>
    <button onClick={() => {
      setResult(null)
      setAttempt(value => value + 1)
    }}>Try again</button>
  </section>
  return children(result.data)
}
