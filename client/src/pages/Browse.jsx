import { Link, useSearchParams } from 'react-router'
import ProjectLoad from './ProjectLoad'

export default function Browse() {
  const [params, setParams] = useSearchParams()
  const filtered = params.has('q') || params.has('tech') || (params.get('status') || 'open') !== 'open'

  function search(event) {
    event.preventDefault()
    const next = new URLSearchParams()
    for (const [name, value] of new FormData(event.currentTarget)) {
      if (value.trim()) next.set(name, value.trim())
    }
    setParams(next)
  }

  function go(page) {
    const next = new URLSearchParams(params)
    next.set('page', page)
    setParams(next)
  }

  return <>
    <h1>Browse projects</h1>
    <p>Find a project you can pick up where someone left off.</p>
    <form className="filters" role="search" key={params.toString()} onSubmit={search}>
      <label>Search projects
        <input name="q" type="search" maxLength={160} placeholder="Title or summary" defaultValue={params.get('q') || ''} />
      </label>
      <label>Technology
        <input name="tech" maxLength={160} placeholder="e.g. React" defaultValue={params.get('tech') || ''} />
      </label>
      <label>Status
        <select name="status" defaultValue={params.get('status') || 'open'}>
          <option value="open">Open</option>
          <option value="active">Active</option>
          <option value="passed_on">Passed on</option>
          <option value="completed">Completed</option>
        </select>
      </label>
      <button>Search</button>
      <button className="secondary" type="button" onClick={event => {
        event.currentTarget.form.reset()
        setParams({})
      }}>Clear filters</button>
    </form>
    <ProjectLoad path={'/projects?' + params}>{({ projects, pagination: { page, totalPages, totalResults } }) => <>
      <p role="status">{totalResults} {totalResults === 1 ? 'project' : 'projects'}
        {projects.length > 0 && ' · Page ' + page + ' of ' + totalPages}</p>
      {projects.length > 0 ? <>
      <div className="cards">{projects.map(project =>
        <article key={project._id}>
          <span className="badge">{project.status.replaceAll('_', ' ')}</span>
          <small>{project.difficulty}</small>
          <h2><Link to={`/projects/${project._id}`}>{project.title}</Link></h2>
          {project.owner && <p>By {project.owner.name}</p>}
          <p>{project.summary}</p>
          <div className="tags">{project.techStack?.map((tag, i) =>
            <span key={i}>{tag}</span>)}</div>
        </article>)}</div>
        <nav aria-label="Project pages" className="pagination">
          <button disabled={page <= 1} onClick={() => go(page - 1)}>Previous</button>
          <button disabled={page >= totalPages} onClick={() => go(page + 1)}>Next</button>
        </nav>
      </> : page > 1 ? <section>No projects on this page. <button onClick={() => go(1)}>First page</button></section>
        : filtered ? <p>No projects match. Try another search or clear the filters.</p>
        : <p>No open projects yet. <Link to="/projects/new">Post the first one</Link></p>}
    </>}
    </ProjectLoad>
  </>
}
