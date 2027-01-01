import { Link } from 'react-router'
import ProjectLoad from '../pages/ProjectLoad'

export default function LineageTree({ chapterId }) {
  return <section>
    <h2>Ownership history</h2>
    <ProjectLoad path={'/projects/' + chapterId + '/lineage'}>{({ lineage }) =>
      <ol className="lineage">
        {lineage.map(({ _id, generation, status, owner }) => {
          const current = _id === chapterId
          return <li key={_id}>
            <Link to={'/projects/' + _id} aria-current={current ? 'page' : undefined}>
              <strong>Generation {generation} · {owner?.name || 'Unknown owner'}</strong>
              <span className="badge">{status.replaceAll('_', ' ')}{current && ' · Viewing now'}</span>
            </Link>
          </li>
        })}
      </ol>}
    </ProjectLoad>
  </section>
}
