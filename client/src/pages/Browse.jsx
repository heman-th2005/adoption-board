import { Link } from 'react-router'
import ProjectLoad from './ProjectLoad'

export default function Browse() {
  return <>
    <h1>Open projects</h1>
    <p>Find a project you can pick up where someone left off.</p>
    <ProjectLoad path="/projects">{({ projects }) => projects.length ?
      <div className="cards">{projects.map(project =>
        <article key={project._id}>
          <small>{project.difficulty}</small>
          <h2><Link to={`/projects/${project._id}`}>{project.title}</Link></h2>
          {project.owner && <p>By {project.owner.name}</p>}
          <p>{project.summary}</p>
          <div className="tags">{project.techStack?.map((tag, i) =>
            <span key={i}>{tag}</span>)}</div>
        </article>)}</div>
      : <p>No open projects yet. <Link to="/projects/new">Post the first one</Link></p>}
    </ProjectLoad>
  </>
}
