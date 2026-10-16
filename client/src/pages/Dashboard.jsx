import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import Alert from '../components/Alert';
import SectionIcon from '../components/SectionIcon';
import HomeTopbar from '../components/HomeTopbar';
import { Spinner, SkeletonCards } from '../components/Loader';
import { openProjectReportPdf } from '../utils/projectReportPdf';


const emptyProject = {
  title: '',
  description: '',
  techStack: '',
  status: 'Planning',
};

export default function Dashboard() {
  const { user, logout, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const active = searchParams.get('section') || 'Home';
  const setActive = (section) => setSearchParams(section === 'Home' ? {} : { section });

  const [skills, setSkills] = useState(user.skills.join(', '));
  const [interests, setInterests] = useState(user.interests.join(', '));
  const [experience, setExperience] = useState(user.experience);
  const [projects, setProjects] = useState([]);
  const [discoverProjects, setDiscoverProjects] = useState([]);
  const [savedIdeas, setSavedIdeas] = useState([]);
  const [projectForm, setProjectForm] = useState(emptyProject);
  const [showProjectForm, setShowProjectForm] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);
  const [listLoading, setListLoading] = useState({ projects: true, discover: false, ideas: false });
  const setBusy = (key, value) => setListLoading((state) => ({ ...state, [key]: value }));

  const initials = user.name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const titles = {
    Home: `What will you create today, ${user.name.split(' ')[0]}?`,
    'My projects': 'Make your next project happen.',
    'Discover teams': 'Find people who match your ambition.',
    Messages: 'Your collaboration hub is ready.',
  };

  const loadProjects = async () => {
    try {
      const { data } = await api.get('/projects');
      setProjects(data.projects);
    } catch {
      setError('Could not load your projects.');
    } finally {
      setBusy('projects', false);
    }
  };

  const loadDiscoverProjects = async () => {
    setBusy('discover', true);
    try {
      const { data } = await api.get('/projects/explore');
      setDiscoverProjects(data.projects);
    } catch {
      setError('Could not load shared projects.');
    } finally {
      setBusy('discover', false);
    }
  };

  const loadSavedIdeas = async () => {
    setBusy('ideas', true);
    try {
      const { data } = await api.get('/ai/project-ideas/saved');
      setSavedIdeas(data.ideas);
    } catch {
      setError('Could not load your saved AI ideas.');
    } finally {
      setBusy('ideas', false);
    }
  };

  useEffect(() => {
    loadProjects();
    loadSavedIdeas();
  }, []);

  useEffect(() => {
    if (active === 'Discover teams') {
      loadDiscoverProjects();
    }

    if (active === 'Saved ideas') {
      loadSavedIdeas();
    }
  }, [active]);

  const saveProfile = async () => {
    setSaving(true);
    setError('');

    try {
      await api.put('/auth/profile', {
        skills: skills
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),

        interests: interests
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),

        experience,
      });

      await refreshUser();
      setSuccess('Profile updated successfully.');
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'Could not update your profile.'
      );
    } finally {
      setSaving(false);
    }
  };

  const createProject = async (event) => {
    event.preventDefault();

    setSaving(true);
    setError('');

    try {
      const { data } = await api.post('/projects', {
        ...projectForm,

        techStack: projectForm.techStack
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),
      });

      setProjects([data.project, ...projects]);
      setProjectForm(emptyProject);
      setShowProjectForm(false);
      setSuccess(data.message);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'Could not create project.'
      );
    } finally {
      setSaving(false);
    }
  };

  /* =========================
     MY PROJECTS
  ========================= */

  const projectView = (
    <section className="projects-view">

      <div className="projects-heading">

        <div className="section-title">
          <div className="section-icon">
            <SectionIcon
              name="projects"
              size={20}
            />
          </div>

          <div>
            <h2>My projects</h2>

            <p className="muted">
              Organise ideas, find contributors, and keep momentum.
            </p>
          </div>
        </div>

        <button
          className="primary-action"
          onClick={() =>
            setShowProjectForm(!showProjectForm)
          }
        >
          <SectionIcon
            name="addProject"
            size={18}
          />

          {showProjectForm
            ? 'Close form'
            : 'Add project'}
        </button>

      </div>

      {showProjectForm && (
        <form
          className="project-form panel"
          onSubmit={createProject}
        >

          <label>
            Project title

            <input
              required
              value={projectForm.title}
              onChange={(e) =>
                setProjectForm({
                  ...projectForm,
                  title: e.target.value,
                })
              }
              placeholder="e.g. AI Study Buddy"
            />
          </label>

          <label>
            Status

            <select
              value={projectForm.status}
              onChange={(e) =>
                setProjectForm({
                  ...projectForm,
                  status: e.target.value,
                })
              }
            >
              <option>Planning</option>
              <option>In Progress</option>
              <option>Completed</option>
            </select>
          </label>

          <label className="full">
            Description

            <textarea
              required
              minLength="10"
              value={projectForm.description}
              onChange={(e) =>
                setProjectForm({
                  ...projectForm,
                  description: e.target.value,
                })
              }
              placeholder="What are you building and who are you looking for?"
            />
          </label>

          <label className="full">
            Tech stack (comma-separated)

            <input
              value={projectForm.techStack}
              onChange={(e) =>
                setProjectForm({
                  ...projectForm,
                  techStack: e.target.value,
                })
              }
              placeholder="React, Node.js, MongoDB"
            />
          </label>

          <button
            disabled={saving}
            className="primary-action"
          >
            <SectionIcon
              name="addProject"
              size={18}
            />

            {saving
              ? <><Spinner /> Creating...</>
              : 'Create project'}
          </button>

        </form>
      )}

      <div className="project-list">

        {listLoading.projects ? (
          <SkeletonCards count={3} />
        ) : projects.length ? (
          projects.map((project) => (
            <article
              className="project-card"
              key={project._id}
            >

              <span
                className={`project-status ${project.status
                  .replaceAll(' ', '-')
                  .toLowerCase()}`}
              >
                {project.status}
              </span>

              <h3>{project.title}</h3>

              <p>{project.description}</p>

              <div className="chips">
                {project.techStack.map((tech) => (
                  <span key={tech}>
                    {tech}
                  </span>
                ))}
              </div>

            </article>
          ))
        ) : (

          <div className="empty-projects panel">

            <div className="section-icon">
              <SectionIcon
                name="projects"
                size={22}
              />
            </div>

            <h3>No projects yet</h3>

            <p>
              Start with an idea. Add your first
              project and invite the right people later.
            </p>

            <button
              className="text-button"
              onClick={() =>
                setShowProjectForm(true)
              }
            >
              Create your first project →
            </button>

          </div>

        )}

      </div>
    </section>
  );

  /* =========================
     DISCOVER TEAMS
  ========================= */

  const discoverView = (
    <section className="projects-view">

      <div className="projects-heading">

        <div className="section-title">

          <div className="section-icon">
            <SectionIcon
              name="teams"
              size={20}
            />
          </div>

          <div>
            <h2>Discover teams</h2>

            <p className="muted">
              Projects shared by other members
              of MentorX.
            </p>
          </div>

        </div>

      </div>

      <div className="project-list">

        {listLoading.discover ? (
          <SkeletonCards count={3} />
        ) : discoverProjects.length ? (

          discoverProjects.map((project) => (
            <article
              className="project-card"
              key={project._id}
            >

              <span
                className={`project-status ${project.status
                  .replaceAll(' ', '-')
                  .toLowerCase()}`}
              >
                {project.status}
              </span>

              <h3>{project.title}</h3>

              <p>{project.description}</p>

              <p className="project-owner">
                By <b>{project.owner?.name}</b>
                {' · '}
                {project.owner?.branch}
                {' · '}
                {project.owner?.experience}
              </p>

              <div className="chips">
                {project.techStack.map((tech) => (
                  <span key={tech}>
                    {tech}
                  </span>
                ))}
              </div>

            </article>
          ))

        ) : (

          <div className="empty-projects panel">

            <div className="section-icon">
              <SectionIcon
                name="teams"
                size={22}
              />
            </div>

            <h3>No shared projects yet</h3>

            <p>
              Be the first member to add a project.
            </p>

          </div>

        )}

      </div>

    </section>
  );

  const savedIdeasView = (
    <section className="projects-view saved-ideas-view">
      <div className="projects-heading">
        <div className="section-title">
          <div className="section-icon"><SectionIcon name="bookmark" size={20} /></div>
          <div>
            <h2>Saved AI ideas</h2>
            <p className="muted">Ideas you saved from the AI Project Mentor.</p>
          </div>
        </div>
        <button className="primary-action" onClick={() => navigate('/project-mentor/idea-generator')}>Open AI Mentor</button>
      </div>
      <div className="project-list">
        {listLoading.ideas ? <SkeletonCards count={3} /> : savedIdeas.length ? savedIdeas.map((idea) => (
          <article className="project-card saved-idea-card" key={idea._id}>
            <span className="project-status in-progress">{idea.personalizedMatch?.overallScore || 0}% match</span>
            <h3>{idea.title}</h3>
            <p>{idea.description}</p>
            <p className="saved-idea-meta">{idea.difficulty} · {idea.estimatedDuration} · {idea.estimatedBudget}</p>
            <div className="chips">{idea.technologyStack?.slice(0, 4).map((tech) => <span key={tech}>{tech}</span>)}</div>
            <button className="text-button saved-report-button" onClick={() => openProjectReportPdf(idea).catch(() => {})}>Open report</button>
          </article>
        )) : (
          <div className="empty-projects panel">
            <div>✦</div><h3>No saved ideas yet</h3>
            <p>Generate personalized ideas in AI Project Mentor, then click Save idea.</p>
            <button className="text-button" onClick={() => navigate('/project-mentor/idea-generator')}>Generate ideas →</button>
          </div>
        )}
      </div>
    </section>
  );

  /* =========================
     HOME
  ========================= */

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  const firstName = user.name.split(' ')[0];

  const profileChecks = [
    user.skills.length > 0,
    user.interests.length > 0,
    Boolean(user.experience),
    Boolean(user.college),
    Boolean(user.branch),
    Boolean(user.graduationYear),
  ];
  const completeness = Math.round((profileChecks.filter(Boolean).length / profileChecks.length) * 100);

  const journey = [
    { key: 'idea', icon: 'sparkles', label: 'Idea', hint: savedIdeas.length ? `${savedIdeas.length} saved` : 'Generate', done: savedIdeas.length > 0, to: '/project-mentor/idea-generator' },
    { key: 'problem', icon: 'details', label: 'Problem', hint: 'Statement', done: false, to: '/project-mentor/problem-statement' },
    { key: 'research', icon: 'research', label: 'Research', hint: 'Find papers', done: false, to: '/project-mentor/research-papers' },
    { key: 'team', icon: 'teams', label: 'Team', hint: 'Discover', done: false, section: 'Discover teams' },
    { key: 'build', icon: 'projects', label: 'Build', hint: projects.length ? `${projects.length} active` : 'Create', done: projects.length > 0, section: 'My projects' },
  ];
  const currentStep = journey.findIndex((step) => !step.done);
  const goStep = (step) => (step.to ? navigate(step.to) : setActive(step.section));

  const notifications = [
    completeness < 100 && { title: 'Complete your profile', text: `Your profile is ${completeness}% complete.`, run: () => document.getElementById('profile-editor')?.scrollIntoView({ behavior: 'smooth' }) },
    !savedIdeas.length && { title: 'Generate your first ideas', text: 'Ask the AI Project Mentor for ideas that fit your skills.', run: () => navigate('/project-mentor/idea-generator') },
    savedIdeas.length > 0 && { title: `${savedIdeas.length} saved idea${savedIdeas.length > 1 ? 's' : ''} ready`, text: 'Turn one into a problem statement.', run: () => navigate('/project-mentor/problem-statement') },
    projects.length > 0 && { title: 'Check project feasibility', text: 'See how realistic your project is.', run: () => navigate('/project-mentor/feasibility') },
    !projects.length && { title: 'Create your first project', text: 'Share an idea and build the team it needs.', run: () => setActive('My projects') },
  ].filter(Boolean);

  const nextSteps = [
    !savedIdeas.length && { icon: 'sparkles', title: 'Generate your first project ideas', text: 'Let the AI Project Mentor suggest ideas that fit your skills.', label: 'Open AI Mentor', run: () => navigate('/project-mentor/idea-generator') },
    savedIdeas.length > 0 && { icon: 'details', title: 'Turn a saved idea into a problem statement', text: `You have ${savedIdeas.length} saved idea${savedIdeas.length > 1 ? 's' : ''} ready to develop.`, label: 'Write statement', run: () => navigate('/project-mentor/problem-statement') },
    { icon: 'research', title: 'Ground your project in research', text: 'Find real papers from OpenAlex, arXiv, PubMed and more.', label: 'Find papers', run: () => navigate('/project-mentor/research-papers') },
    !projects.length && { icon: 'addProject', title: 'Create your first project', text: 'Share an idea and build the team it needs.', label: 'Add project', run: () => setActive('My projects') },
    completeness < 100 && { icon: 'profile', title: 'Complete your profile', text: 'A complete profile helps teammates find you.', label: 'Edit profile', run: () => document.getElementById('profile-editor')?.scrollIntoView({ behavior: 'smooth' }) },
  ].filter(Boolean).slice(0, 3);

  const homeView = (
    <div className="dx">

      {/* HERO */}
      <section className="dx-hero">
        <div className="dx-hero-copy">
          <span className="dx-date"><i /> {today}</span>
          <h2>{greeting}, {firstName}</h2>
          <p>
            Turn your ideas into real projects with AI. Get personalized project ideas,
            research grounding, and step-by-step guidance to build what matters.
          </p>
        </div>
        <div className="dx-hero-actions">
          <button type="button" className="dx-btn ghost" onClick={() => setActive('My projects')}>
            <SectionIcon name="projects" size={16} /> View my projects
          </button>
          <button type="button" className="dx-btn solid" onClick={() => navigate('/project-mentor/idea-generator')}>
            <SectionIcon name="sparkles" size={16} /> Start with AI Mentor
          </button>
        </div>
      </section>

      {/* STATS */}
      <section className="dx-stats">
        <button type="button" className="dx-stat" onClick={() => setActive('My projects')}>
          <span className="dx-stat-top"><em>Active projects</em><span className="dx-stat-icon"><SectionIcon name="projects" size={16} /></span></span>
          <b>{projects.length}</b>
          <small>{projects.filter((p) => p.status === 'In Progress').length} in progress</small>
        </button>
        <button type="button" className="dx-stat" onClick={() => setActive('Saved ideas')}>
          <span className="dx-stat-top"><em>Saved ideas</em><span className="dx-stat-icon"><SectionIcon name="bookmark" size={16} /></span></span>
          <b>{savedIdeas.length}</b>
          <small>From AI Project Mentor</small>
        </button>
        <div className="dx-stat">
          <span className="dx-stat-top"><em>Skills &amp; interests</em><span className="dx-stat-icon"><SectionIcon name="skills" size={16} /></span></span>
          <b>{user.skills.length + user.interests.length}</b>
          <small>{user.experience} level</small>
        </div>
        <div className="dx-stat">
          <span className="dx-stat-top"><em>Profile strength</em><span className="dx-stat-icon"><SectionIcon name="profile" size={16} /></span></span>
          <b>{completeness}<sup>%</sup></b>
          <span className="dx-meter"><span style={{ width: `${completeness}%` }} /></span>
        </div>
      </section>

      {/* JOURNEY */}
      <section className="dx-card dx-journey">
        <div className="dx-card-head">
          <div>
            <h3>Your project journey</h3>
            <p>Move from a first idea to a running project, one step at a time.</p>
          </div>
          <span className="dx-legend"><i className="done" /> Done <i className="now" /> Next <i /> Upcoming</span>
        </div>
        <ol className="dx-steps">
          {journey.map((step, index) => (
            <li key={step.key} className={step.done ? 'done' : index === currentStep ? 'now' : ''}>
              <button type="button" onClick={() => goStep(step)}>
                <span className="dx-step-dot">{step.done ? '✓' : <SectionIcon name={step.icon} size={18} />}</span>
                <b>{step.label}</b>
                <small>{step.hint}</small>
              </button>
            </li>
          ))}
        </ol>
      </section>

      {/* MAIN GRID */}
      <section className="dx-grid">
        <div className="dx-col">
          <div className="dx-section-head">
            <h3>Recent projects <span className="dx-count">{projects.length}</span></h3>
            <button type="button" className="text-button" onClick={() => setActive('My projects')}>All projects →</button>
          </div>

          {listLoading.projects ? (
            <SkeletonCards count={2} />
          ) : projects.length ? (
            <div className="dx-projects">
              {projects.slice(0, 3).map((project) => (
                <article className="dx-project" key={project._id}>
                  <div className="dx-project-main">
                    <div className="dx-project-title">
                      <h4>{project.title}</h4>
                      <span className={`project-status ${project.status.replaceAll(' ', '-').toLowerCase()}`}>{project.status}</span>
                    </div>
                    <p>{project.description}</p>
                    <div className="dx-tags">
                      {project.techStack.slice(0, 5).map((tech) => <span key={tech}>{tech}</span>)}
                    </div>
                  </div>
                  <div className="dx-project-side">
                    <span className="dx-progress"><span style={{ width: project.status === 'Completed' ? '100%' : project.status === 'In Progress' ? '55%' : '15%' }} /></span>
                    <small>{project.updatedAt ? `Updated ${new Date(project.updatedAt).toLocaleDateString()}` : project.status}</small>
                    <button type="button" className="dx-btn ghost small" onClick={() => setActive('My projects')}>Open ↗</button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="dx-empty">
              <SectionIcon name="projects" size={24} />
              <h4>No projects yet</h4>
              <p>Start with an idea. Add your first project and invite the right people later.</p>
              <button type="button" className="dx-btn solid small" onClick={() => setActive('My projects')}>Create a project</button>
            </div>
          )}

          {/* PROFILE EDITOR */}
          <article className="dx-card" id="profile-editor">
            <div className="dx-card-head">
              <div>
                <h3>Skills, interests &amp; experience</h3>
                <p>Keep your profile current. Separate multiple values with commas.</p>
              </div>
            </div>
            <div className="dx-form">
              <label>Skills
                <input value={skills} onChange={(e) => setSkills(e.target.value)} placeholder="React, Node.js, UI design" />
              </label>
              <label>Interests
                <input value={interests} onChange={(e) => setInterests(e.target.value)} placeholder="AI, Open source, Web3" />
              </label>
              <label>Experience level
                <select value={experience} onChange={(e) => setExperience(e.target.value)}>
                  <option>Beginner</option>
                  <option>Intermediate</option>
                  <option>Advanced</option>
                </select>
              </label>
              <button type="button" className="dx-btn solid" onClick={saveProfile} disabled={saving}>
                {saving ? <><Spinner /> Saving...</> : 'Save profile'}
              </button>
            </div>
            {user.skills.length > 0 && (
              <div className="dx-tags">{user.skills.map((skill) => <span key={skill}>{skill}</span>)}</div>
            )}
          </article>
        </div>

        <aside className="dx-col dx-side">
          {/* PROFILE */}
          <article className="dx-card dx-profile">
            <span className="avatar xl">{initials}</span>
            <div>
              <h4>{user.name}</h4>
              <p>{user.branch} · {user.college}</p>
              <small>Class of {user.graduationYear} · Trust score {user.trustScore}</small>
            </div>
          </article>

          {/* NEXT STEPS */}
          <article className="dx-card">
            <div className="dx-card-head">
              <div><h3>Suggested next steps</h3><p>Based on your workspace activity.</p></div>
              <span className="dx-count">{nextSteps.length}</span>
            </div>
            <ul className="dx-next">
              {nextSteps.map((item) => (
                <li key={item.title}>
                  <span className="dx-next-icon"><SectionIcon name={item.icon} size={17} /></span>
                  <div>
                    <b>{item.title}</b>
                    <p>{item.text}</p>
                    <button type="button" className="text-button" onClick={item.run}>{item.label} →</button>
                  </div>
                </li>
              ))}
            </ul>
          </article>

          {/* SAVED IDEAS */}
          <article className="dx-card">
            <div className="dx-card-head">
              <div><h3>Saved ideas</h3></div>
              <button type="button" className="text-button" onClick={() => setActive('Saved ideas')}>View all →</button>
            </div>
            {savedIdeas.length ? (
              <ul className="dx-ideas">
                {savedIdeas.slice(0, 3).map((idea) => (
                  <li key={idea._id}>
                    <button type="button" onClick={() => openProjectReportPdf(idea).catch(() => {})}>
                      <b>{idea.title}</b>
                      <small>{idea.personalizedMatch?.overallScore || 0}% match · {idea.difficulty}</small>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="dx-muted">Ideas you save from the AI Project Mentor will appear here.</p>
            )}
          </article>
        </aside>
      </section>
    </div>
  );

  return (
    <main className="page-main dashboard-page">

      {/* WORKSPACE */}

      <section className="workspace">

        {active === 'Home' ? (
          <HomeTopbar user={user} initials={initials} projects={projects} savedIdeas={savedIdeas} notifications={notifications} navigate={navigate} setActive={setActive} />
        ) : (
        <header className="topbar">

          <div>

            <p className="eyebrow">
              {active.toUpperCase()}
              {' · '}
              YOUR COLLABORATION SPACE
            </p>

            <h1>
              {titles[active]}
              <span>✨</span>
            </h1>

          </div>

          <div className="top-actions">

            <button
              className="icon-button"
              aria-label="Search"
            >
              ⌕
            </button>

            <button
              className="icon-button"
              aria-label="Notifications"
            >
              ♧
            </button>

            <span className="avatar large">
              {initials}
            </span>

          </div>

        </header>
        )}

        <Alert
          error={error}
          success={success}
        />

        {active === 'My projects'
          ? projectView
          : active === 'Saved ideas'
            ? savedIdeasView
          : active === 'Discover teams'
            ? discoverView
            : homeView}

      </section>

    </main>
  );
}
