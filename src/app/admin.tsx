import { useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Check,
  ClipboardList,
  FileQuestion,
  LayoutDashboard,
  LogOut,
  Menu,
  Pencil,
  Plus,
  Search,
  Settings2,
  Trash2,
  Users,
  ArrowUpRight,
  X,
} from 'lucide-react';
import { api, type AdminUser, type User } from './api';
import type { Assessment, ManagedQuestion, SiteSettings, Topic } from './data';
import Brand from './components/brand';
import Modal from './components/modal';
import Select from './components/select';
import ContentEditor from './management/content-editor';
import UserEditor from './management/user-editor';
import UserProgress from './management/user-progress';
import SiteSettingsForm from './management/site-settings';

type View = 'overview' | 'subjects' | 'questions' | 'tests' | 'users' | 'results' | 'settings';
type Stats = {
  users: number;
  subjects: number;
  questions: number;
  tests: number;
  sessions: number;
  active: number;
  accuracy: number;
};
type Recent = {
  id: string;
  name: string;
  title: string;
  date: string;
  correct: number;
  total: number;
};
type Content = Topic | ManagedQuestion | Assessment;
type Editor =
  | { entity: 'subjects' | 'questions' | 'tests'; item?: Content }
  | { entity: 'users'; item?: AdminUser };
const navigation = [
  { id: 'overview', label: 'Umumiy ko‘rinish', icon: LayoutDashboard },
  { id: 'subjects', label: 'Fanlar', icon: BookOpen },
  { id: 'questions', label: 'Savollar', icon: FileQuestion },
  { id: 'tests', label: 'Testlar', icon: ClipboardList },
  { id: 'users', label: 'Foydalanuvchilar', icon: Users },
  { id: 'results', label: 'Natijalar', icon: BarChart3 },
  { id: 'settings', label: 'Sayt sozlamalari', icon: Settings2 },
] as const;

