import { useState } from 'react'
import { Link } from 'react-router'
import { fetchJson } from '../api'
import ProjectLoad from './ProjectLoad'

function useRequest(refresh) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function send(path, body) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await fetchJson(path, {
        method: 'POST',
        ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
      })
      refresh()
    } catch (err) {
      const detail = err.data?.error
      if (err.status === 409) refresh(detail?.message || 'Request changed. Check its current status.')
      else setError(detail?.fields?.message?.[0] || detail?.message || 'Request failed. Please try again.')
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, send }
}

export function RequestForm({ project, refresh }) {
  const [message, setMessage] = useState('')
  const { busy, error, send } = useRequest(refresh)
  const length = message.trim().length
  function submit(event) {
    event.preventDefault()
    if (length >= 20 && length <= 500) send('/projects/' + project._id + '/claims', { message })
  }
  return <section>
    <h2>Request to adopt</h2>
    <form onSubmit={submit}>
      <label>How would you continue this project?
        <textarea required rows={5} maxLength={500} value={message} disabled={busy}
          onChange={event => setMessage(event.target.value)} />
      </label>
      <small>{length}/500 characters · Minimum 20</small>
      {error && <p role="alert">{error}</p>}
      <button disabled={busy || length < 20}>{busy ? 'Sending…' : 'Send request'}</button>
    </form>
  </section>
}

export function Requests({ project, refresh }) {
  const { busy, error, send } = useRequest(refresh)
  const path = project ? '/projects/' + project._id + '/claims' : '/me/claims'
  function act(row, action) {
    if (action === 'accept' && !window.confirm(
      'Transfer “' + project.title + '” to ' + row.name +
      '? This closes your chapter, declines all other pending requests and shares your email addresses. This cannot be undone.'
    )) return
    send('/claims/' + row._id + '/' + action)
  }
  return <section>
    <h2>{project ? 'Incoming adoption requests' : "Requests I've sent"}</h2>
    {error && <p role="alert">{error}</p>}
    <ProjectLoad path={path}>{({ claims }) => claims.length ?
      claims.map(row => <article key={row._id}>
        <h3>{project ? row.name : <Link to={'/projects/' + row.project}>{row.title}</Link>}</h3>
        <p>{row.status.charAt(0).toUpperCase() + row.status.slice(1)}{!project && row.name && ' · Owner: ' + row.name}</p>
        <p>{row.message}</p>
        {row.email && <p>Contact {row.name} at {row.email}</p>}
        {row.chapterId && <Link to={'/projects/' + row.chapterId}>View new chapter</Link>}
        {row.status === 'pending' && <nav>
          {project ? <>
            <button disabled={busy} onClick={() => act(row, 'accept')}>Accept</button>
            <button disabled={busy} onClick={() => act(row, 'decline')}>Decline</button>
          </> : <button disabled={busy} onClick={() => act(row, 'withdraw')}>Withdraw</button>}
        </nav>}
      </article>) : <p>{project ? 'No requests received yet.' : "You haven't requested to adopt any projects yet."}</p>
    }</ProjectLoad>
  </section>
}
