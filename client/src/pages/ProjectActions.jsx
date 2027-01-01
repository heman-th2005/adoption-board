import { useState } from 'react'
import { Link } from 'react-router'
import { fetchJson } from '../api'
import { useAuth } from '../AuthContext'

export default function ProjectActions({ project, onDeleted, refresh }) {
  const { user } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [releasing, setReleasing] = useState(false)
  const [fields, setFields] = useState({})
  if (!user || !project.canEdit) return null
  const path = '/projects/' + project._id

  async function change(action, notes) {
    if (busy) return
    if (action === 'complete' && !window.confirm('Complete this chapter? It will be permanently read-only. This cannot be undone.')) return
    if (action === 'unlist' && !window.confirm('Unlist this chapter? All pending adoption requests will be declined.')) return
    setBusy(action)
    setError('')
    setFields({})
    try {
      await fetchJson(path + '/' + action, {
        method: 'POST',
        ...(notes && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(notes) }),
      })
      refresh({ release: 'Project released for adoption.', complete: 'Chapter completed.', unlist: 'Project unlisted.' }[action])
    } catch (err) {
      setFields(err.data?.error?.fields || {})
      setError(err.data?.error?.message || 'Could not update the chapter. Try again.')
      setBusy(false)
    }
  }

  async function remove() {
    if (busy || !window.confirm('Permanently delete “' + project.title + '”?')) return
    setBusy('delete')
    setError('')
    try {
      await fetchJson(path, { method: 'DELETE' })
      onDeleted()
    } catch (err) {
      setError(err.data?.error?.message || 'Could not delete the project. Try again.')
      setBusy(false)
    }
  }

  return <div className="actions">
    <Link to={path + '/edit'}>Edit</Link>
    {project.canDelete && <button className="danger" disabled={busy} onClick={remove}>
      {busy === 'delete' ? 'Deleting…' : 'Delete'}
    </button>}
    {project.status === 'open' && <button disabled={!!busy} onClick={() => change('unlist')}>Unlist</button>}
    {project.status === 'active' && !releasing && <>
      <button disabled={!!busy} onClick={() => setReleasing(true)}>Release</button>
      <button disabled={!!busy} onClick={() => change('complete')}>Complete</button>
    </>}
    {releasing && <form className="release-form" onSubmit={event => {
      event.preventDefault()
      change('release', Object.fromEntries(new FormData(event.currentTarget)))
    }}>
      {Object.entries({ stuckAt: 'Where help is needed', nextSteps: 'Next steps' }).map(([key, label]) =>
        <label key={key}>{label}
          <textarea name={key} defaultValue={project[key] || ''} required maxLength={1500}
            disabled={!!busy} aria-invalid={!!fields[key]} />
          {fields[key]?.[0] && <span role="alert">{fields[key][0]}</span>}
        </label>)}
      <div className="actions">
        <button disabled={!!busy}>Release for adoption</button>
        <button type="button" disabled={!!busy} onClick={() => {
          setReleasing(false)
          setError('')
          setFields({})
        }}>Cancel</button>
      </div>
    </form>}
    {busy && busy !== 'delete' && <span role="status">Updating chapter…</span>}
    {error && <p role="alert">{error}</p>}
  </div>
}
