import { Fragment, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import Alert from '../components/Alert';
import SectionIcon from '../components/SectionIcon';
import HomeTopbar from '../components/HomeTopbar';
import HomeButton from '../components/HomeButton';
import { Bookmark, ChevronRight, FileText, FolderKanban, UserRound, Wrench } from 'lucide-react';
import './Dashboard.css';

const emptyProject = {
  title: '',
  description: '',
  techStack: '',
  status: 'Planning',
};

function getTechStack(value) {
  const items = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[+,]/) : [];
  return items.map((item) => String(item).trim()).filter(Boolean);
}

export default function Dashboard() {
  const { user, refreshUser } = useAuth();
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
  const [invitationNotifications, setInvitationNotifications] = useState([]);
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
    'Saved ideas': 'Develop the ideas you want to take further.',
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

  const loadInvitationNotifications = async () => {
    try {
      const { data } = await api.get('/team-matching/notifications', { skipGlobalLoading: true });
      setInvitationNotifications(data.notifications || []);
    } catch {
      // Invitation notifications are additive; retain the dashboard when unavailable.
    }
  };

  useEffect(() => {
    loadProjects();
    loadInvitationNotifications();
  }, []);

  useEffect(() => {
    if (active === 'Discover teams') {
      loadDiscoverProjects();
    }

    if (active === 'Saved ideas' || active === 'My projects') {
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
                {getTechStack(project.techStack).map((tech) => (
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

      <div className="my-saved-ideas">
        <div className="my-saved-ideas-head">
          <h3>Saved ideas <span>{savedIdeas.length}</span></h3>
          <button className="text-button" onClick={() => setActive('Saved ideas')}>View all →</button>
        </div>
        {savedIdeas.length ? (
          <div className="project-list">
            {savedIdeas.map((idea) => (
              <article className="project-card saved-idea-card" key={idea._id}>
                <span className="project-status in-progress">{idea.personalizedMatch?.overallScore || 0}% match</span>
                <h3>{idea.title}</h3>
                <p>{idea.description}</p>
                <p className="saved-idea-meta">{idea.difficulty} · {idea.estimatedDuration} · {idea.estimatedBudget}</p>
                <div className="chips">{idea.technologyStack?.slice(0, 4).map((tech) => <span key={tech}>{tech}</span>)}</div>
                <button className="text-button saved-report-button" onClick={() => navigate(`/project-mentor/report/${idea._id}`)}>Open report</button>
              </article>
            ))}
          </div>
        ) : (
          <p className="my-saved-ideas-empty">No saved ideas yet. Generate ideas in AI Project Mentor and click Save idea.</p>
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
                {getTechStack(project.techStack).map((tech) => (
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

  const legacyHomeView = (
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

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  const profileChecks = [user.skills.length > 0, user.interests.length > 0, Boolean(user.experience), Boolean(user.college), Boolean(user.branch), Boolean(user.graduationYear)];
  const completeness = Math.round((profileChecks.filter(Boolean).length / profileChecks.length) * 100);
  const journey = [
    { key: 'idea', icon: 'sparkles', label: 'Idea', hint: savedIdeas.length ? `${savedIdeas.length} saved` : 'Generate', done: savedIdeas.length > 0, to: '/project-mentor/idea-generator' },
    { key: 'problem', icon: 'details', label: 'Problem', hint: 'Statement', done: false, to: '/project-mentor/problem-statement' },
    { key: 'research', icon: 'research', label: 'Research', hint: 'Find papers', done: false, to: '/project-mentor/research-papers' },
    { key: 'team', icon: 'teams', label: 'Team', hint: 'Discover', done: false, section: 'Discover teams' },
    { key: 'build', icon: 'projects', label: 'Build', hint: projects.length ? `${projects.length} active` : 'Create', done: projects.length > 0, section: 'My projects' },
  ];
  const currentStep = journey.findIndex((step) => !step.done);
  const goStep = (step) => step.to ? navigate(step.to) : setActive(step.section);
  const homeView = <div className="dx">
    <section className="dx-hero"><div className="dx-hero-copy"><span className="dx-date"><i /> {today}</span><h1>{greeting}, {user.name.split(' ')[0]}</h1><p>Turn your ideas into real projects with AI. Get personalized project ideas, research grounding, and step-by-step guidance to build what matters.</p></div><div className="dx-hero-actions"><button type="button" className="dx-btn ghost" onClick={() => setActive('My projects')}><span className="dx-btn-icon"><FolderKanban size={17} /></span>View my projects</button><button type="button" className="dx-btn solid" onClick={() => navigate('/project-mentor/idea-generator')}><span className="dx-btn-icon mentor"><FileText size={17} /></span>Start with AI Mentor</button></div></section>
    <section className="dx-stats"><button type="button" className="dx-stat" onClick={() => setActive('My projects')}><span>Active projects</span><i className="dx-stat-icon projects"><FolderKanban size={20} /></i><b>{projects.length}</b><small>{projects.filter((project) => project.status === 'In Progress').length} in progress</small></button><button type="button" className="dx-stat" onClick={() => setActive('Saved ideas')}><span>Saved ideas</span><i className="dx-stat-icon ideas"><Bookmark size={20} /></i><b>{savedIdeas.length}</b><small>From AI Project Mentor</small></button><div className="dx-stat"><span>Skills & interests</span><i className="dx-stat-icon skills"><Wrench size={20} /></i><b>{user.skills.length + user.interests.length}</b><small>{user.experience} level</small></div><div className="dx-stat"><span>Profile strength</span><i className="dx-stat-icon profile"><UserRound size={20} /></i><b>{completeness}<em>%</em></b><i className="dx-meter"><i style={{ width: `${completeness}%` }} /></i></div></section>
    <section className="dx-card dx-journey"><div className="dx-card-head"><div><h3>Your project journey</h3><p>Move from a first idea to a running project, one step at a time.</p></div><div className="dx-journey-legend"><span><i className="done" />Done</span><span><i className="next" />Next</span><span><i />Upcoming</span></div></div><ol className="dx-flow">{journey.map((step, index) => <Fragment key={step.key}><li className={`dx-flow-node ${step.done ? 'done' : index === currentStep ? 'next' : 'upcoming'}`}><button type="button" onClick={() => goStep(step)} aria-current={index === currentStep ? 'step' : undefined}><span className="dx-step-dot">{step.done ? '✓' : <SectionIcon name={step.icon} size={18} />}</span><b>{step.label}</b><small>{step.hint}</small></button></li>{index < journey.length - 1 && <li className={`dx-flow-link${step.done ? ' done' : ''}`} aria-hidden="true"><span /><ChevronRight size={22} /></li>}</Fragment>)}</ol></section>
    <section className="dx-grid"><div className="dx-col"><div className="dx-section-head"><h3>Recent projects</h3><button type="button" className="text-button" onClick={() => setActive('My projects')}>All projects →</button></div>{projects.length ? <div className="dx-projects">{projects.slice(0, 3).map((project) => <article className="dx-project" key={project._id}><div><h4>{project.title}</h4><p>{project.description}</p><div className="chips">{project.techStack.slice(0, 5).map((tech) => <span key={tech}>{tech}</span>)}</div></div><button type="button" className="dx-btn ghost small" onClick={() => setActive('My projects')}>Open ↗</button></article>)}</div> : <div className="dx-empty"><h4>No projects yet</h4><p>Start with an idea, then invite the right people later.</p><button type="button" className="dx-btn solid small" onClick={() => setActive('My projects')}>Create a project</button></div>}<article className="dx-card" id="profile-editor"><div className="dx-card-head"><div><h3>Skills, interests & experience</h3><p>Keep your profile current. Separate multiple values with commas.</p></div></div><div className="dx-form"><label>Skills<input value={skills} onChange={(event) => setSkills(event.target.value)} /></label><label>Interests<input value={interests} onChange={(event) => setInterests(event.target.value)} /></label><label>Experience<select value={experience} onChange={(event) => setExperience(event.target.value)}><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select></label><button type="button" className="dx-btn solid" onClick={saveProfile} disabled={saving}>{saving ? 'Saving…' : 'Save profile'}</button></div></article></div><aside className="dx-col dx-side"><article className="dx-card dx-profile"><span className="avatar xl">{initials}</span><div><h4>{user.name}</h4><p>{user.branch} · {user.college}</p><small>Class of {user.graduationYear} · Trust score {user.trustScore}</small></div></article><article className="dx-card"><div className="dx-card-head"><div><h3>Saved ideas</h3><p>Ideas from AI Project Mentor.</p></div><button type="button" className="text-button" onClick={() => setActive('Saved ideas')}>View all →</button></div>{savedIdeas.length ? <ul className="dx-ideas">{savedIdeas.slice(0, 3).map((idea) => <li key={idea._id}><button type="button" onClick={() => setActive('Saved ideas')}><b>{idea.title}</b><small>{idea.personalizedMatch?.overallScore || 0}% match · {idea.difficulty}</small></button></li>)}</ul> : <p className="dx-muted">Ideas you save from the AI Project Mentor will appear here.</p>}</article></aside></section>
  </div>;

  const notifications = [
    ...invitationNotifications.map((notification) => {
      const request = notification.requestId;
      const project = request?.projectId?.title || 'a project';
      const actor = request?.senderId?.name || 'A team owner';
      return {
        title: notification.type === 'INVITATION_RECEIVED' ? `Invitation to ${project}` : `Invitation ${request?.status?.toLowerCase() || 'updated'}`,
        text: notification.type === 'INVITATION_RECEIVED' ? `${actor} invited you to join.` : `Your invitation for ${project} was updated.`,
        run: () => navigate('/my-invitations'),
      };
    }),
    !projects.length && {
      title: 'Create your first project',
      text: 'Share an idea and build the team it needs.',
      run: () => setActive('My projects'),
    },
    !savedIdeas.length && {
      title: 'Generate project ideas',
      text: 'Ask the AI Project Mentor for ideas that fit your skills.',
      run: () => navigate('/project-mentor/idea-generator'),
    },
    savedIdeas.length > 0 && {
      title: `${savedIdeas.length} saved idea${savedIdeas.length > 1 ? 's' : ''} ready`,
      text: 'Turn an idea into a problem statement or project report.',
      run: () => setActive('Saved ideas'),
    },
  ].filter(Boolean);

  return (
    <main className="dash-page page-main dashboard-page">
      <section className="workspace">
        {active === 'Home' ? (
          <HomeTopbar
            user={user}
            initials={initials}
            projects={projects}
            savedIdeas={savedIdeas}
            notifications={notifications}
            navigate={navigate}
            setActive={setActive}
          />
        ) : (
          <header className="topbar">
            <div><p className="eyebrow">{active.toUpperCase()} · YOUR COLLABORATION SPACE</p><h1>{titles[active]} <span>✨</span></h1></div>
            <div className="topbar-actions">{(active === 'Discover teams' || active === 'Messages') && <HomeButton />}<span className="avatar large">{initials}</span></div>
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
