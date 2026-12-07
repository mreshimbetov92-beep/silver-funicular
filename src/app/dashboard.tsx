import { useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowRight,
  BookOpen,
  Check,
  CheckCheck,
  Clock3,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Play,
  Route,
  Search,
  Settings2,
  Target,
  Trophy,
  Zap,
  ChartNoAxesCombined,
} from 'lucide-react';
import { api, type User } from './api';
import type { Assessment, Catalog, Profile, QuizState, Question, Topic } from './data';
import Brand from './components/brand';
import LearningArt from './components/learning-art';
import Modal from './components/modal';
import Select from './components/select';
import QuizContent from './components/quiz-content';
import PasswordForm from './password-form';

type View = 'dashboard' | 'path' | 'practice' | 'results';
const navigation = [
  { id: 'dashboard', label: 'Bosh sahifa', icon: LayoutDashboard },
  { id: 'path', label: 'Fanlar', icon: Route },
  { id: 'practice', label: 'Testlar', icon: BookOpen },
  { id: 'results', label: 'Natijalarim', icon: ChartNoAxesCombined },
] as const;

export default function Dashboard({
  user,
  onLogout,
}: {
  user: User;
  onLogout: () => Promise<void>;
}) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [view, setView] = useState<View>('dashboard');
  const [menu, setMenu] = useState(false);
  const [query, setQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [lesson, setLesson] = useState<string | null>(null);
  const [quiz, setQuiz] = useState<QuizState | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftGoal, setDraftGoal] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  async function load() {
    setError('');
    try {
      const [a, b] = await Promise.all([
        api<Catalog>('/api/catalog'),
        api<{ profile: Profile }>('/api/profile'),
      ]);
      setCatalog(a);
      setProfile(b.profile);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Yuklanmadi.');
    }
  }
  useEffect(() => {
    load();
    const focus = () => {
      if (document.visibilityState === 'visible') {
        load();
      }
    };
    window.addEventListener('focus', focus);
    return () => window.removeEventListener('focus', focus);
  }, []);
  function navigate(next: View) {
    setView(next);
    setMenu(false);
    setQuery('');
    setSubjectFilter('');
    setError('');
    setNotice('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  async function start(test: Assessment) {
    if (busy) {
      return;
    }
    setBusy(true);
    setError('');
    try {
      const data = await api<{
        id: string;
        question: Question;
        total: number;
        title: string;
        mode: Assessment['mode'];
        topic: string;
      }>('/api/quizzes', 'POST', { testId: test.id });
      setLesson(null);
      setQuiz({
        ...data,
        attempts: [],
        selected: null,
        checked: false,
        done: false,
        nextQuestion: null,
        finalProfile: null,
        xp: 0,
      });
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Test boshlanmadi.');
    } finally {
      setBusy(false);
    }
  }
  async function checkAnswer() {
    if (!quiz || quiz.selected === null || busy) {
      return;
    }
    setBusy(true);
    setError('');
    try {
      const data = await api<{
        correct: number;
        explanation: string;
        nextQuestion: Question | null;
        profile: Profile | null;
        xp: number | null;
      }>(`/api/quizzes/${quiz.id}/answers`, 'POST', {
        questionId: quiz.question.id,
        selected: quiz.selected,
      });
      setQuiz({
        ...quiz,
        question: { ...quiz.question, correct: data.correct, explanation: data.explanation },
        checked: true,
        nextQuestion: data.nextQuestion,
        finalProfile: data.profile,
        xp: data.xp || 0,
      });
      if (data.profile) {
        setProfile(data.profile);
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Javob saqlanmadi.');
    } finally {
      setBusy(false);
    }
  }
  function next() {
    if (!quiz || quiz.selected === null || busy) {
      return;
    }
    const attempts = [
      ...quiz.attempts,
      {
        question: quiz.question,
        correct: quiz.selected === quiz.question.correct,
        selected: quiz.selected,
      },
    ];
    if (quiz.finalProfile) {
      setQuiz({ ...quiz, attempts, done: true });
    } else if (quiz.nextQuestion) {
      setQuiz({
        ...quiz,
        attempts,
        question: quiz.nextQuestion,
        selected: null,
        checked: false,
        nextQuestion: null,
      });
    }
  }
  function openSettings() {
    if (!profile || !catalog) {
      return;
    }
    setDraftName(profile.name);
    setDraftGoal(
      String(
        catalog.settings.dailyGoals.includes(profile.goal)
          ? profile.goal
          : catalog.settings.dailyGoals[0],
      ),
    );
    setSettingsOpen(true);
    setError('');
  }
  async function saveSettings(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await api<{ profile: Profile }>('/api/profile', 'PATCH', {
        name: draftName,
        goal: Number(draftGoal),
      });
      setProfile(data.profile);
      setSettingsOpen(false);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Saqlanmadi.');
    } finally {
      setBusy(false);
    }
  }
  function exportResults() {
    if (!profile || !catalog) {
      return;
    }
    const lines = [
      ['Ism', 'Fan', 'O‘zlashtirish (%)'],
      ...catalog.subjects.map((subject) => [
        profile.name,
        subject.name,
        profile.mastery[subject.id] || 0,
      ]),
      [],
      ['Sana', 'Test', 'To‘g‘ri', 'Jami', 'XP'],
      ...profile.sessions.map((session) => [
        session.date,
        session.title,
        session.correct,
        session.total,
        session.xp,
      ]),
    ];
    const csv =
      '\uFEFF' +
      lines
        .map((row) =>
          row
            .map(
              (value) =>
                '"' +
                String(value)
                  .replace(/^[=+@\-\t\r]/, "'$&")
                  .replace(/"/g, '""') +
                '"',
            )
            .join(','),
        )
        .join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Natijalar.csv';
    link.click();
    URL.revokeObjectURL(url);
    setNotice('Hisobot yuklandi.');
  }
  if (!catalog || !profile) {
    return (
      <div className="login-loading" role="status">
        {error ? (
          <div className="empty-state">
            <p role="alert">{error}</p>
            <button className="primary-button" onClick={load}>
              Qayta urinish
            </button>
            <button
              className="text-button"
              onClick={() => onLogout().catch((error) => setError(error.message))}
            >
              Hisobdan chiqish
            </button>
          </div>
        ) : (
          'Yuklanmoqda...'
        )}
      </div>
    );
  }
  const subjects = catalog.subjects;
  const recommended = [...subjects].sort(
    (a, b) => (profile.mastery[a.id] || 0) - (profile.mastery[b.id] || 0),
  )[0];
  const overall = subjects.length
    ? Math.round(
        subjects.reduce((sum, subject) => sum + (profile.mastery[subject.id] || 0), 0) /
          subjects.length,
      )
    : 0;
  const accuracy = profile.completed ? Math.round((profile.correct / profile.completed) * 100) : 0;
  const goalPercent = Math.min(100, Math.round((profile.minutes / profile.goal) * 100));
  const diagnostic = catalog.tests.find((test) => test.mode === 'diagnostic');
  const currentLesson = subjects.find((subject) => subject.id === lesson);
  const lessonTest = currentLesson
    ? catalog.tests.find(
        (test) =>
          test.mode === 'practice' &&
          test.subjectIds.length === 1 &&
          test.subjectIds[0] === currentLesson.id,
      ) ||
      catalog.tests.find(
        (test) => test.subjectIds.includes(currentLesson.id) && test.mode === 'practice',
      )
    : null;
  const matchedSubjects = subjects.filter((subject) =>
    `${subject.name} ${subject.subtitle}`.toLowerCase().includes(query.toLowerCase()),
  );
  const matchedTests = catalog.tests.filter(
    (test) =>
      test.name.toLowerCase().includes(query.toLowerCase()) &&
      (!subjectFilter || test.subjectIds.includes(subjectFilter)),
  );
  const title = navigation.find((item) => item.id === view)!.label;
  function SubjectCard({ subject }: { subject: Topic }) {
    const mastery = profile!.mastery[subject.id] || 0;
    return (
      <article className="topic-card">
        <div className={`topic-art ${subject.color}`}>
          <span>{subject.symbol}</span>
          <div className="art-ring" />
          {subject.subtitle && <span className="topic-tag">{subject.subtitle}</span>}
        </div>
        <div className="topic-body">
          <div className="topic-meta">
            <span>
              {mastery >= catalog!.settings.advancedThreshold ? 'Mustahkamlash' : 'O‘rganish'}
            </span>
            <span>
              <Clock3 size={12} />
              {subject.time} daq.
            </span>
          </div>
          <h3>{subject.name}</h3>
          <div className="progress-label">
            <span>O‘zlashtirish</span>
            <strong>{mastery}%</strong>
          </div>
          <div className={`progress ${subject.color}`}>
            <span style={{ width: `${mastery}%` }} />
          </div>
          <button
            className="topic-link"
            onClick={() => {
              setLesson(subject.id);
              setError('');
            }}
          >
            Darsni ochish
            <ArrowRight size={16} />
          </button>
        </div>
      </article>
    );
  }
  function History() {
    return profile!.sessions.length ? (
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Test</th>
              <th>Sana</th>
              <th>Natija</th>
              <th>XP</th>
            </tr>
          </thead>
          <tbody>
            {profile!.sessions.map((session) => (
              <tr key={session.id}>
                <td>{session.title}</td>
                <td>{new Date(session.date).toLocaleDateString('uz-UZ')}</td>
                <td>
                  <span
                    className={`pill ${session.correct / session.total >= 0.65 ? 'green' : 'orange'}`}
                  >
                    {session.correct} / {session.total}
                  </span>
                </td>
                <td>{session.xp > 0 ? `+${session.xp}` : '0'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ) : (
      <div className="empty-state">
        <BookOpen size={30} />
        <h3>Hozircha natijalar yo‘q</h3>
        <button className="primary-button" onClick={() => navigate('practice')}>
          Testlar
          <ArrowRight size={16} />
        </button>
      </div>
    );
  }
  return (
    <div className="app-shell learner-shell">
      {menu && (
        <button
          className="sidebar-backdrop"
          aria-label="Menyuni yopish"
          onClick={() => setMenu(false)}
        />
      )}
      <aside className={`sidebar ${menu ? 'open' : ''}`}>
        <Brand name={catalog.settings.name} onClick={() => navigate('dashboard')} />
        <div className="workspace">
          <span className="workspace-icon">
            <GraduationCap size={19} />
          </span>
          <div>
            <strong>Mening makonim</strong>
            <span>O‘quvchi</span>
          </div>
        </div>
        <nav aria-label="Asosiy menyu">
          {navigation.map((item) => (
            <button
              className={`nav-item ${view === item.id ? 'active' : ''}`}
              key={item.id}
              onClick={() => navigate(item.id)}
            >
              <item.icon size={19} />
              {item.label}
              {item.id === 'path' && <span className="nav-count">{subjects.length}</span>}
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
          <button className="profile" onClick={openSettings}>
            <span className="avatar">{profile.name[0]}</span>
            <span>
              <strong>{profile.name}</strong>
              <small>O‘quvchi</small>
            </span>
            <Settings2 size={17} />
          </button>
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
            <span>Mening makonim</span>
            <span> / </span>
            <strong>{title}</strong>
          </div>
          <div className="topbar-actions">
            {(view === 'path' || view === 'practice') && (
              <div className="search-control">
                <Search size={17} />
                <input
                  aria-label="Qidirish"
                  placeholder="Qidirish..."
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
            )}
            <button
              className="avatar top-avatar"
              aria-label="Profil sozlamalari"
              onClick={openSettings}
            >
              {profile.name[0]}
            </button>
          </div>
        </header>
        <main>
          <div className="page-intro">
            <div>
              <h1>{view === 'dashboard' ? `Salom, ${profile.name}` : title}</h1>
              {view === 'dashboard' && (
                <p>
                  {new Date().toLocaleDateString('uz-UZ', {
                    year: 'numeric',
                    day: '2-digit',
                    month: '2-digit',
                    timeZone: 'Asia/Tashkent',
                  })}
                </p>
              )}
            </div>
            {view === 'results' && (
              <button className="secondary-button" onClick={exportResults}>
                <ArrowDownToLine size={16} />
                CSV
              </button>
            )}
          </div>
          {error && !quiz && !settingsOpen && !currentLesson && (
            <p className="login-error" role="alert">
              {error}
            </p>
          )}
          {notice && (
            <p className="save-indicator" role="status">
              <Check size={15} />
              {notice}
            </p>
          )}
          {view === 'dashboard' && (
            <>
              <section className="hero">
                <div className="hero-copy">
                  <h2>{catalog.settings.heroTitle}</h2>
                  <p>{catalog.settings.heroDescription}</p>
                  <div className="hero-actions">
                    {recommended && (
                      <button className="primary-button" onClick={() => setLesson(recommended.id)}>
                        Davom etish
                        <ArrowRight size={17} />
                      </button>
                    )}
                    {diagnostic && (
                      <button
                        className="hero-secondary"
                        disabled={busy}
                        onClick={() => start(diagnostic)}
                      >
                        <Play size={14} />
                        Diagnostika
                      </button>
                    )}
                  </div>
                </div>
                <LearningArt />
              </section>
              <div className="stats-grid">
                {[
                  [ChartNoAxesCombined, 'O‘zlashtirish', `${overall}%`, 'purple'],
                  [CheckCheck, 'Javoblar', String(profile.completed), 'green'],
                  [Clock3, 'Faol kunlar', String(profile.activeDays.length), 'orange'],
                  [Zap, 'Ballar', `${profile.xp} XP`, 'yellow'],
                ].map(([Icon, label, value, color]) => {
                  const StatIcon = Icon as typeof Zap;
                  return (
                    <div className="stat-card" key={String(label)}>
                      <span className={`stat-icon ${color}`}>
                        <StatIcon size={20} />
                      </span>
                      <div>
                        <span>{String(label)}</span>
                        <strong>{String(value)}</strong>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="dashboard-columns">
                <section className="main-column">
                  <div className="section-heading">
                    <h2>Fanlar</h2>
                    <button className="text-button" onClick={() => navigate('path')}>
                      Barchasi
                      <ArrowRight size={15} />
                    </button>
                  </div>
                  <div className="course-grid">
                    {[...subjects]
                      .sort((a, b) => (profile.mastery[a.id] || 0) - (profile.mastery[b.id] || 0))
                      .slice(0, 4)
                      .map((subject) => (
                        <SubjectCard key={subject.id} subject={subject} />
                      ))}
                  </div>
                  {!subjects.length && <div className="empty-state">Fanlar hali qo‘shilmagan.</div>}
                </section>
                <aside className="right-column">
                  <div className="panel daily-goal">
                    <div className="panel-heading">
                      <h3>Bugungi maqsad</h3>
                      <button
                        className="icon-button"
                        aria-label="Kunlik maqsad"
                        onClick={openSettings}
                      >
                        <Settings2 size={16} />
                      </button>
                    </div>
                    <div className="goal-content">
                      <div
                        className="goal-ring"
                        style={{ background: `conic-gradient(#8061cf ${goalPercent}%,#f0edf6 0)` }}
                      >
                        <div>
                          <Target size={26} />
                          <strong>{goalPercent}%</strong>
                        </div>
                      </div>
                      <div>
                        <strong>
                          {profile.minutes}
                          <span> / {profile.goal} daqiqa</span>
                        </strong>
                        <p>{goalPercent >= 100 ? 'Maqsad bajarildi' : 'Bugungi faollik'}</p>
                      </div>
                    </div>
                  </div>
                  <div className="panel mastery-panel">
                    <div className="panel-heading">
                      <h3>Bilim xaritasi</h3>
                    </div>
                    {subjects.map((subject) => (
                      <button
                        className="mastery-row"
                        key={subject.id}
                        onClick={() => setLesson(subject.id)}
                      >
                        <span className={`topic-symbol ${subject.color}`}>{subject.symbol}</span>
                        <span className="mastery-details">
                          <span>{subject.name}</span>
                          <span className={`progress ${subject.color}`}>
                            <span style={{ width: `${profile.mastery[subject.id] || 0}%` }} />
                          </span>
                        </span>
                        <strong>{profile.mastery[subject.id] || 0}%</strong>
                      </button>
                    ))}
                  </div>
                </aside>
              </div>
            </>
          )}
          {view === 'path' && (
            <div className="exercise-grid subject-library">
              {matchedSubjects.map((subject) => (
                <SubjectCard key={subject.id} subject={subject} />
              ))}
              {!matchedSubjects.length && <div className="empty-state">Fan topilmadi.</div>}
            </div>
          )}
          {view === 'practice' && (
            <>
              <div className="library-toolbar">
                <span className="muted small">{matchedTests.length} test</span>
                <Select
                  label="Fan filtri"
                  value={subjectFilter}
                  onChange={setSubjectFilter}
                  options={[
                    { value: '', label: 'Barcha fanlar' },
                    ...subjects.map((subject) => ({ value: subject.id, label: subject.name })),
                  ]}
                />
              </div>
              <div className="exercise-grid">
                {matchedTests.map((test) => (
                  <article className="panel exercise-card" key={test.id}>
                    <span
                      className={`topic-symbol large ${subjects.find((subject) => subject.id === test.subjectIds[0])?.color || 'purple'}`}
                    >
                      <BookOpen size={25} />
                    </span>
                    <span className="small muted">
                      {test.mode === 'diagnostic' ? 'Diagnostika' : 'Mashq'}
                    </span>
                    <h2>{test.name}</h2>
                    <div className="exercise-meta">
                      <span>
                        <BookOpen size={14} />
                        {test.questionCount} savol
                      </span>
                      <span>
                        <Clock3 size={14} />
                        {test.minutes} daqiqa
                      </span>
                    </div>
                    <button className="primary-button" disabled={busy} onClick={() => start(test)}>
                      Boshlash
                      <ArrowRight size={16} />
                    </button>
                  </article>
                ))}
              </div>
              {!matchedTests.length && <div className="empty-state">Testlar mavjud emas.</div>}
            </>
          )}
          {view === 'results' && (
            <>
              <div className="results-summary">
                <div className="panel result-stat">
                  <span className="stat-icon purple">
                    <Target size={23} />
                  </span>
                  <span>O‘zlashtirish</span>
                  <strong>{overall}%</strong>
                </div>
                <div className="panel result-stat">
                  <span className="stat-icon green">
                    <CheckCheck size={23} />
                  </span>
                  <span>Aniqlik</span>
                  <strong>{profile.completed ? `${accuracy}%` : '—'}</strong>
                </div>
                <div className="panel result-stat">
                  <span className="stat-icon orange">
                    <Trophy size={23} />
                  </span>
                  <span>Mashg‘ulotlar</span>
                  <strong>{profile.sessionCount}</strong>
                </div>
              </div>
              <section className="panel history-panel">
                <div className="panel-heading">
                  <h3>Mashg‘ulotlar tarixi</h3>
                </div>
                <History />
              </section>
            </>
          )}
        </main>
      </div>
      {currentLesson && (
        <Modal title={currentLesson.name} busy={busy} onClose={() => setLesson(null)}>
          <div className="lesson-heading">
            <span className={`topic-symbol large ${currentLesson.color}`}>
              {currentLesson.symbol}
            </span>
            <span>{currentLesson.subtitle}</span>
          </div>
          <div className="lesson-content">
            {currentLesson.theory.map((paragraph, index) => (
              <div key={index}>
                <span>{String(index + 1).padStart(2, '0')}</span>
                <p>{paragraph}</p>
              </div>
            ))}
          </div>
          {currentLesson.example && (
            <div className="example-box">
              <span>YECHILGAN MISOL</span>
              <strong>{currentLesson.example}</strong>
            </div>
          )}
          {error && (
            <p className="login-error" role="alert">
              {error}
            </p>
          )}
          {lessonTest && (
            <button
              className="primary-button full"
              disabled={busy}
              onClick={() => start(lessonTest)}
            >
              Mashq qilish
              <ArrowRight size={17} />
            </button>
          )}
        </Modal>
      )}
      {settingsOpen && (
        <Modal title="Profil sozlamalari" busy={busy} onClose={() => setSettingsOpen(false)}>
          {error && (
            <p className="login-error" role="alert">
              {error}
            </p>
          )}
          <form onSubmit={saveSettings} className="editor-form">
            <label className="form-label">
              Ism
              <input
                required
                maxLength={28}
                value={draftName}
                onChange={(event) => setDraftName(event.target.value)}
              />
            </label>
            <label className="form-label">
              Kunlik maqsad
              <Select
                label="Kunlik maqsad"
                value={draftGoal}
                onChange={setDraftGoal}
                options={catalog.settings.dailyGoals.map((goal) => ({
                  value: String(goal),
                  label: `${goal} daqiqa`,
                }))}
              />
            </label>
            <button className="primary-button full" type="submit" disabled={busy}>
              Saqlash
              <Check size={16} />
            </button>
          </form>
          <PasswordForm />
        </Modal>
      )}
      {quiz && (
        <Modal
          title={quiz.done ? 'Test yakunlandi' : quiz.title}
          busy={busy}
          onClose={() => setQuiz(null)}
        >
          {error && (
            <p className="login-error" role="alert">
              {error}
            </p>
          )}
          <QuizContent
            quiz={quiz}
            busy={busy}
            recommended={recommended}
            levelNames={catalog.settings.levelNames}
            onSelect={(selected) => setQuiz({ ...quiz, selected })}
            onCheck={checkAnswer}
            onNext={next}
            onLesson={() => {
              setQuiz(null);
              if (recommended) {
                setLesson(recommended.id);
              }
            }}
            onResults={() => {
              setQuiz(null);
              navigate('results');
            }}
          />
        </Modal>
      )}
    </div>
  );
}
