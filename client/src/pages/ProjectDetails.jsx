import ProjectActions from './ProjectActions'
import { Link, useNavigate, useParams } from 'react-router'
import ProjectLoad from './ProjectLoad'

export default function ProjectDetails() {
  const navigate = useNavigate()
  const { id } = useParams()
  return <div className="narrow">
    <Link to="/">← All projects</Link>
    <ProjectLoad path={`/projects/${encodeURIComponent(id)}`}>{({ project }) =>
      <article>
        <small>{project.status} · {project.difficulty} · Generation {project.generation}</small>
        <h1>{project.title}</h1>
        {project.owner && <p>By {project.owner.name}</p>}
        <ProjectActions project={project} onDeleted={() => navigate('/me', { replace: true })} />
        <p>{project.summary}</p>
        <p>{project.techStack?.join(' · ')}</p>
        <nav>
          <a href={project.repoUrl}>Repository ↗</a>
          {project.demoUrl && <a href={project.demoUrl}>Live demo ↗</a>}
        </nav>
        {Object.entries({
          description: 'About the project', worksNow: 'What works now',
          stuckAt: 'Where help is needed', nextSteps: 'Next steps',
        }).map(([key, label]) => project[key] && <section key={key}>
          <h2>{label}</h2><p>{project[key]}</p>
        </section>)}
      </article>}
    </ProjectLoad>
  </div>
}
