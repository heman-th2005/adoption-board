import ProjectActions from './ProjectActions'
import { useState } from 'react'
import { RequestForm, Requests } from './Claims'
import { Link, useNavigate, useParams } from 'react-router'
import ProjectLoad from './ProjectLoad'
import LineageTree from '../components/LineageTree'

export default function ProjectDetails() {
  const navigate = useNavigate()
  const { id } = useParams()
  const [revision, setRevision] = useState(0)
  const [notice, setNotice] = useState('')
  function refresh(message = '') {
    setNotice(message)
    setRevision(value => value + 1)
  }
  return <div className="narrow">
    <Link to="/">← All projects</Link>
    {notice && <p role="alert">{notice}</p>}
    <ProjectLoad key={revision} path={`/projects/${encodeURIComponent(id)}`}>{({ project }) =>
      <article>
        <span className="badge">{project.status.replaceAll('_', ' ')}</span>
        <small>{project.difficulty} · Generation {project.generation}</small>
        <h1>{project.title}</h1>
        {project.owner && <p>By {project.owner.name}</p>}
        <ProjectActions project={project} refresh={refresh} onDeleted={() => navigate('/me', { replace: true })} />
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
        <LineageTree chapterId={project._id} />
        {project.mine && <Requests project={project} refresh={refresh} />}
        {project.canRequest && <RequestForm project={project} refresh={refresh} />}
        {project.hasPending && <p role="status">Request pending. <Link to="/me">Manage requests</Link></p>}
      </article>}
    </ProjectLoad>
  </div>
}
