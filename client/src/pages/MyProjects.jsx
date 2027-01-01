import { useState } from 'react'
import { Link } from 'react-router'
import ProjectLoad from './ProjectLoad'
import ProjectActions from './ProjectActions'
import { Requests } from './Claims'

export default function MyProjects() {
  const [revision, setRevision] = useState(0)
  const [notice, setNotice] = useState('')
  function refresh(message = '') {
    setNotice(message)
    setRevision(value => value + 1)
  }
  return <>
    <h1>My Projects</h1>
    <ProjectLoad key={revision} path="/me/projects">{({ projects }) => projects.length ?
      <div className="cards">{projects.map(project =>
        <article key={project._id}>
          <small>{project.status.charAt(0).toUpperCase() + project.status.slice(1).replaceAll('_', ' ')} · Generation {project.generation}</small>
          <h2><Link to={'/projects/' + project._id}>{project.title}</Link></h2>
          <p>{project.summary}</p>
          <p><Link to={'/projects/' + project._id}>View adoption requests ({project.pendingCount} pending)</Link></p>
          <ProjectActions project={project} refresh={refresh} onDeleted={() => refresh()} />
        </article>)}</div>
      : <p>You haven’t posted any projects yet. <Link to="/projects/new">Post your first project</Link></p>}
    </ProjectLoad>
    {notice && <p role="alert">{notice}</p>}
    <Requests key={revision} refresh={refresh} />
  </>
}
