import { useEffect, useMemo, useState } from 'react';
import { Award, BriefcaseBusiness, CheckCircle2, CircleAlert, RefreshCw, Search, Sparkles, Target, Users, XCircle } from 'lucide-react';
import api from '../services/api';
import { getApiErrorMessage } from '../services/apiErrors';
import './roleRecommendations.css';

const pct = value => `${Math.round(Number(value) || 0)}%`;
const labelClass = value => String(value || '').toLowerCase().replace(/\s+/g, '-');
export default function RoleRecommendation() {
  const [projects, setProjects] = useState([]); const [projectId, setProjectId] = useState('');
  const [workspace, setWorkspace] = useState(null); const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false);
  const [error, setError] = useState(''); const [message, setMessage] = useState(''); const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('All'); const [levelFilter, setLevelFilter] = useState('All');
  const [tab, setTab] = useState('members');
  const project = projects.find(item => String(item._id) === projectId);

  const loadProjects = async () => {
    const { data } = await api.get('/projects', { skipGlobalLoading: true });
    const items = data.projects || []; setProjects(items); if (!projectId && items[0]) setProjectId(String(items[0]._id));
  };
  const loadWorkspace = async (id = projectId) => {
    if (!id) return;
    const { data } = await api.get(`/role-recommendations/${id}`, { skipGlobalLoading: true });
    setWorkspace(data);
  };
  useEffect(() => { loadProjects().catch(err => setError(getApiErrorMessage(err, 'Could not load projects.'))).finally(() => setLoading(false)); }, []);
  useEffect(() => { if (!projectId) { setWorkspace(null); return; } let live = true; setLoading(true); setError(''); loadWorkspace(projectId).catch(err => { if (live) setError(getApiErrorMessage(err, 'Could not load role recommendations.')); }).finally(() => { if (live) setLoading(false); }); return () => { live = false; }; }, [projectId]);

  const runAction = async (action, successText) => { setBusy(true); setError(''); setMessage(''); try { await action(); await loadWorkspace(); setMessage(successText); } catch (err) { setError(getApiErrorMessage(err, 'The action could not be completed.')); } finally { setBusy(false); } };
  const generateRoles = () => runAction(() => api.post(`/role-recommendations/${projectId}/roles/generate`), 'Project-specific roles generated. Review them below before running member analysis.');
  const analyze = () => runAction(() => api.post(`/role-recommendations/${projectId}/analyze`), 'Role suitability analysis completed.');
  const assign = (rec, assignmentType = 'primary') => runAction(() => api.post(`/role-recommendations/${projectId}/assignments`, { roleId: rec.roleId?._id || rec.roleId, memberId: rec.memberId?._id || rec.memberId, assignmentType }), `${rec.memberId?.name || 'Member'} assigned as ${assignmentType} role.`);
  const reject = rec => runAction(() => api.patch(`/role-recommendations/recommendations/${rec._id}/status`, { status: 'rejected' }), 'Recommendation rejected.');
  const removeAssignment = id => runAction(() => api.delete(`/role-recommendations/assignments/${id}`), 'Assignment removed.');

  const members = workspace?.members || []; const roles = workspace?.roles || []; const recommendations = workspace?.recommendations || []; const assignments = workspace?.assignments || [];
  const topByMember = useMemo(() => members.map(member => {
    const rows = recommendations.filter(row => String(row.memberId?._id || row.memberId) === String(member._id)).sort((a,b) => b.suitabilityScore-a.suitabilityScore);
    return { member, rows, primary: rows.find(row => row.recommendationStatus !== 'rejected') || rows[0] };
  }), [members, recommendations]);
  const roleCoverage = roles.map(role => {
    const assigned = assignments.filter(item => String(item.roleId?._id || item.roleId) === String(role._id));
    const ranked = recommendations.filter(item => String(item.roleId?._id || item.roleId) === String(role._id)).sort((a,b) => b.suitabilityScore-a.suitabilityScore);
    const best = ranked[0]; const status = assigned.length ? 'Covered' : best && best.suitabilityScore >= 70 ? 'Recommended' : best && best.suitabilityScore >= 50 ? 'Partial' : 'Unfilled';
    return { role, assigned, best, status };
  });
  const covered = roleCoverage.filter(row => row.status === 'Covered').length;
  const partial = roleCoverage.filter(row => row.status === 'Partial').length;
  const unfilled = roleCoverage.filter(row => row.status === 'Unfilled').length;
  const coverage = roles.length ? Math.round(covered / roles.length * 100) : 0;
  const filteredRows = recommendations.filter(row => {
    const memberName = row.memberId?.name || '';
    const roleName = row.roleId?.roleName || '';
    return (!search || `${memberName} ${roleName}`.toLowerCase().includes(search.toLowerCase())) && (roleFilter === 'All' || roleName === roleFilter) && (levelFilter === 'All' || row.suitabilityLevel === levelFilter);
  }).sort((a,b) => b.suitabilityScore-a.suitabilityScore);

  if (loading && !projects.length) return <main className="role-page"><p>Loading Role Recommendation…</p></main>;
  if (!projects.length) return <main className="role-page"><header className="role-heading"><span className="eyebrow">PHASE 2 · AI TEAM MATCHMAKER</span><h1>Role recommendation</h1><p>Create a project first to identify roles and evaluate its contributors.</p></header></main>;
  return <main className="role-page">
    <header className="role-heading"><div><span className="eyebrow">PHASE 2 · AI TEAM MATCHMAKER</span><h1>AI-powered role recommendation</h1><p>Discover the responsibilities your project needs and see where each contributor can make the strongest impact.</p></div><label className="role-project-picker">Project<select value={projectId} onChange={event => setProjectId(event.target.value)}>{projects.map(item => <option key={item._id} value={item._id}>{item.title}</option>)}</select></label></header>
    {error && <div className="role-alert error"><CircleAlert size={17}/>{error}</div>}{message && <div className="role-alert success"><CheckCircle2 size={17}/>{message}</div>}
    <section className="role-intro panel"><div className="role-intro-icon"><Sparkles size={20}/></div><div><b>{project?.title || 'Selected project'}</b><p>{project?.description}</p><small>{workspace?.memberSource || 'Contributor data is loaded from existing project records.'}</small></div><div className="role-intro-actions"><button className="role-btn primary" disabled={busy} onClick={generateRoles}><Sparkles size={16}/>{roles.length ? 'Regenerate roles' : 'Identify project roles'}</button><button className="role-btn" disabled={busy || !roles.length} onClick={analyze}><Target size={16}/>Analyze members</button></div></section>
    <div className="role-notice"><CircleAlert size={16}/><span>Profile skills and experience are self-reported. The current app does not store verified per-skill proficiency or member availability; unknown information is not treated as a skill failure.</span></div>
    <section className="role-metrics">
      <article className="panel role-metric"><div className="role-metric-head"><span>Contributors</span><i><Users size={15}/></i></div><b>{members.length}</b><small>Owner + task assignees</small></article>
      <article className="panel role-metric"><div className="role-metric-head"><span>Identified roles</span><i><BriefcaseBusiness size={15}/></i></div><b>{roles.length}</b><small>AI generated for this project</small></article>
      <article className="panel role-metric good"><div className="role-metric-head"><span>Assigned roles</span><i><CheckCircle2 size={15}/></i></div><b>{covered}</b><small>Approved by project owner</small></article>
      <article className="panel role-metric warn"><div className="role-metric-head"><span>Unfilled roles</span><i><CircleAlert size={15}/></i></div><b>{unfilled + partial}</b><small>{partial} partial · {unfilled} unfilled</small></article>
      <article className="panel role-metric"><div className="role-metric-head"><span>Role coverage</span><i><Award size={15}/></i></div><b>{pct(coverage)}</b><div className="role-progress"><i style={{width:`${coverage}%`}}/></div></article>
    </section>
    <section className="role-toolbar panel"><div className="role-tabs"><button className={tab==='members'?'active':''} onClick={()=>setTab('members')}><Users size={14}/>Member recommendations<em>{filteredRows.length}</em></button><button className={tab==='roles'?'active':''} onClick={()=>setTab('roles')}><Target size={14}/>Role coverage<em>{roles.length}</em></button><button className={tab==='assignments'?'active':''} onClick={()=>setTab('assignments')}><BriefcaseBusiness size={14}/>Assignments<em>{assignments.length}</em></button></div><div className="role-filters"><label><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search member or role"/></label><select value={roleFilter} onChange={e=>setRoleFilter(e.target.value)}><option>All</option>{roles.map(role=><option key={role._id}>{role.roleName}</option>)}</select><select value={levelFilter} onChange={e=>setLevelFilter(e.target.value)}><option>All</option>{['Excellent Fit','Good Fit','Moderate Fit','Low Fit'].map(level=><option key={level}>{level}</option>)}</select></div></section>
    {tab==='members' && <section className="role-section"><div className="role-section-title"><div><span className="eyebrow">MEMBER-WISE ANALYSIS</span><h2>Best-fit recommendations</h2></div><span>{recommendations.length} comparisons</span></div>
      {!roles.length && <div className="role-empty panel">Start by identifying roles for this project. AI will use the saved project description, technology stack, roadmap and tasks.</div>}
      {roles.length>0 && !recommendations.length && <div className="role-empty panel">Project roles are ready. Select <b>Analyze members</b> to calculate suitability scores.</div>}
      <div className="role-rec-grid">{filteredRows.map(row=>{const role=row.roleId||{};const member=row.memberId||{};return <article className={`role-rec-card panel ${labelClass(row.suitabilityLevel)}`} key={row._id}><div className="role-rec-top"><div className="role-avatar">{(member.name||'M').split(' ').map(x=>x[0]).slice(0,2).join('').toUpperCase()}</div><div className="role-rec-person"><b>{member.name||'Project member'}</b><small>{member.branch||'Branch not provided'} · {member.experience||'Experience unknown'}</small></div><strong className="role-score" style={{'--score': Math.max(0, Math.min(100, Number(row.suitabilityScore) || 0))}} title={`Suitability ${pct(row.suitabilityScore)}`}><span>{pct(row.suitabilityScore)}</span></strong></div><div className="role-rec-role"><span>Recommended role</span><b>{role.roleName||'Project role'}</b><em className={`role-fit ${labelClass(row.suitabilityLevel)}`}>{row.suitabilityLevel}</em></div><div className="role-meter"><i style={{width:`${row.suitabilityScore}%`}}/></div><p className="role-explanation">{row.explanation}</p><div className="role-chip-group"><b>Matching skills</b>{row.matchingSkills?.length?row.matchingSkills.map(skill=><span key={skill}>{skill}</span>):<small>No matching skills declared in profile.</small>}</div><div className="role-chip-group missing"><b>Skills to develop</b>{row.missingSkills?.length?row.missingSkills.map(skill=><span key={skill}>{skill}</span>):<small>No specific missing skills inferred.</small>}</div><div className="role-rec-foot"><small>{row.confidence} confidence · {pct(row.dataCoverage)} profile data coverage</small><div><button className="role-btn small" disabled={busy||row.recommendationStatus==='rejected'} onClick={()=>assign(row,'primary')}>Accept & assign</button><button className="role-icon-btn" title="Reject recommendation" disabled={busy} onClick={()=>reject(row)}><XCircle size={17}/></button></div></div></article>})}</div>
    </section>}
    {tab==='roles' && <section className="role-section"><div className="role-section-title"><div><span className="eyebrow">PROJECT ROLE DISTRIBUTION</span><h2>Coverage and shortages</h2></div></div><div className="role-coverage-list">{roleCoverage.map(({role,assigned,best,status})=><article className="panel role-coverage-card" key={role._id}><div><span className="role-fit">{role.importance} priority</span><h3>{role.roleName}</h3><p>{role.description}</p><div className="role-chip-group">{role.requiredSkills?.map(skill=><span key={skill.name}>{skill.name} · {skill.requiredLevel}</span>)}</div></div><div className="role-coverage-status"><em className={`role-fit ${labelClass(status)}`}>{status}</em><b>{assigned.length?assigned.map(item=>item.memberId?.name).filter(Boolean).join(', '):best?`${best.memberId?.name||'Contributor'} · ${pct(best.suitabilityScore)} fit`:'No suitable recommendation'}</b><small>{role.associatedTasks?.length||0} related tasks identified</small></div></article>)}</div></section>}
    {tab==='assignments' && <section className="role-section"><div className="role-section-title"><div><span className="eyebrow">APPROVED RESPONSIBILITIES</span><h2>Current role assignments</h2></div></div>{!assignments.length?<div className="role-empty panel">No roles have been assigned yet. Accept a recommendation to create an assignment.</div>:<div className="role-assignment-list">{assignments.map(item=><article className="panel" key={item._id}><div className="role-assignment-icon"><BriefcaseBusiness size={19}/></div><div><b>{item.memberId?.name||'Member'}</b><p>{item.roleId?.roleName||'Project role'} · {item.assignmentType} role</p></div><button className="role-btn danger small" disabled={busy} onClick={()=>removeAssignment(item._id)}>Remove</button></article>)}</div>}</section>}
    <details className="role-method panel"><summary>How is suitability calculated?</summary><p>Scores are calculated on the backend using required skill compatibility (35%), broad profile experience as a proficiency proxy (20%), experience alignment (15%), project/domain relevance (10%) and role interest (10%). Availability is not in the current profile model, so its 10% weight is excluded and the other available factors are normalized. Missing profile data is excluded rather than scored as zero. Scores are indicative, not verified assessments.</p><p>Role coverage is marked Covered only after an authorized user accepts an assignment. Recommended and Partial indicate the strongest available suggestion, not an approved assignment.</p></details>
  </main>;
}
