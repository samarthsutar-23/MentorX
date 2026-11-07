import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  RefreshCw,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  ListTodo
} from 'lucide-react';

import { useNavigate } from 'react-router-dom';
import Alert from '../components/Alert';
import Loader from '../components/Loader';
import api from '../services/api';
import { getApiErrorMessage } from '../services/apiErrors';
import './WeeklyPlanning.css';

const iso = (date) =>
  `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;

const mondayOf = (value) => {
  const date = new Date(`${value}T00:00:00.000Z`);

  date.setUTCDate(
    date.getUTCDate() - ((date.getUTCDay() + 6) % 7)
  );

  return iso(date);
};

const addDays = (value, days) => {
  const date = new Date(`${value}T00:00:00.000Z`);

  date.setUTCDate(date.getUTCDate() + days);

  return iso(date);
};

const pretty = (value) =>
  value
    ? new Date(`${value}T00:00:00.000Z`).toLocaleDateString(
        undefined,
        { day: 'numeric', month: 'short' }
      )
    : '—';

const dayName = (value) =>
  new Date(`${value}T00:00:00.000Z`).toLocaleDateString(undefined, {
    weekday: 'short',
    timeZone: 'UTC'
  });

const dayNumber = (value) => Number(value.slice(8, 10));

export default function WeeklyPlanning() {
  const navigate = useNavigate();

  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState('');

  const [week, setWeek] = useState(
    mondayOf(iso(new Date()))
  );

  const [data, setData] = useState(null);

  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = useCallback(
    async (id = projectId, selectedWeek = week) => {
      if (!id) return;

      setLoading(true);
      setError('');

      try {
        const response = await api.get(
          `/weekly-plans/project/${id}?week=${selectedWeek}`,
          { skipGlobalLoading: true }
        );

        setData(response.data);
      } catch (err) {
        setData(null);

        setError(
          getApiErrorMessage(
            err,
            'Could not load weekly planning.'
          )
        );
      } finally {
        setLoading(false);
      }
    },
    [projectId, week]
  );

  useEffect(() => {
    api
      .get('/projects', { skipGlobalLoading: true })
      .then(({ data }) => {
        const list = data.projects || [];

        setProjects(list);

        if (list.length) {
          setProjectId(String(list[0]._id));
        } else {
          setLoading(false);
        }
      })
      .catch((err) => {
        setError(
          getApiErrorMessage(
            err,
            'Could not load projects.'
          )
        );

        setLoading(false);
      });
  }, []);

  useEffect(() => {
    if (projectId) {
      load(projectId, week);
    }
  }, [projectId, week, load]);

  const plan = data?.plan;

  const weekDays = Array.from({ length: 7 }, (_, i) =>
    addDays(week, i)
  );
  const todayIso = iso(new Date());

  const taskLookup = useMemo(
    () =>
      new Map(
        (data?.tasks || []).map((task) => [
          String(task._id),
          task
        ])
      ),
    [data]
  );

  const scheduled = (plan?.scheduledTasks || []).map(
    (item) => {
      const raw = item.taskId || item.task;

      const id = String(raw?._id || raw);

      return {
        ...item,
        task: taskLookup.get(id) || raw
      };
    }
  );

  const counts = {
    completed: scheduled.filter(
      (x) => x.task?.status === 'Completed'
    ).length,

    blocked: scheduled.filter(
      (x) => x.task?.status === 'Blocked'
    ).length,

    inProgress: scheduled.filter(
      (x) => x.task?.status === 'In Progress'
    ).length,

    pending: scheduled.filter(
      (x) => x.task?.status === 'Todo'
    ).length
  };

  const totalHours = scheduled.reduce(
    (sum, item) =>
      sum + (Number(item.plannedHours) || 0),
    0
  );

  const generate = async () => {
    setWorking(true);
    setError('');
    setSuccess('');

    try {
      const { data: result } = await api.post(
        '/weekly-plans/generate',
        {
          projectId,
          week
        }
      );

      setSuccess(result.message);

      await load();
    } catch (err) {
      setError(
        getApiErrorMessage(
          err,
          'Could not generate the weekly plan.'
        )
      );
    } finally {
      setWorking(false);
    }
  };

  const approve = async () => {
    if (!plan?._id) return;

    setWorking(true);
    setError('');

    try {
      const { data: result } = await api.post(
        `/weekly-plans/${plan._id}/approve`
      );

      setSuccess(result.message);

      await load();
    } catch (err) {
      setError(
        getApiErrorMessage(
          err,
          'Could not approve the plan.'
        )
      );
    } finally {
      setWorking(false);
    }
  };

  const editSchedule = async (item) => {
    const start = window.prompt(
      'Scheduled start date (YYYY-MM-DD)',
      item.scheduledStartDate?.slice(0, 10)
    );

    if (start === null) return;

    const end = window.prompt(
      'Scheduled end date (YYYY-MM-DD)',
      item.scheduledEndDate?.slice(0, 10)
    );

    if (end === null) return;

    const hours = window.prompt(
      'Planned hours for this week',
      String(item.plannedHours || 0)
    );

    if (hours === null) return;

    setWorking(true);
    setError('');

    try {
      await api.patch(
        `/weekly-plans/${plan._id}/tasks/${item._id}`,
        {
          scheduledStartDate: start,
          scheduledEndDate: end,
          plannedHours: Number(hours)
        }
      );

      setSuccess('Schedule updated.');

      await load();
    } catch (err) {
      setError(
        getApiErrorMessage(
          err,
          'Could not update schedule.'
        )
      );
    } finally {
      setWorking(false);
    }
  };

  if (loading && !projects.length) {
    return (
      <main className="workspace weekly-page">
        <Loader
          title="Loading weekly planning"
          compact
        />
      </main>
    );
  }

  if (!projects.length) {
    return (
      <main className="workspace weekly-page">
        <header className="weekly-heading">
          <p className="eyebrow">PROJECT WORKSPACE</p>
          <h1>Weekly task planning</h1>
        </header>

        <section className="weekly-empty panel">
          <h2>Create a project to get started</h2>

          <p>
            Weekly plans are generated from an approved
            project roadmap.
          </p>

          <button
            className="progress-secondary"
            onClick={() =>
              navigate('/dashboard?section=My%20projects')
            }
          >
            Open my projects
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="workspace weekly-page">
      <header className="weekly-heading">
        <div>
          <p className="eyebrow">PROJECT WORKSPACE</p>

          <h1>Weekly task planning</h1>

          <p className="muted">
            Turn approved roadmap work into a focused
            weekly schedule.
          </p>
        </div>

        <label className="weekly-project-picker">
          Project

          <select
            value={projectId}
            onChange={(e) => {
              setProjectId(e.target.value);
              setSuccess('');
            }}
          >
            {projects.map((p) => (
              <option key={p._id} value={p._id}>
                {p.title}
              </option>
            ))}
          </select>
        </label>
      </header>

      <Alert error={error} success={success} />

      <section className="weekly-toolbar panel">
        <div className="weekly-toolbar-top">
          <div>
            <span className="weekly-overline">
              <CalendarDays size={15} />
              PLANNING WEEK
            </span>

            <h2>
              {pretty(week)} – {pretty(addDays(week, 6))}
            </h2>
          </div>

          <div className="weekly-controls">
            <button
              type="button"
              aria-label="Previous week"
              onClick={() => setWeek(addDays(week, -7))}
            >
              <ChevronLeft size={18} />
            </button>

            <button
              type="button"
              onClick={() =>
                setWeek(mondayOf(iso(new Date())))
              }
            >
              This week
            </button>

            <button
              type="button"
              aria-label="Next week"
              onClick={() => setWeek(addDays(week, 7))}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>

        <div className="weekly-days">
          {weekDays.map((day) => (
            <div
              key={day}
              className={`weekly-day${
                day === todayIso ? ' today' : ''
              }${
                [5, 6].includes(weekDays.indexOf(day))
                  ? ' weekend'
                  : ''
              }`}
            >
              <span>{dayName(day)}</span>
              <strong>{dayNumber(day)}</strong>
            </div>
          ))}
        </div>
      </section>

      {loading ? (
        <Loader title="Loading weekly plan" compact />
      ) : !data?.roadmap ? (
        <section className="weekly-empty panel">
          <AlertCircle size={28} />

          <h2>Approved roadmap required</h2>

          <p>
            {error ||
              'Weekly Planning uses tasks from your approved project roadmap. Draft roadmaps cannot be scheduled.'}
          </p>

          <button
            className="progress-primary"
            onClick={() =>
              navigate('/project-mentor/roadmap')
            }
          >
            Open project roadmap
          </button>
        </section>
      ) : (
        <>
          <section className="weekly-roadmap-note">
            <div>
              <b>{data.roadmap.title}</b>

              <span>
                Approved roadmap · Version{' '}
                {data.roadmap.version}
              </span>
            </div>

            <span
              className={`weekly-status ${
                plan?.status === 'APPROVED'
                  ? 'approved'
                  : 'draft'
              }`}
            >
              {plan?.status || 'NOT GENERATED'}
            </span>
          </section>

          {!plan ? (
            <section className="weekly-empty panel">
              <Sparkles size={30} />

              <h2>Plan your week with AI</h2>

              <p>
                Gemini will select remaining tasks from
                the approved roadmap and organize them
                within this week. You can review the draft
                before approving it.
              </p>

              <button
                className="progress-primary"
                disabled={working}
                onClick={generate}
              >
                <Sparkles size={16} />

                {working
                  ? 'Generating…'
                  : 'Generate weekly plan'}
              </button>
            </section>
          ) : (
            <>
              <section className="weekly-overview-grid">
                <article className="weekly-metric panel">
                  <span>Scheduled tasks</span>
                  <strong>{scheduled.length}</strong>
                  <small>From approved roadmap</small>
                </article>

                <article className="weekly-metric panel">
                  <span>Completed</span>
                  <strong>{counts.completed}</strong>
                  <small>Actual task status</small>
                </article>

                <article className="weekly-metric panel">
                  <span>In progress</span>
                  <strong>{counts.inProgress}</strong>
                  <small>Actual task status</small>
                </article>

                <article className="weekly-metric panel">
                  <span>Planned workload</span>
                  <strong>{totalHours}h</strong>
                  <small>Weekly allocations</small>
                </article>
              </section>

              <section className="weekly-objective panel">
                <div>
                  <span className="weekly-overline">
                    <Sparkles size={15} />
                    WEEKLY OBJECTIVE
                  </span>

                  <h2>
                    {plan.weeklyObjective ||
                      'Weekly objective not provided'}
                  </h2>
                </div>

                <div className="weekly-plan-actions">
                  {plan.status === 'DRAFT' && (
                    <>
                      <button
                        className="progress-secondary"
                        disabled={working}
                        onClick={generate}
                      >
                        <RefreshCw size={15} />
                        Regenerate
                      </button>

                      <button
                        className="progress-primary"
                        disabled={working || !scheduled.length}
                        onClick={approve}
                      >
                        <CheckCircle2 size={16} />
                        Approve plan
                      </button>
                    </>
                  )}
                </div>
              </section>

              <div className="weekly-content-grid">
                <section className="weekly-section panel">
                  <div className="weekly-section-title">
                    <div>
                      <h2>Scheduled tasks</h2>

                      <p>
                        Task status is read from Project
                        Progress Monitoring.
                      </p>
                    </div>

                    <ListTodo size={20} />
                  </div>

                  {scheduled.length ? (
                    scheduled.map((item) => (
                      <article
                        className="weekly-task"
                        key={item._id}
                      >
                        <div className="weekly-task-main">
                          <div className="weekly-task-title">
                            <b>
                              {item.task?.title ||
                                'Roadmap task'}
                            </b>

                            <span
                              className={`weekly-task-status ${String(
                                item.task?.status || 'Todo'
                              )
                                .toLowerCase()
                                .replace(' ', '-')}`}
                            >
                              {item.task?.status || 'Unknown'}
                            </span>
                          </div>

                          <p>
                            {item.task?.description ||
                              'No task description available.'}
                          </p>

                          <div className="weekly-task-meta">
                            <span>
                              <CalendarDays size={14} />
                              {pretty(item.scheduledStartDate)} –{' '}
                              {pretty(item.scheduledEndDate)}
                            </span>

                            <span>
                              <Clock3 size={14} />
                              {item.plannedHours || 0}h planned
                            </span>

                            {item.task?.dueDate && (
                              <span>
                                Roadmap due{' '}
                                {pretty(item.task.dueDate)}
                              </span>
                            )}
                          </div>
                        </div>

                        {plan.status === 'DRAFT' && (
                          <button
                            className="progress-secondary weekly-edit"
                            onClick={() =>
                              editSchedule(item)
                            }
                            disabled={working}
                          >
                            Edit schedule
                          </button>
                        )}
                      </article>
                    ))
                  ) : (
                    <p className="progress-muted">
                      No tasks were scheduled for this week.
                    </p>
                  )}
                </section>

                <aside className="weekly-side">
                  <section className="weekly-section panel">
                    <h2>Weekly goals</h2>

                    {plan.weeklyGoals?.length ? (
                      <ul>
                        {plan.weeklyGoals.map((goal, i) => (
                          <li key={i}>{goal}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="progress-muted">
                        No goals supplied.
                      </p>
                    )}
                  </section>

                  <section className="weekly-section panel">
                    <h2>Deliverables</h2>

                    {plan.deliverables?.length ? (
                      <ul>
                        {plan.deliverables.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="progress-muted">
                        No deliverables supplied.
                      </p>
                    )}
                  </section>

                  <section className="weekly-section panel">
                    <h2>AI recommendations</h2>

                    {plan.aiRecommendations?.length ? (
                      <ul>
                        {plan.aiRecommendations.map(
                          (item, i) => (
                            <li key={i}>{item}</li>
                          )
                        )}
                      </ul>
                    ) : (
                      <p className="progress-muted">
                        No additional recommendations.
                      </p>
                    )}
                  </section>
                </aside>
              </div>

              <p className="weekly-footnote">
                <AlertCircle size={14} />

                Task completion and actual progress remain
                controlled by Project Progress Monitoring.
                Weekly planning stores only dates and
                workload allocations. Team availability and
                individual workload capacity are not
                currently available in this project data.
              </p>
            </>
          )}
        </>
      )}
    </main>
  );
}