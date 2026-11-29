import { useCallback, useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  HandHeart,
  Mail,
  FileText,
  Check,
  X,
  Award,
  Loader2,
  Trash2,
  Pencil,
  Plus,
  Eye,
  EyeOff,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';
import {
  getDashboardStats,
  listMembers,
  reviewMember,
  listVolunteers,
  reviewVolunteer,
  listMessages,
  markMessageHandled,
  listContent,
  saveContent,
  setPublished,
  deleteContent,
  CONTENT,
} from '../lib/admin.js';

const TABS = [
  { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { id: 'volunteers', label: 'Volunteers', Icon: HandHeart },
  { id: 'members', label: 'Members', Icon: Users },
  { id: 'messages', label: 'Messages', Icon: Mail },
  { id: 'content', label: 'Content', Icon: FileText },
];

const Spinner = () => (
  <div className="vol-loading">
    <Loader2 size={26} className="spin" />
  </div>
);

/* --------------------------------------------------------------- overview */
function Overview() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getDashboardStats().then(({ data, error: err }) => {
      if (err) setError(err);
      else setStats(data);
    });
  }, []);

  if (error) return <p className="auth-card__error">{error}</p>;
  if (!stats) return <Spinner />;

  const cards = [
    { label: 'Volunteers awaiting review', value: stats.volunteers.pending, tone: stats.volunteers.pending ? 'warn' : 'ok' },
    { label: 'Members awaiting review', value: stats.members.pending, tone: stats.members.pending ? 'warn' : 'ok' },
    { label: 'Unread messages', value: stats.messages.pending, tone: stats.messages.pending ? 'warn' : 'ok' },
    { label: 'Volunteers in directory', value: stats.volunteers.public },
    { label: 'Mentors', value: stats.volunteers.mentors },
    { label: 'Members in directory', value: stats.members.public },
    { label: 'Events published', value: `${stats.events.published}/${stats.events.total}` },
    { label: 'Posts published', value: `${stats.posts.published}/${stats.posts.total}` },
    { label: 'Testimonials published', value: `${stats.testimonials.published}/${stats.testimonials.total}` },
    { label: 'Leadership published', value: `${stats.leadership.published}/${stats.leadership.total}` },
    { label: 'Reviews to moderate', value: stats.moderation.reviews_pending },
    { label: 'Comments to moderate', value: stats.moderation.comments_pending },
  ];

  return (
    <div className="stat-grid">
      {cards.map((c) => (
        <div className={`stat-card${c.tone ? ` stat-card--${c.tone}` : ''}`} key={c.label}>
          <b>{c.value}</b>
          <span>{c.label}</span>
        </div>
      ))}
    </div>
  );
}