export default function AdminPanel({
  user,
  onLogout,
  site,
}: {
  user: User;
  onLogout: () => Promise<void>;
  site: SiteSettings;
}) {
  const [view, setView] = useState<View>('overview');
  const [subjects, setSubjects] = useState<Topic[]>([]);
  const [tests, setTests] = useState<Assessment[]>([]);
  const [questions, setQuestions] = useState<ManagedQuestion[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [settings, setSettings] = useState(site);
  const [stats, setStats] = useState<Stats | null>(null);
  const [recent, setRecent] = useState<Recent[]>([]);
  const [query, setQuery] = useState('');
  const [subject, setSubject] = useState('');
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [editor, setEditor] = useState<Editor | null>(null);
  const [remove, setRemove] = useState<{ entity: string; id: string; name: string } | null>(null);
  const [selectedUser, setSelectedUser] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [version, setVersion] = useState(0);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    let active = true;
    Promise.all([
      api<{ subjects: Topic[] }>('/api/admin/subjects'),
      api<{ tests: Assessment[] }>('/api/admin/tests'),
      api<{ settings: SiteSettings }>('/api/admin/settings'),
      api<{ stats: Stats; recent: Recent[] }>('/api/admin/overview'),
    ])
      .then(([a, b, c, d]) => {
        if (active) {
          setSubjects(a.subjects);
          setTests(b.tests);
          setSettings(c.settings);
          setStats(d.stats);
          setRecent(d.recent);
        }
      })
      .catch((error) => {
        if (active) {
          setError(error.message);
        }
      });
    return () => {
      active = false;
    };
  }, [version]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    let request: Promise<unknown>;
    if (view === 'questions') {
      request = api<{ questions: ManagedQuestion[]; hasMore: boolean }>(
        `/api/admin/questions?page=${page}&subject=${encodeURIComponent(subject)}&q=${encodeURIComponent(query)}`,
      ).then((data) => {
        if (active) {
          setQuestions(data.questions);
          setHasMore(data.hasMore);
        }
      });
    } else if (view === 'users' || view === 'results') {
      request = api<{ users: AdminUser[]; hasMore: boolean }>(
        `/api/admin/users?page=${page}&q=${encodeURIComponent(query)}`,
      ).then((data) => {
        if (active) {
          setUsers(data.users);
          setHasMore(data.hasMore);
        }
      });
    } else {
      request = Promise.resolve();
    }
    request
      .catch((error) => {
        if (active) {
          setError(error.message);
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [view, page, query, subject, version]);
  function navigate(next: View) {
    setView(next);
    setPage(0);
    setQuery('');
    setSubject('');
    setSelectedUser(null);
    setMenu(false);
    setError('');
    setSaved(false);
  }
  async function save(data: object) {
    if (!editor) {
      return;
    }
    setBusy(true);
    setFormError('');
    try {
      await api(
        `/api/admin/${editor.entity}${editor.item ? '/' + editor.item.id : ''}`,
        editor.item ? 'PATCH' : 'POST',
        data,
      );
      setEditor(null);
      setVersion((value) => value + 1);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Saqlanmadi.');
    } finally {
      setBusy(false);
    }
  }
  async function deleteItem() {
    if (!remove) {
      return;
    }
    setBusy(true);
    setFormError('');
    try {
      await api(`/api/admin/${remove.entity}/${remove.id}`, 'DELETE');
      setRemove(null);
      setVersion((value) => value + 1);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'O‘chirilmadi.');
    } finally {
      setBusy(false);
    }
  }
  async function saveSettings(value: SiteSettings) {
    setBusy(true);
    setFormError('');
    setSaved(false);
    try {
      await api('/api/admin/settings', 'PATCH', value);
      setSettings(value);
      setVersion((value) => value + 1);
      setSaved(true);
      document.title = value.name;
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Saqlanmadi.');
    } finally {
      setBusy(false);
    }
  }
  function edit(entity: Editor['entity'], item?: Content | AdminUser) {
    setFormError('');
    setEditor({ entity, item } as Editor);
  }
  function actions(entity: string, item: { id: string; name?: string; text?: string }) {
    return (
      <div className="row-actions">
        <button
          className="icon-button"
          aria-label={`${item.name || item.text}: tahrirlash`}
          onClick={() => edit(entity as Editor['entity'], item as Content)}
        >
          <Pencil size={16} />
        </button>
        <button
          className="icon-button danger-action"
          aria-label={`${item.name || item.text}: o‘chirish`}
          disabled={entity === 'users' && item.id === user.id}
          onClick={() => {
            setFormError('');
            setRemove({ entity, id: item.id, name: (item.name || item.text || '').slice(0, 80) });
          }}
        >
          <Trash2 size={16} />
        </button>
      </div>
    );
  }
  const title = navigation.find((item) => item.id === view)!.label;
  const addable = ['subjects', 'questions', 'tests', 'users'].includes(view) && !selectedUser;
  const visibleSubjects = subjects.filter((item) =>
    `${item.name} ${item.subtitle}`.toLowerCase().includes(query.toLowerCase()),
  );
  const visibleTests = tests.filter((item) =>
    item.name.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <div className="app-shell management-shell">
      {menu && (
        <button
          className="sidebar-backdrop"
          aria-label="Menyuni yopish"
          onClick={() => setMenu(false)}
        />
      )}
      <aside className={`sidebar ${menu ? 'open' : ''}`}>
        <Brand name={settings.name} onClick={() => navigate('overview')} />
        <div className="workspace">
          <span className="workspace-icon">
            <Settings2 size={18} />
          </span>
          <div>
            <strong>Boshqaruv markazi</strong>
            <span>Administrator</span>
          </div>
        </div>
        <nav aria-label="Boshqaruv menyusi">
          {navigation.map((item) => (
            <button
              key={item.id}
              className={`nav-item ${view === item.id ? 'active' : ''}`}
              onClick={() => navigate(item.id)}
            >
              <item.icon size={19} />
              {item.label}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button
            className="support logout-button"
            onClick={() => onLogout().catch((error) => setError(error.message))}
          >
            <LogOut size={18} />
            Hisobdan chiqish
          </button>
          <div className="profile">
            <span className="avatar">{user.name[0]}</span>
            <span>
              <strong>{user.name}</strong>
              <small>Administrator</small>
            </span>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-button mobile-menu"
              aria-label="Menyu"
              onClick={() => setMenu(!menu)}
            >
              <Menu size={21} />
            </button>
            <span>Boshqaruv</span>
            <span> / </span>
            <strong>{title}</strong>
          </div>
          <span className="avatar top-avatar">{user.name[0]}</span>
        </header>
        <main className="management-main">
          <div className="page-intro">
            <div>
              <span className="eyebrow">BOSHQARUV MARKAZI</span>
              <h1>{title}</h1>
            </div>
            {addable && (
              <button className="primary-button" onClick={() => edit(view as Editor['entity'])}>
                <Plus size={17} />
                Qo‘shish
              </button>
            )}
          </div>
          {error && (
            <div className="login-error" role="alert">
              {error}
            </div>
          )}
          {selectedUser ? (
            <UserProgress
              key={selectedUser}
              id={selectedUser}
              subjects={subjects}
              onBack={() => setSelectedUser(null)}
            />
          ) : (
            <>
              {view === 'overview' && stats && (
                <>
                  <div className="management-stats">
                    {[
                      ['Foydalanuvchilar', stats.users],
                      ['Fanlar', stats.subjects],
                      ['Savollar', stats.questions],
                      ['Testlar', stats.tests],
                    ].map(([label, value]) => (
                      <article className="panel" key={label}>
                        <span>{label}</span>
                        <strong>{value}</strong>
                      </article>
                    ))}
                  </div>
                  <div className="management-stats secondary-stats">
                    {[
                      ['Yakunlangan mashg‘ulotlar', stats.sessions],
                      ['Haftalik faol foydalanuvchilar', stats.active],
                      ['Umumiy aniqlik', `${stats.accuracy}%`],
                    ].map(([label, value]) => (
                      <article className="panel" key={label}>
                        <span>{label}</span>
                        <strong>{value}</strong>
                      </article>
                    ))}
                  </div>
                  <section className="panel management-table">
                    <div className="panel-heading">
                      <h3>So‘nggi natijalar</h3>
                      <button className="text-button" onClick={() => navigate('results')}>
                        Barchasi
                        <ArrowUpRight size={16} />
                      </button>
                    </div>
                    <div className="table-scroll">
                      <table>
                        <thead>
                          <tr>
                            <th>Foydalanuvchi</th>
                            <th>Test</th>
                            <th>Natija</th>
                            <th>Sana</th>
                          </tr>
                        </thead>
                        <tbody>
                          {recent.map((item) => (
                            <tr key={item.id}>
                              <td>{item.name}</td>
                              <td>{item.title}</td>
                              <td>
                                {item.correct} / {item.total}
                              </td>
                              <td>{new Date(item.date).toLocaleDateString('uz-UZ')}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {!recent.length && <div className="empty-state">Hozircha natijalar yo‘q.</div>}
                  </section>
                </>
              )}
              {view !== 'overview' && view !== 'settings' && (
                <div className="management-toolbar">
                  <div className="search-control">
                    <Search size={17} />
                    <input
                      aria-label="Qidirish"
                      placeholder="Qidirish..."
                      value={query}
                      onChange={(event) => {
                        setQuery(event.target.value);
                        setPage(0);
                      }}
                    />
                    {query && (
                      <button
                        className="icon-button"
                        aria-label="Qidiruvni tozalash"
                        onClick={() => {
                          setQuery('');
                          setPage(0);
                        }}
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                  {view === 'questions' && (
                    <Select
                      label="Fan filtri"
                      value={subject}
                      onChange={(value) => {
                        setSubject(value);
                        setPage(0);
                      }}
                      options={[
                        { value: '', label: 'Barcha fanlar' },
                        ...subjects.map((item) => ({ value: item.id, label: item.name })),
                      ]}
                    />
                  )}
                </div>
              )}
              {view === 'subjects' && (
                <div className="admin-subject-grid">
                  {visibleSubjects.map((item) => (
                    <article className="panel admin-subject-card" key={item.id}>
                      <div className="subject-card-top">
                        <span className={`topic-symbol large ${item.color}`}>{item.symbol}</span>
                        {actions('subjects', item)}
                      </div>
                      <h3>{item.name}</h3>
                      <p>{item.subtitle}</p>
                      <div className="subject-card-bottom">
                        <span>{item.questionCount} savol</span>
                        <span className={`pill ${item.published ? 'green' : 'neutral'}`}>
                          {item.published ? 'Nashr etilgan' : 'Qoralama'}
                        </span>
                      </div>
                    </article>
                  ))}
                  {!visibleSubjects.length && (
                    <div className="empty-state">Fanlar mavjud emas.</div>
                  )}
                </div>
              )}
              {view === 'questions' && (
                <section className="panel management-table">
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Savol</th>
                          <th>Fan</th>
                          <th>Daraja</th>
                          <th>Holat</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {questions.map((item) => (
                          <tr key={item.id}>
                            <td className="question-cell">{item.text}</td>
                            <td>{item.topicName}</td>
                            <td>
                              <span className="pill purple">{item.level}</span>
                            </td>
                            <td>
                              <span className={`pill ${item.published ? 'green' : 'neutral'}`}>
                                {item.published ? 'Faol' : 'Qoralama'}
                              </span>
                            </td>
                            <td>{actions('questions', item)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {!questions.length && (
                    <div className="empty-state">
                      {loading ? 'Yuklanmoqda...' : 'Savollar mavjud emas.'}
                    </div>
                  )}
                </section>
              )}
              {view === 'tests' && (
                <section className="panel management-table">
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Test</th>
                          <th>Fanlar</th>
                          <th>Savollar</th>
                          <th>Vaqt</th>
                          <th>Holat</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {visibleTests.map((item) => (
                          <tr key={item.id}>
                            <td>
                              <strong>{item.name}</strong>
                              <small className="cell-subtitle">
                                {item.mode === 'diagnostic' ? 'Diagnostika' : 'Mashq'}
                              </small>
                            </td>
                            <td>
                              {item.subjectIds
                                .map((id) => subjects.find((subject) => subject.id === id)?.name)
                                .filter(Boolean)
                                .join(', ') || '—'}
                            </td>
                            <td>
                              {item.questionCount}
                              <small className="cell-subtitle">{item.available} mavjud</small>
                            </td>
                            <td>{item.minutes} daqiqa</td>
                            <td>
                              <span
                                className={`pill ${item.published && item.available >= item.questionCount ? 'green' : 'neutral'}`}
                              >
                                {item.published && item.available >= item.questionCount
                                  ? 'Faol'
                                  : 'Qoralama'}
                              </span>
                            </td>
                            <td>{actions('tests', item)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {!visibleTests.length && <div className="empty-state">Testlar mavjud emas.</div>}
                </section>
              )}
              {(view === 'users' || view === 'results') && (
                <section className="panel management-table">
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Foydalanuvchi</th>
                          <th>Ruxsat</th>
                          <th>Mashg‘ulotlar</th>
                          <th>XP</th>
                          <th>Oxirgi faollik</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {users.map((account) => (
                          <tr key={account.id}>
                            <td>
                              <button
                                className="student-name user-link"
                                onClick={() => setSelectedUser(account.id)}
                              >
                                <span className="avatar">{account.name[0]}</span>
                                <span>
                                  <strong>{account.name}</strong>
                                  <small>{account.email}</small>
                                </span>
                              </button>
                            </td>
                            <td>
                              <span
                                className={`pill ${account.disabled ? 'orange' : account.role === 'admin' ? 'purple' : 'neutral'}`}
                              >
                                {account.disabled
                                  ? 'Bloklangan'
                                  : account.role === 'admin'
                                    ? 'Administrator'
                                    : 'O‘quvchi'}
                              </span>
                            </td>
                            <td>{account.sessionCount || 0}</td>
                            <td>{account.xp}</td>
                            <td>
                              {account.lastActive
                                ? new Date(account.lastActive).toLocaleDateString('uz-UZ')
                                : '—'}
                            </td>
                            <td>
                              <div className="row-actions">
                                <button
                                  className="icon-button"
                                  aria-label={`${account.name}: natijalar`}
                                  onClick={() => setSelectedUser(account.id)}
                                >
                                  <BarChart3 size={17} />
                                </button>
                                {view === 'users' && actions('users', account)}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {!users.length && (
                    <div className="empty-state">
                      {loading ? 'Yuklanmoqda...' : 'Foydalanuvchilar mavjud emas.'}
                    </div>
                  )}
                </section>
              )}
              {['questions', 'users', 'results'].includes(view) && (
                <div className="admin-pagination">
                  <button
                    className="text-button"
                    disabled={!page || loading}
                    onClick={() => setPage(page - 1)}
                  >
                    Oldingi
                  </button>
                  <span>{page + 1}-sahifa</span>
                  <button
                    className="text-button"
                    disabled={!hasMore || loading}
                    onClick={() => setPage(page + 1)}
                  >
                    Keyingi
                  </button>
                </div>
              )}
              {view === 'settings' && (
                <>
                  <SiteSettingsForm
                    key={version}
                    settings={settings}
                    busy={busy}
                    error={formError}
                    onSave={saveSettings}
                  />
                  {saved && (
                    <div className="save-indicator" role="status">
                      <Check size={15} />
                      Saqlandi
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </main>
      </div>
      {editor &&
        (editor.entity === 'users' ? (
          <UserEditor
            key={editor.item?.id || 'new-user'}
            account={editor.item}
            selfId={user.id}
            busy={busy}
            error={formError}
            onSave={save}
            onClose={() => setEditor(null)}
          />
        ) : (
          <ContentEditor
            key={editor.item?.id || `new-${editor.entity}`}
            entity={editor.entity}
            item={editor.item}
            subjects={subjects}
            busy={busy}
            error={formError}
            onSave={save}
            onClose={() => setEditor(null)}
          />
        ))}
      {remove && (
        <Modal title="O‘chirish" busy={busy} onClose={() => setRemove(null)}>
          <p className="delete-description">“{remove.name}” o‘chirilsinmi?</p>
          {remove.entity === 'subjects' && (
            <p className="muted small">
              Fanga bog‘langan savollar ham o‘chiriladi. Oldingi natijalar saqlanadi.
            </p>
          )}
          {formError && (
            <p className="login-error" role="alert">
              {formError}
            </p>
          )}
          <div className="editor-footer">
            <button className="secondary-button" disabled={busy} onClick={() => setRemove(null)}>
              Bekor qilish
            </button>
            <button className="primary-button danger-button" disabled={busy} onClick={deleteItem}>
              O‘chirish
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
