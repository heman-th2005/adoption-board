import { useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { useAuth } from '../AuthContext'

export default function AuthPage({ register = false }) {
  const { user, loading, failed, authenticate } = useAuth()
  const { state } = useLocation()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  if (loading || failed) return null
  if (user) return <Navigate to={state?.from || '/me'} replace />

  async function submit(event) {
    event.preventDefault()
    const body = Object.fromEntries(new FormData(event.currentTarget))
    if (!body.githubUrl) delete body.githubUrl
    setBusy(true)
    setError(null)
    try {
      await authenticate(register ? 'register' : 'login', body)
    } catch (err) {
      setError(err.data?.error || { message: 'Unable to connect. Try again.' })
      setBusy(false)
    }
  }

  const title = register ? 'Create account' : 'Log in'
  return <section className="narrow">
    <h1>{title}</h1>
    <form onSubmit={submit}>
      {register && <label>Name<input name="name" autoComplete="name" required maxLength={60} /></label>}
      <label>Email<input type="email" name="email" autoComplete="email" required /></label>
      <label>Password<input type="password" name="password" required minLength={8}
        autoComplete={register ? 'new-password' : 'current-password'} /></label>
      {register && <>
        <small>Use at least 8 characters and at most 72 UTF-8 bytes.</small>
        <label>College (optional)<input name="college" /></label>
        <label>GitHub URL (optional)<input name="githubUrl" type="url" /></label>
      </>}
      {error && <div role="alert">{error.message}
        {Object.entries(error.fields ?? {}).map(([key, messages]) => <p key={key}>{key} — {messages.join(' ')}</p>)}
      </div>}
      <button disabled={busy}>{busy ? 'Please wait…' : title}</button>
    </form>
    <p><Link state={state} to={register ? '/login' : '/register'}>
      {register ? 'Already registered? Log in' : 'Create an account'}
    </Link></p>
  </section>
}
