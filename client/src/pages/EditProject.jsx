import { useParams } from 'react-router'
import ProjectLoad from './ProjectLoad'
import NewProject from './NewProject'

export default function EditProject() {
  const { id } = useParams()
  return <ProjectLoad path={'/projects/' + encodeURIComponent(id)}>{({ project }) =>
    project.canEdit ? <NewProject key={project._id} initial={project} />
      : <p role="alert">You cannot edit this chapter.</p>}
  </ProjectLoad>
}
