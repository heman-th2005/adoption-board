import MyProjects from './pages/MyProjects'
import EditProject from './pages/EditProject'
import { useState } from 'react'
import AuthProvider from './AuthProvider'
import { useAuth } from './AuthContext'
import ProtectedRoute from './ProtectedRoute'
import AuthPage from './pages/AuthPage'
import { Link, NavLink, Route, Routes } from 'react-router'
import Browse from './pages/Browse'
import NewProject from './pages/NewProject'
import ProjectDetails from './pages/ProjectDetails'
import './App.css'

export default function App() {
  return <AuthProvider><Board /></AuthProvider>
}

function Board() {
  const { user, loading, failed, retry, authenticate } = useAuth()
  const [logout, setLogout] = useState('')
  async function signOut() {
    setLogout('busy')
    try {
      await authenticate('logout')
      setLogout('')
    } catch {
      setLogout('failed')
    }
  }
  return <>
    <a className="skip" href="#content">Skip to content</a>
    <header>
      <Link className="brand" to="/">Project Adoption Board</Link>
      <nav aria-label="Main">
        <NavLink to="/">Browse</NavLink>
        {loading ? <span role="status">Checking session…</span>
          : failed ? <div role="alert">Session unavailable. <button onClick={retry}>Retry</button></div>
          : user ? <>
            <NavLink to="/me">My Projects</NavLink>
            <NavLink className="button" to="/projects/new">Post a project</NavLink>
            <button disabled={logout === 'busy'} onClick={signOut}>Log out</button>
            {logout === 'failed' && <span role="alert">Logout failed. Try again.</span>}
          </> : <>
            <NavLink to="/login">Log in</NavLink>
            <NavLink className="button" to="/register">Register</NavLink>
          </>}
      </nav>
    </header>
    <main id="content" tabIndex={-1}>
      <Routes key={user?._id ?? 'visitor'}>
        <Route path="/" element={<Browse />} />
        <Route path="/login" element={<AuthPage key="login" />} />
        <Route path="/register" element={<AuthPage key="register" register />} />
        <Route element={<ProtectedRoute />}>
          <Route path="/me" element={<MyProjects />} />
          <Route path="/projects/:id/edit" element={<EditProject />} />
          <Route path="/projects/new" element={<NewProject />} />
        </Route>
        <Route path="/projects/:id" element={<ProjectDetails />} />
        <Route path="*" element={<h1>Page not found</h1>} />
      </Routes>
    </main>
  </>
}
