import { useEffect, useRef, useState } from 'react'
import { fetchJson } from './api'
import './App.css'

function BackendHealth() {
  const [message, setMessage] = useState('Checking backend…')

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller

    async function checkHealth() {
      try {
        const health = await fetchJson('/health', { signal })
        if (signal.aborted) return
        setMessage(health.status === 'ok' && health.mongodb === 'connected'
          ? 'Backend online · MongoDB connected'
          : 'Backend health unknown')
      } catch (error) {
        if (signal.aborted) return
        setMessage(error.status === 503 && error.data?.mongodb
          ? `Backend unavailable · MongoDB ${error.data.mongodb}`
          : 'Could not reach the backend')
      }
    }

    checkHealth()
    return () => controller.abort()
  }, [])

  return <p role="status">{message}</p>
}

function App() {
  const [projects, setProjects] = useState([])
  const [projectName, setProjectName] = useState('')
  const nextId = useRef(1)

  function addProject(event) {
    event.preventDefault()
    const name = projectName.trim()
    if (!name) return

    const project = { id: nextId.current, name }
    nextId.current += 1
    setProjects([...projects, project])
    setProjectName('')
  }

  function deleteProject(id) {
    setProjects(projects.filter((project) => project.id !== id))
  }

  return (
    <main id="center">
      <h1>Projects</h1>
      <BackendHealth />
      <form onSubmit={addProject}>
        <label htmlFor="project-name">Project name</label>{' '}
        <input
          id="project-name"
          value={projectName}
          onChange={(event) => setProjectName(event.target.value)}
        />{' '}
        <button type="submit">Add project</button>
      </form>

      {projects.length === 0 ? (
        <p>No projects yet.</p>
      ) : (
        <ul>
          {projects.map((project) => (
            <li key={project.id}>
              {project.name}{' '}
              <button
                type="button"
                aria-label={`Delete ${project.name}`}
                onClick={() => deleteProject(project.id)}
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}

export default App