/* ----------------------------------------------- applications (shared UI) */
function Applications({ kind }) {
  const isVolunteer = kind === 'volunteers';
  const [rows, setRows] = useState([]);
  const [filter, setFilter] = useState('pending');
  const [state, setState] = useState('loading');
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    setState('loading');
    const fn = isVolunteer ? listVolunteers : listMembers;
    const { data, error: err } = await fn(filter === 'all' ? null : filter);
    if (err) {
      setError(err);
      setState('error');
      return;
    }
    setRows(data ?? []);
    setState('ready');
  }, [filter, isVolunteer]);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (row, status, mentor = null) => {
    setBusyId(row.id);
    const { error: err } = isVolunteer
      ? await reviewVolunteer(row.id, status, mentor)
      : await reviewMember(row.id, status);
    setBusyId(null);
    if (err) setError(err);
    else load();
  };

  return (
    <>
      <div className="admin-filters">
        {['pending', 'approved', 'rejected', 'all'].map((f) => (
          <button
            key={f}
            className={`vol-chip${filter === f ? ' is-on' : ''}`}
            onClick={() => setFilter(f)}
          >
            {f[0].toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>

      {error && <p className="auth-card__error">{error}</p>}
      {state === 'loading' && <Spinner />}

      {state === 'ready' && rows.length === 0 && (
        <div className="placeholder">
          <Check size={30} strokeWidth={1.5} />
          <p>Nothing here — no {filter === 'all' ? '' : filter} {kind}.</p>
        </div>
      )}

      {state === 'ready' && rows.length > 0 && (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Country</th>
                <th>{isVolunteer ? 'Occupation' : 'Field'}</th>
                <th>Public</th>
                <th>Status</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <strong>{r.full_name}</strong>
                    {isVolunteer && r.is_mentor && (
                      <span className="vol-badge admin-badge">
                        <Award size={12} /> Mentor
                      </span>
                    )}
                  </td>
                  <td className="admin-dim">{r.email}</td>
                  <td>{r.country}</td>
                  <td className="admin-dim">
                    {isVolunteer ? r.occupation || '—' : r.field_of_study || '—'}
                  </td>
                  <td>{r.consent_public ? 'Yes' : 'No'}</td>
                  <td>
                    <span className={`status-chip status-chip--${
                      r.status === 'approved' ? 'ok' : r.status === 'rejected' ? 'bad' : 'wait'
                    }`}>
                      {r.status}
                    </span>
                  </td>
                  <td className="admin-actions">
                    {busyId === r.id ? (
                      <Loader2 size={16} className="spin" />
                    ) : (
                      <>
                        {r.status !== 'approved' && (
                          <button className="icon-btn icon-btn--ok" title="Approve"
                            onClick={() => act(r, 'approved')}>
                            <Check size={16} />
                          </button>
                        )}
                        {r.status !== 'rejected' && (
                          <button className="icon-btn icon-btn--bad" title="Reject"
                            onClick={() => act(r, 'rejected')}>
                            <X size={16} />
                          </button>
                        )}
                        {isVolunteer && (
                          <button
                            className={`icon-btn${r.is_mentor ? ' is-on' : ''}`}
                            title={r.is_mentor ? 'Remove mentor status' : 'Make mentor'}
                            onClick={() => act(r, r.status, !r.is_mentor)}
                          >
                            <Award size={16} />
                          </button>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/* --------------------------------------------------------------- messages */
function Messages() {
  const [rows, setRows] = useState([]);
  const [state, setState] = useState('loading');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setState('loading');
    const { data, error: err } = await listMessages(null);
    if (err) {
      setError(err);
      setState('error');
      return;
    }
    setRows(data ?? []);
    setState('ready');
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (error) return <p className="auth-card__error">{error}</p>;
  if (state === 'loading') return <Spinner />;

  if (rows.length === 0) {
    return (
      <div className="placeholder">
        <Mail size={30} strokeWidth={1.5} />
        <p>No contact messages yet.</p>
      </div>
    );
  }

  return (
    <div className="msg-list">
      {rows.map((m) => (
        <article className={`msg${m.handled ? ' is-handled' : ''}`} key={m.id}>
          <header>
            <div>
              <strong>{m.name}</strong> <span className="admin-dim">{m.email}</span>
              {m.subject && <span className="msg__subject">{m.subject}</span>}
            </div>
            <button
              className={`icon-btn${m.handled ? ' is-on' : ''}`}
              title={m.handled ? 'Mark unread' : 'Mark handled'}
              onClick={async () => {
                await markMessageHandled(m.id, !m.handled);
                load();
              }}
            >
              <Check size={16} />
            </button>
          </header>
          <p>{m.message}</p>
          <footer className="admin-dim">
            {m.country ? `${m.country} · ` : ''}
            {new Date(m.created_at).toLocaleString()}
          </footer>
        </article>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- content */
function ContentManager() {
  const [kind, setKind] = useState('events');
  const [rows, setRows] = useState([]);
  const [draft, setDraft] = useState(null);
  const [state, setState] = useState('loading');
  const [error, setError] = useState('');

  const cfg = CONTENT[kind];

  const load = useCallback(async () => {
    setState('loading');
    setDraft(null);
    const { data, error: err } = await listContent(kind);
    if (err) {
      setError(err);
      setState('error');
      return;
    }
    setRows(data ?? []);
    setState('ready');
  }, [kind]);

  useEffect(() => {
    load();
  }, [load]);

  const isPublished = (r) => r[cfg.publishField] === cfg.publishOn;

  const onSave = async (e) => {
    e.preventDefault();
    setError('');
    const { error: err } = await saveContent(kind, draft);
    if (err) setError(err);
    else load();
  };

  return (
    <>
      <div className="admin-filters">
        {Object.entries(CONTENT).map(([k, c]) => (
          <button key={k} className={`vol-chip${kind === k ? ' is-on' : ''}`} onClick={() => setKind(k)}>
            {c.label}
          </button>
        ))}
        <button className="btn btn--crimson admin-new" onClick={() => setDraft({ id: null })}>
          <Plus size={16} /> New
        </button>
      </div>

      {error && <p className="auth-card__error">{error}</p>}

      {draft && (
        <form className="profile-form admin-form" onSubmit={onSave}>
          <h3 className="vol-profile__h">{draft.id == null ? `New ${cfg.label.toLowerCase()}` : 'Edit'}</h3>
          <div className="profile-grid">
            {cfg.fields.map((f) =>
              f.type === 'textarea' ? (
                <label key={f.key} className="admin-span">
                  {f.label}
                  <textarea
                    rows={3}
                    required={f.required}
                    value={draft[f.key] ?? ''}
                    onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
                  />
                </label>
              ) : (
                <label key={f.key}>
                  {f.label}
                  <input
                    type={f.type ?? 'text'}
                    required={f.required}
                    value={draft[f.key] ?? ''}
                    onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
                  />
                </label>
              )
            )}
          </div>
          <div className="profile-actions">
            <button className="btn btn--crimson" type="submit">Save</button>
            <button className="btn btn--outline-navy" type="button" onClick={() => setDraft(null)}>
              Cancel
            </button>
          </div>
          {draft.id == null && (
            <p className="admin-dim">New items are created unpublished — publish them from the list.</p>
          )}
        </form>
      )}

      {state === 'loading' && <Spinner />}

      {state === 'ready' && rows.length === 0 && (
        <div className="placeholder">
          <FileText size={30} strokeWidth={1.5} />
          <p>No {cfg.label.toLowerCase()} yet.</p>
        </div>
      )}

      {state === 'ready' && rows.length > 0 && (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>{cfg.fields[0].label}</th>
                <th>{cfg.fields[1]?.label}</th>
                <th>Published</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r[cfg.fields[0].key]}</strong></td>
                  <td className="admin-dim">{r[cfg.fields[1]?.key] ?? '—'}</td>
                  <td>
                    <span className={`status-chip status-chip--${isPublished(r) ? 'ok' : 'wait'}`}>
                      {isPublished(r) ? 'Live' : 'Draft'}
                    </span>
                  </td>
                  <td className="admin-actions">
                    <button
                      className="icon-btn"
                      title={isPublished(r) ? 'Unpublish' : 'Publish'}
                      onClick={async () => {
                        await setPublished(kind, r.id, !isPublished(r));
                        load();
                      }}
                    >
                      {isPublished(r) ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                    <button className="icon-btn" title="Edit" onClick={() => setDraft(r)}>
                      <Pencil size={16} />
                    </button>
                    <button
                      className="icon-btn icon-btn--bad"
                      title="Delete"
                      onClick={async () => {
                        await deleteContent(kind, r.id);
                        load();
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ shell */
export default function Admin() {
  const { user, isAdmin, loading } = useAuth();
  const [tab, setTab] = useState('overview');

  if (loading) {
    return (
      <section className="section">
        <div className="container"><Spinner /></div>
      </section>
    );
  }

  if (!user) return <Navigate to="/signin" replace state={{ from: '/admin' }} />;

  // The database refuses admin RPCs regardless; this is just so a non-admin
  // sees an explanation instead of a wall of permission errors.
  if (!isAdmin) {
    return (
      <section className="section">
        <div className="container">
          <div className="placeholder">
            <ShieldAlert size={30} strokeWidth={1.5} />
            <p>This area is for administrators. Your account doesn’t have that role.</p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <>
      <section className="page-head">
        <div className="container">
          <p className="eyebrow">Administration</p>
          <h1 className="h2">Dashboard</h1>
          <p>Review applications, moderate content and manage what appears on the site.</p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <nav className="admin-tabs" aria-label="Admin sections">
            {TABS.map(({ id, label, Icon }) => (
              <button
                key={id}
                className={`admin-tab${tab === id ? ' is-on' : ''}`}
                aria-current={tab === id}
                onClick={() => setTab(id)}
              >
                <Icon size={17} /> {label}
              </button>
            ))}
          </nav>

          <div className="admin-panel">
            {tab === 'overview' && <Overview />}
            {tab === 'volunteers' && <Applications kind="volunteers" />}
            {tab === 'members' && <Applications kind="members" />}
            {tab === 'messages' && <Messages />}
            {tab === 'content' && <ContentManager />}
          </div>
        </div>
      </section>
    </>
  );
}
