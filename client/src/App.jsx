import { Link, NavLink, Route, Routes } from 'react-router'
import Browse from './pages/Browse'
import NewProject from './pages/NewProject'
import ProjectDetails from './pages/ProjectDetails'
import './App.css'

export default function App() {
  return <>
    <header>
      <Link className="brand" to="/">Project Adoption Board</Link>
      <nav>
        <NavLink to="/">Browse</NavLink>
        <NavLink className="button" to="/projects/new">Post a project</NavLink>
      </nav>
    </header>
    <main>
      <Routes>
        <Route path="/" element={<Browse />} />
        <Route path="/projects/new" element={<NewProject />} />
        <Route path="/projects/:id" element={<ProjectDetails />} />
        <Route path="*" element={<h1>Page not found</h1>} />
      </Routes>
    </main>
  </>
}
