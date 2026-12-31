import { useState } from 'react'
import { Link } from 'react-router'
import ProjectLoad from './ProjectLoad'
import ProjectActions from './ProjectActions'

export default function MyProjects() {
  const [revision, setRevision] = useState(0)
  return <>
    <h1>My Projects</h1>
    <ProjectLoad key={revision} path="/me/projects">{({ projects }) => projects.length ?
      <div className="cards">{projects.map(project =>
        <article key={project._id}>
          <small>{project.status} · Generation {project.generation}</small>
          <h2><Link to={'/projects/' + project._id}>{project.title}</Link></h2>
          <p>{project.summary}</p>
          <ProjectActions project={project} onDeleted={() => setRevision(value => value + 1)} />
        </article>)}</div>
      : <p>You haven’t posted any projects yet. <Link to="/projects/new">Post your first project</Link></p>}
    </ProjectLoad>
  </>
}
