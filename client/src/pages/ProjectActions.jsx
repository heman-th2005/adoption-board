import { useState } from 'react'
import { Link } from 'react-router'
import { fetchJson } from '../api'
import { useAuth } from '../AuthContext'

export default function ProjectActions({ project, onDeleted }) {
  const { user } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!user || !project.canEdit) return null
  const path = '/projects/' + project._id

  async function remove() {
    if (busy || !window.confirm('Permanently delete “' + project.title + '”?')) return
    setBusy(true)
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
      {busy ? 'Deleting…' : 'Delete'}
    </button>}
    {error && <p role="alert">{error}</p>}
  </div>
}
