import { useEffect, useState } from 'react';
import { Plus, Trash2, Pencil, X, Check } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import Alert from '../components/Alert';
import Loader from '../components/Loader';
import api from '../services/api';
import { getApiErrorMessage } from '../services/apiErrors';
import './ProjectProgress.css';

const blankTask = { title: '', description: '', phase: '', milestone: '', status: 'Todo', dueDate: '', assignee: '', dependencies: [] };
const blankMilestone = { title: '', description: '', phase: '', dueDate: '' };
const dateLabel = (value) => value || 'No due date';

export default function ProjectProgress() {
  const navigate = useNavigate();
  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState('');
  const [overview, setOverview] = useState(null);
  const [phases, setPhases] = useState([]);
  const [removedPhaseIds, setRemovedPhaseIds] = useState([]);
  const [taskForm, setTaskForm] = useState(blankTask);
  const [milestoneForm, setMilestoneForm] = useState(blankMilestone);
  const [editingTask, setEditingTask] = useState('');
  const [editingMilestone, setEditingMilestone] = useState('');
  const [taskOpen, setTaskOpen] = useState(false);
  const [milestoneOpen, setMilestoneOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadOverview = async (id = projectId) => {
    if (!id) { setOverview(null); return; }
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/projects/${id}/progress`, { skipGlobalLoading: true });
      setOverview(data);
      setPhases((data.phases || []).map(({ _id, name, description, order }) => ({ _id, name, description: description || '', order })));
      setRemovedPhaseIds([]);
    } catch (err) { setError(getApiErrorMessage(err, 'Could not load project progress.')); setOverview(null); }
    finally { setLoading(false); }
  };

  useEffect(() => {
    api.get('/projects', { skipGlobalLoading: true }).then(({ data }) => {
      const items = data.projects || [];
      setProjects(items);
      if (items.length) setProjectId(String(items[0]._id));
      else setLoading(false);
    }).catch((err) => { setError(getApiErrorMessage(err, 'Could not load your projects.')); setLoading(false); });
  }, []);
  useEffect(() => { if (projectId) loadOverview(projectId); }, [projectId]);

  const updatePhase = (index, key, value) => setPhases((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, [key]: value } : item));
  const savePhases = async () => {
    setSaving(true); setError(''); setSuccess('');
    try {
      const { data } = await api.patch(`/projects/${projectId}/phases`, { phases, removedPhaseIds });
      setPhases(data.phases.map(({ _id, name, description, order }) => ({ _id, name, description: description || '', order })));
      setSuccess(data.message); await loadOverview();
    } catch (err) { setError(getApiErrorMessage(err, 'Could not save project phases.')); }
    finally { setSaving(false); }
  };

  const openNewTask = () => { setEditingTask(''); setTaskForm({ ...blankTask, phase: phases[0]?._id || '' }); setTaskOpen(true); };
  const openEditTask = (task) => { setEditingTask(String(task._id)); setTaskForm({ title: task.title, description: task.description || '', phase: String(task.phase), milestone: task.milestone ? String(task.milestone) : '', status: task.status, dueDate: task.dueDate || '', assignee: task.assignee?._id ? String(task.assignee._id) : '', dependencies: task.dependencies.map(String) }); setTaskOpen(true); };
  const saveTask = async (event) => {
    event.preventDefault(); setSaving(true); setError(''); setSuccess('');
    const body = { ...taskForm, milestone: taskForm.milestone || null, dueDate: taskForm.dueDate || null, assignee: taskForm.assignee || null };
    try {
      const path = `/projects/${projectId}/tasks${editingTask ? `/${editingTask}` : ''}`;
      const { data } = editingTask ? await api.patch(path, body) : await api.post(path, body);
      setTaskOpen(false); setSuccess(data.message); await loadOverview();
    } catch (err) { setError(getApiErrorMessage(err, 'Could not save task.')); }
    finally { setSaving(false); }
  };
  const removeTask = async (task) => {
    if (!window.confirm(`Delete “${task.title}”?`)) return;
    setError(''); setSuccess('');
    try { const { data } = await api.delete(`/projects/${projectId}/tasks/${task._id}`); setSuccess(data.message); await loadOverview(); }
    catch (err) { setError(getApiErrorMessage(err, 'Could not delete task.')); }
  };

  const openNewMilestone = () => { setEditingMilestone(''); setMilestoneForm({ ...blankMilestone, phase: phases[0]?._id || '' }); setMilestoneOpen(true); };
  const openEditMilestone = (milestone) => { setEditingMilestone(String(milestone._id)); setMilestoneForm({ title: milestone.title, description: milestone.description || '', phase: String(milestone.phase), dueDate: milestone.dueDate || '' }); setMilestoneOpen(true); };
  const saveMilestone = async (event) => {
    event.preventDefault(); setSaving(true); setError(''); setSuccess('');
    try {
      const path = `/projects/${projectId}/milestones${editingMilestone ? `/${editingMilestone}` : ''}`;
      const { data } = editingMilestone ? await api.patch(path, { ...milestoneForm, dueDate: milestoneForm.dueDate || null }) : await api.post(path, { ...milestoneForm, dueDate: milestoneForm.dueDate || null });
      setMilestoneOpen(false); setSuccess(data.message); await loadOverview();
    } catch (err) { setError(getApiErrorMessage(err, 'Could not save milestone.')); }
    finally { setSaving(false); }
  };
  const removeMilestone = async (milestone) => {
    if (!window.confirm(`Delete “${milestone.title}”?`)) return;
    setError(''); setSuccess('');
    try { const { data } = await api.delete(`/projects/${projectId}/milestones/${milestone._id}`); setSuccess(data.message); await loadOverview(); }
    catch (err) { setError(getApiErrorMessage(err, 'Could not delete milestone.')); }
  };

  if (loading && !projects.length) return <main className="workspace progress-page"><Loader title="Loading your projects" compact /></main>;
  if (!projects.length) return <main className="workspace progress-page"><header className="progress-heading"><p className="eyebrow">PROJECT WORKSPACE</p><h1>Project progress</h1></header>{error && <Alert error={error} />}<section className="progress-empty panel"><h2>No projects yet</h2><p>Create a project from My projects to start tracking its phases, tasks, and milestones.</p></section></main>;

  return <main className="workspace progress-page">
    <header className="progress-heading"><div><p className="eyebrow">PROJECT WORKSPACE</p><h1>Project progress</h1><p className="muted">Track saved tasks, phases, deadlines, and project workload.</p></div><label className="progress-project-picker">Project<select value={projectId} onChange={(event) => { setProjectId(event.target.value); setSuccess(''); }} aria-label="Select project">{projects.map((project) => <option key={project._id} value={project._id}>{project.title}</option>)}</select></label></header>
    <Alert error={error} success={success} />
    {loading ? <Loader title="Loading project progress" compact /> : overview && <>
      <section className="progress-overview panel"><div className="progress-main"><p className="eyebrow">OVERALL PROGRESS</p><strong>{overview.progress.percent === null ? '—' : `${overview.progress.percent}%`}</strong><p>{overview.progress.completedTasks} of {overview.progress.totalTasks} tasks completed</p>{overview.progress.percent !== null && <progress value={overview.progress.percent} max="100" aria-label="Overall project progress" />}</div><div className="progress-stats"><div><b>{overview.progress.overdueTasks}</b><span>Overdue</span></div><div><b>{overview.progress.blockedTasks}</b><span>Blocked</span></div><div><b>{overview.progress.waitingOnDependencies}</b><span>Waiting on dependencies</span></div></div></section>
      {(!overview.roadmap || overview.roadmap.status === 'draft') && <section className="progress-roadmap-notice panel"><div><h2>{overview.roadmap?.status === 'draft' ? 'Roadmap approval required' : 'No approved roadmap'}</h2><p>{overview.roadmap?.status === 'draft' ? `“${overview.roadmap.title}” is a draft. Review and approve it before its planned work is loaded here.` : 'This project can still track manually created work. Approve a roadmap to automatically load its phases, milestones, and tasks here.'}</p></div><button className="progress-secondary" type="button" onClick={() => navigate('/project-mentor/roadmap')}>{overview.roadmap?.status === 'draft' ? 'Review roadmap' : 'Open roadmap generator'}</button></section>}
      {overview.progress.totalTasks === 0 && <section className="progress-empty panel"><h2>{overview.roadmap?.status === 'approved' ? 'Approved roadmap has no tracked tasks yet' : 'No tracked tasks yet'}</h2><p>{overview.roadmap?.status === 'approved' ? 'The approved roadmap is being prepared for progress tracking. Refresh this page if tasks do not appear.' : 'Generate and approve a roadmap to load planned work automatically, or add a manual task.'}</p><div className="progress-empty-actions">{overview.roadmap?.status !== 'approved' && <button className="progress-secondary" type="button" onClick={() => navigate('/project-mentor/roadmap')}>{overview.roadmap?.status === 'draft' ? 'Review roadmap' : 'Generate roadmap'}</button>}{phases.length > 0 && <button className="progress-primary" type="button" onClick={openNewTask}>Add first task</button>}</div></section>}
      <div className="progress-columns">
        <section className="progress-section panel"><div className="progress-section-title"><div><h2>Phases</h2><p>Progress is based on completed tasks in each phase.</p></div><button type="button" className="progress-secondary" onClick={() => setPhases((items) => [...items, { name: '', description: '', order: items.reduce((max, item) => Math.max(max, Number(item.order) || 0), -1) + 1 }])}><Plus size={16} /> Add phase</button></div>
          {phases.length === 0 && <p className="progress-muted">Add a phase before creating tasks or milestones.</p>}
          <div className="phase-editor">{phases.map((phase, index) => <div className="phase-edit-row" key={phase._id || `new-${index}`}><input aria-label={`Phase ${index + 1} name`} value={phase.name} placeholder="Phase name" onChange={(event) => updatePhase(index, 'name', event.target.value)} /><input aria-label={`Phase ${index + 1} description`} value={phase.description} placeholder="Description (optional)" onChange={(event) => updatePhase(index, 'description', event.target.value)} /><input aria-label={`Phase ${index + 1} order`} type="number" min="0" value={phase.order} onChange={(event) => updatePhase(index, 'order', Number(event.target.value))} /><button type="button" className="progress-icon-button" aria-label="Remove phase from edit list" onClick={() => { if (phase._id) setRemovedPhaseIds((ids) => [...ids, String(phase._id)]); setPhases((items) => items.filter((_, row) => row !== index)); }}><X size={16} /></button></div>)}</div>
          {phases.length > 0 && <button type="button" className="progress-primary" disabled={saving} onClick={savePhases}><Check size={16} /> Save phases</button>}
          <div className="phase-progress-list">{(overview.phases || []).map((phase) => <article key={phase._id}><div><b>{phase.name}</b><span>{phase.completedTasks}/{phase.totalTasks} tasks · {phase.percent === null ? 'No tasks' : `${phase.percent}%`}</span></div>{phase.percent !== null && <progress value={phase.percent} max="100" aria-label={`${phase.name} progress`} />}</article>)}</div>
        </section>
        <section className="progress-section panel"><div className="progress-section-title"><div><h2>Milestones</h2><p>Milestone progress follows its linked tasks.</p></div><button type="button" className="progress-secondary" disabled={!phases.length} onClick={openNewMilestone}><Plus size={16} /> Add milestone</button></div>
          {milestoneOpen && <form className="progress-form" onSubmit={saveMilestone}><div className="progress-form-heading"><b>{editingMilestone ? 'Edit milestone' : 'New milestone'}</b><button type="button" className="progress-icon-button" aria-label="Close milestone form" onClick={() => setMilestoneOpen(false)}><X size={16} /></button></div><label>Title<input required maxLength="120" value={milestoneForm.title} onChange={(event) => setMilestoneForm((form) => ({ ...form, title: event.target.value }))} /></label><label>Phase<select required value={milestoneForm.phase} onChange={(event) => setMilestoneForm((form) => ({ ...form, phase: event.target.value }))}>{phases.map((phase) => <option key={phase._id || phase.name} value={phase._id}>{phase.name}</option>)}</select></label><label>Due date<input type="date" value={milestoneForm.dueDate} onChange={(event) => setMilestoneForm((form) => ({ ...form, dueDate: event.target.value }))} /></label><label>Description<textarea maxLength="500" value={milestoneForm.description} onChange={(event) => setMilestoneForm((form) => ({ ...form, description: event.target.value }))} /></label><button className="progress-primary" disabled={saving}>{saving ? 'Saving…' : 'Save milestone'}</button></form>}
          <div className="milestone-list">{overview.milestones.length ? overview.milestones.map((milestone) => <article key={milestone._id}><div><b>{milestone.title}</b><span>{overview.phases.find((phase) => String(phase._id) === String(milestone.phase))?.name || 'Phase'} · {milestone.completedTasks}/{milestone.totalTasks} tasks · {milestone.percent === null ? 'No tasks' : `${milestone.percent}%`}</span><small>Due {dateLabel(milestone.dueDate)}</small></div><div className="progress-row-actions"><button type="button" aria-label={`Edit ${milestone.title}`} onClick={() => openEditMilestone(milestone)}><Pencil size={15} /></button><button type="button" aria-label={`Delete ${milestone.title}`} onClick={() => removeMilestone(milestone)}><Trash2 size={15} /></button></div></article>) : <p className="progress-muted">No milestones added.</p>}</div>
        </section>
      </div>
      <section className="progress-section panel"><div className="progress-section-title"><div><h2>Tasks</h2><p>Tasks are real project work items; nothing is generated for you.</p></div><button type="button" className="progress-primary" disabled={!phases.length} onClick={openNewTask}><Plus size={16} /> Add task</button></div>
        {taskOpen && <form className="progress-form task-form" onSubmit={saveTask}><div className="progress-form-heading"><b>{editingTask ? 'Edit task' : 'New task'}</b><button type="button" className="progress-icon-button" aria-label="Close task form" onClick={() => setTaskOpen(false)}><X size={16} /></button></div><label>Title<input required maxLength="160" value={taskForm.title} onChange={(event) => setTaskForm((form) => ({ ...form, title: event.target.value }))} /></label><label>Description<textarea maxLength="1000" value={taskForm.description} onChange={(event) => setTaskForm((form) => ({ ...form, description: event.target.value }))} /></label><label>Phase<select required value={taskForm.phase} onChange={(event) => setTaskForm((form) => ({ ...form, phase: event.target.value, milestone: '' }))}>{phases.map((phase) => <option key={phase._id} value={phase._id}>{phase.name}</option>)}</select></label><label>Milestone<select value={taskForm.milestone} onChange={(event) => setTaskForm((form) => ({ ...form, milestone: event.target.value }))}><option value="">No milestone</option>{overview.milestones.filter((milestone) => String(milestone.phase) === String(taskForm.phase)).map((milestone) => <option key={milestone._id} value={milestone._id}>{milestone.title}</option>)}</select></label><label>Status<select value={taskForm.status} onChange={(event) => setTaskForm((form) => ({ ...form, status: event.target.value }))}>{['Todo', 'In Progress', 'Blocked', 'Completed'].map((status) => <option key={status}>{status}</option>)}</select></label><label>Due date<input type="date" value={taskForm.dueDate} onChange={(event) => setTaskForm((form) => ({ ...form, dueDate: event.target.value }))} /></label><label>Assignee<select value={taskForm.assignee} onChange={(event) => setTaskForm((form) => ({ ...form, assignee: event.target.value }))}><option value="">Unassigned</option><option value={overview.workload.owner.userId}>{overview.workload.owner.name} (project owner)</option></select></label><fieldset className="dependency-picker"><legend>Dependencies</legend>{overview.tasks.filter((task) => String(task._id) !== editingTask).length ? overview.tasks.filter((task) => String(task._id) !== editingTask).map((task) => <label key={task._id}><input type="checkbox" checked={taskForm.dependencies.includes(String(task._id))} onChange={(event) => setTaskForm((form) => ({ ...form, dependencies: event.target.checked ? [...form.dependencies, String(task._id)] : form.dependencies.filter((id) => id !== String(task._id)) }))} />{task.title} · {task.status}</label>) : <small>No other tasks to link.</small>}</fieldset><button className="progress-primary" disabled={saving}>{saving ? 'Saving…' : editingTask ? 'Save task' : 'Create task'}</button></form>}
        <div className="task-list">{overview.tasks.length ? overview.tasks.map((task) => <article key={task._id}><div className="task-list-main"><div className="task-title-row"><b>{task.title}</b><span className={`task-status status-${task.status.toLowerCase().replace(' ', '-')}`}>{task.status}</span></div><p>{overview.phases.find((phase) => String(phase._id) === String(task.phase))?.name || 'Phase'}{task.milestone ? ` · ${overview.milestones.find((item) => String(item._id) === String(task.milestone))?.title || 'Milestone'}` : ''} · Due {dateLabel(task.dueDate)} · {task.assignee?.name || 'Unassigned'}</p>{task.dependencies.length > 0 && <small>Depends on: {task.dependencies.map((id) => overview.tasks.find((item) => String(item._id) === String(id))?.title || 'Task').join(', ')}</small>}{task.waitingOnDependencies && <small className="task-warning">Waiting for dependencies to complete.</small>}{task.overdue && <small className="task-warning">Overdue</small>}</div><div className="progress-row-actions"><button type="button" aria-label={`Edit ${task.title}`} onClick={() => openEditTask(task)}><Pencil size={15} /></button><button type="button" aria-label={`Delete ${task.title}`} onClick={() => removeTask(task)}><Trash2 size={15} /></button></div></article>) : <p className="progress-muted">No tracked tasks.</p>}</div>
      </section>
      <div className="progress-columns"><section className="progress-section panel"><h2>Workload</h2><p className="progress-muted">Task counts from saved assignments. No collaborator capacity is assumed.</p><article className="workload-owner"><b>{overview.workload.owner.name} · {overview.workload.owner.assignedTasks} assigned</b><span>{Object.entries(overview.workload.owner.byStatus).map(([status, count]) => `${status}: ${count}`).join(' · ')}</span></article><article className="workload-owner"><b>{overview.workload.unassignedTasks} unassigned tasks</b></article></section><section className="progress-section panel"><h2>Insights and next actions</h2>{overview.insights.length ? <ul className="progress-insights">{overview.insights.map((insight, index) => <li key={`${insight.type}-${insight.taskId}-${index}`}>{insight.message}</li>)}</ul> : <p className="progress-muted">No overdue, blocked, or dependency-waiting tasks right now.</p>}</section></div>
    </>}
  </main>;
}
