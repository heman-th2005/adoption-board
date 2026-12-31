import { useRef, useState } from 'react'
import './App.css'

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
