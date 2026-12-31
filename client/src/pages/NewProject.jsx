import { useState } from 'react'
import { useNavigate } from 'react-router'
import { fetchJson } from '../api'

const fields = [
  ['title', 'Title', { required: true, minLength: 3, maxLength: 80 }],
  ['summary', 'Summary', { required: true, maxLength: 160 }],
  ['description', 'Description', { rows: 5, maxLength: 3000 }],
  ['techStack', 'Technologies (up to 10, separated by commas)', {}],
  ['repoUrl', 'Repository URL', { type: 'url', required: true }],
  ['demoUrl', 'Demo URL', { type: 'url' }],
  ['worksNow', 'What works now?', { rows: 3, maxLength: 1500 }],
  ['stuckAt', 'Where are you stuck?', { rows: 3, required: true, maxLength: 1500 }],
  ['nextSteps', 'Next steps', { rows: 3, maxLength: 1500 }],
]

export default function NewProject({ initial }) {
  const navigate = useNavigate()
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState({})

  async function submit(event) {
    event.preventDefault()
    if (saving) return
    const form = new FormData(event.currentTarget)
    const data = Object.fromEntries(form)
    if (!initial) data.agreeToContinue = form.has('agreeToContinue')
    data.techStack = data.techStack.split(',').map(tag => tag.trim()).filter(Boolean)
    if (data.techStack.length > 10) {
      setErrors({ techStack: ['Enter up to 10 technologies.'] })
      return
    }
    setSaving(true)
    setErrors({})
    try {
      const { project } = await fetchJson(initial ? '/projects/' + initial._id : '/projects', {
        method: initial ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      navigate('/projects/' + project._id, { replace: true })
    } catch (error) {
      const problem = error.data?.error
      setErrors({ ...problem?.fields, general: problem?.message || 'Could not save. Please try again.' })
      setSaving(false)
    }
  }

  return <div className="narrow">
    <h1>{initial ? 'Edit project' : 'Post a project'}</h1>
    <p>Fields marked * are required. Use HTTP or HTTPS links.</p>
    <form onSubmit={submit}>
      {fields.map(([name, label, props]) => {
        const Control = props.rows ? 'textarea' : 'input'
        return <label key={name}>
          {label}{props.required && ' *'}
          <Control name={name} {...props}
            defaultValue={name === 'techStack' ? initial?.techStack?.join(', ') : initial?.[name]} aria-invalid={Boolean(errors[name])} />
          {errors[name] && <span role="alert">{errors[name][0]}</span>}
        </label>
      })}
      <label>Difficulty
        <select name="difficulty" defaultValue={initial?.difficulty}>
          <option value="beginner">Beginner</option>
          <option value="intermediate">Intermediate</option>
          <option value="advanced">Advanced</option>
        </select>
        {errors.difficulty && <span role="alert">{errors.difficulty[0]}</span>}
      </label>
      {!initial && <label>
        <input type="checkbox" name="agreeToContinue" required /> I agree that others may continue this code. *
        {errors.agreeToContinue && <span role="alert">{errors.agreeToContinue[0]}</span>}
      </label>}
      {errors.general && <div role="alert">{errors.general}</div>}
      <button disabled={saving}>{saving ? 'Saving…' : initial ? 'Save changes' : 'Post project'}</button>
    </form>
  </div>
}
