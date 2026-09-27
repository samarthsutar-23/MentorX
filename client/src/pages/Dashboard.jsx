import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { THEME_OPTIONS, useTheme } from '../context/ThemeContext';
import api from '../services/api';
import Alert from '../components/Alert';
import SectionIcon from '../components/SectionIcon';

const menu = [
  ['home', 'Home'],
  ['projects', 'My projects'],
  ['bookmark', 'Saved ideas'],
  ['teams', 'Discover teams'],
  ['sparkles', 'AI Project Mentor'],
  ['details', 'Feasibility analysis'],
  ['research', 'Research Papers'],
  ['details', 'Problem statements'],
  ['messages', 'Messages'],
];

const emptyProject = {
  title: '',
  description: '',
  techStack: '',
  status: 'Planning',
};

export default function Dashboard() {
  const { user, logout, refreshUser } = useAuth();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();

  const [active, setActive] = useState('Home');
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
    }
  };

  const loadDiscoverProjects = async () => {
    try {
      const { data } = await api.get('/projects/explore');
      setDiscoverProjects(data.projects);
    } catch {
      setError('Could not load shared projects.');
    }
  };

  const loadSavedIdeas = async () => {
    try {
      const { data } = await api.get('/ai/project-ideas/saved');
      setSavedIdeas(data.ideas);
    } catch {
      setError('Could not load your saved AI ideas.');
    }
  };

  useEffect(() => {
    loadProjects();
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
              ? 'Creating...'
              : 'Create project'}
          </button>

        </form>
      )}

      <div className="project-list">

        {projects.length ? (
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

        {discoverProjects.length ? (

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
        {savedIdeas.length ? savedIdeas.map((idea) => (
          <article className="project-card saved-idea-card" key={idea._id}>
            <span className="project-status in-progress">{idea.personalizedMatch?.overallScore || 0}% match</span>
            <h3>{idea.title}</h3>
            <p>{idea.description}</p>
            <p className="saved-idea-meta">{idea.difficulty} · {idea.estimatedDuration} · {idea.estimatedBudget}</p>
            <div className="chips">{idea.technologyStack?.slice(0, 4).map((tech) => <span key={tech}>{tech}</span>)}</div>
            <button className="text-button saved-report-button" onClick={() => navigate(`/project-mentor/report/${idea._id}`)}>Open report</button>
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

  const homeView = (
    <>
      <section className="hero-card">

        <div>

          <span className="pill">
            YOUR COLLABORATOR PROFILE
          </span>

          <h2>
            Ready to build something
            <br />
            worth sharing?
          </h2>

          <p>
            Keep your skills and interests current
            so the right opportunities can find you.
          </p>

          <button
            onClick={() =>
              document
                .getElementById('profile-editor')
                .scrollIntoView({
                  behavior: 'smooth',
                })
            }
          >
            Update my profile
          </button>

        </div>

        <div className="hero-orbit">

          <div className="orbit-main">
            <SectionIcon
              name="projects"
              size={28}
            />
          </div>

          <span className="orbit-dot dot-one">
            ◉
          </span>

          <span className="orbit-dot dot-two">
            ◆
          </span>

          <span className="orbit-dot dot-three">
            ✦
          </span>

        </div>

      </section>

      <section className="dashboard-grid">

        {/* PROFILE SNAPSHOT */}

        <article className="panel profile-summary">

          <div className="panel-title">

            <div className="section-title">

              <div className="section-icon">
                <SectionIcon
                  name="profile"
                  size={18}
                />
              </div>

              <h3>Profile snapshot</h3>

            </div>

            <span className="status">
              ● Complete
            </span>

          </div>

          <div className="identity">

            <span className="avatar xl">
              {initials}
            </span>

            <div>

              <h3>{user.name}</h3>

              <p>
                {user.branch} · {user.college}
              </p>

            </div>

          </div>

          <div className="stat-row">

            <div>
              <b>{user.experience}</b>
              <small>Level</small>
            </div>

            <div>
              <b>{user.trustScore}</b>
              <small>Trust score</small>
            </div>

            <div>
              <b>{user.graduationYear}</b>
              <small>Graduates</small>
            </div>

          </div>

        </article>

        {/* PROFILE EDITOR */}

        <article
          className="panel"
          id="profile-editor"
        >

          <div className="panel-title">

            <div className="section-title">

              <div className="section-icon">
                <SectionIcon
                  name="skills"
                  size={18}
                />
              </div>

              <h3>
                Skills, interests & experience
              </h3>

            </div>

          </div>

          <p className="muted">
            Keep your profile current.
            Enter multiple skills or interests
            separated by commas.
          </p>

          <label className="dark-label">
            Skills

            <input
              value={skills}
              onChange={(e) =>
                setSkills(e.target.value)
              }
              placeholder="React, Node.js, UI design"
            />

          </label>

          <label className="dark-label">
            Interests

            <input
              value={interests}
              onChange={(e) =>
                setInterests(e.target.value)
              }
              placeholder="AI, Open source, Web3"
            />

          </label>

          <label className="dark-label">
            Experience level

            <select
              value={experience}
              onChange={(e) =>
                setExperience(e.target.value)
              }
            >
              <option>Beginner</option>
              <option>Intermediate</option>
              <option>Advanced</option>
            </select>

          </label>

          <button
            className="save-button"
            onClick={saveProfile}
            disabled={saving}
          >
            {saving
              ? 'Saving...'
              : 'Save profile'}
          </button>

          <div className="chips">

            {user.skills.map((skill) => (
              <span key={skill}>
                {skill}
              </span>
            ))}

          </div>

        </article>

        {/* PROJECT PROGRESS */}

        <article className="panel activity">

          <div className="panel-title">

            <div className="section-title">

              <div className="section-icon">
                <SectionIcon
                  name="projects"
                  size={18}
                />
              </div>

              <h3>Project progress</h3>

            </div>

            <span>→</span>

          </div>

          <div className="suggestion-icon">
            <SectionIcon
              name="projects"
              size={22}
            />
          </div>

          <h3>
            {projects.length
              ? `${projects.length} project${
                  projects.length > 1
                    ? 's'
                    : ''
                } in your space`
              : 'Create your first project'}
          </h3>

          <p>
            {projects.length
              ? 'Open My projects to update or add another project.'
              : 'Share an idea and build the team it needs.'}
          </p>

          <button
            className="text-button"
            onClick={() =>
              setActive('My projects')
            }
          >
            Go to My projects →
          </button>

        </article>

      </section>
    </>
  );

  const selectedTheme = THEME_OPTIONS.find(
    (option) => option.value === theme
  );

  return (
    <main className="app-shell">

      {/* SIDEBAR */}

      <aside className="sidebar">

        <div className="app-logo">

          <img
            src="/favicon.svg"
          alt="Mentox"
          />

          <span>
            MentorX
          </span>

        </div>

        <nav>

          {menu.map(([icon, item]) => (

            <button
              className={
                active === item
                  ? 'nav-item active'
                  : 'nav-item'
              }
              key={item}
              onClick={() => {
                if (item === 'AI Project Mentor') {
                  navigate('/project-mentor/idea-generator');
                  return;
                }
                if (item === 'Feasibility analysis') {
                  navigate('/project-mentor/feasibility');
                  return;
                }
                if (item === 'Problem statements') {
                  navigate('/project-mentor/problem-statement');
                  return;
                }
                if (item === 'Research Papers') {
                  navigate('/project-mentor/research-papers');
                  return;
                }
                setActive(item);
              }}
            >

              <i>
                <SectionIcon
                  name={icon}
                  size={19}
                />
              </i>

              <span>
                {item}
              </span>

            </button>

          ))}

        </nav>

        <div className="sidebar-bottom">

          {/* APPEARANCE */}

          <div className="appearance-control">

            <label htmlFor="appearance-select">
              Appearance
            </label>

            <div className="appearance-select-wrap">

              <span aria-hidden="true">
                {selectedTheme?.icon}
              </span>

              <select
                id="appearance-select"
                value={theme}
                onChange={(event) =>
                  setTheme(event.target.value)
                }
                aria-label="Appearance theme"
              >

                {THEME_OPTIONS.map(
                  (option) => (
                    <option
                      key={option.value}
                      value={option.value}
                    >
                      {option.label}
                    </option>
                  )
                )}

              </select>

            </div>

          </div>

          {/* USER */}

          <div className="mini-user">

            <span className="avatar">
              {initials}
            </span>

            <div>
              <b>{user.name}</b>
              <small>Online</small>
            </div>

            <button
              title="Log out"
              onClick={logout}
            >
              ↪
            </button>

          </div>

        </div>

      </aside>

      {/* WORKSPACE */}

      <section className="workspace">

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
