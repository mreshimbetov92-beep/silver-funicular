import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Check, Clock3, X } from 'lucide-react';
import { api, type AdminUser } from '../api';
import type { Attempt, Profile, Session, Topic } from '../data';
import Modal from '../components/modal';

type Detail = { user: AdminUser; profile: Profile; sessions: Session[]; hasMore: boolean };
type Review = Session & { attempts: Attempt[] };
export default function UserProgress({
  id,
  subjects,
  onBack,
}: {
  id: string;
  subjects: Topic[];
  onBack: () => void;
}) {
  const [data, setData] = useState<Detail | null>(null);
  const [page, setPage] = useState(0);
  const [days, setDays] = useState(0);
  const [error, setError] = useState('');
  const [review, setReview] = useState<Review | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api<Detail>(`/api/admin/users/${id}?page=${page}&days=${days}`)
      .then((value) => {
        if (active) {
          setData(value);
        }
      })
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
  }, [id, page, days]);
  async function open(sessionId: string) {
    setError('');
    try {
      const value = await api<{ session: Review }>(`/api/admin/users/${id}/sessions/${sessionId}`);
      setReview(value.session);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Natija yuklanmadi.');
    }
  }
  const profile = data?.profile;
  const accuracy = profile?.completed ? Math.round((profile.correct / profile.completed) * 100) : 0;
  return (
    <>
      <button className="text-button back-link" onClick={onBack}>
        <ArrowLeft size={16} />
        Foydalanuvchilar
      </button>
      {error && (
        <p className="login-error" role="alert">
          {error}
        </p>
      )}
      {data && profile && (
        <>
          <div className="user-detail-heading">
            <span className="avatar large-avatar">{data.user.name[0]}</span>
            <div>
              <h2>{data.user.name}</h2>
              <p>{data.user.email}</p>
            </div>
            <span className={`pill ${data.user.disabled ? 'orange' : 'green'}`}>
              {data.user.disabled ? 'Bloklangan' : 'Faol'}
            </span>
          </div>
          <div className="management-stats">
            <article className="panel">
              <span>Mashg‘ulotlar</span>
              <strong>{profile.sessionCount}</strong>
            </article>
            <article className="panel">
              <span>Javoblar</span>
              <strong>
                {profile.correct}
                <small> / {profile.completed}</small>
              </strong>
            </article>
            <article className="panel">
              <span>Aniqlik</span>
              <strong>{accuracy}%</strong>
            </article>
            <article className="panel">
              <span>Ballar</span>
              <strong>
                {profile.xp}
                <small> XP</small>
              </strong>
            </article>
          </div>
          <div className="panel progress-map">
            <h3>Fanlar bo‘yicha o‘zlashtirish</h3>
            <div className="subject-progress-grid">
              {subjects.map((subject) => (
                <article key={subject.id}>
                  <span className={`topic-symbol ${subject.color}`}>{subject.symbol}</span>
                  <div>
                    <strong>{subject.name}</strong>
                    <div className={`progress ${subject.color}`}>
                      <span style={{ width: `${profile.mastery[subject.id] || 0}%` }} />
                    </div>
                  </div>
                  <b>{profile.mastery[subject.id] || 0}%</b>
                </article>
              ))}
            </div>
          </div>
          <section className="panel management-table">
            <div className="panel-heading">
              <h3>Mashg‘ulotlar tarixi</h3>
              <div className="filter-tabs">
                {[
                  [0, 'Barchasi'],
                  [7, '7 kun'],
                  [30, '30 kun'],
                ].map(([value, label]) => (
                  <button
                    key={value}
                    className={days === value ? 'selected' : ''}
                    onClick={() => {
                      setDays(Number(value));
                      setPage(0);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Test</th>
                    <th>Sana</th>
                    <th>Holat</th>
                    <th>Natija</th>
                    <th>Vaqt</th>
                    <th>XP</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.sessions.map((session) => (
                    <tr key={session.id}>
                      <td>{session.title}</td>
                      <td>{new Date(session.date).toLocaleString('uz-UZ')}</td>
                      <td>
                        <span
                          className={`pill ${session.status === 'active' ? 'purple' : session.status === 'unfinished' ? 'orange' : 'green'}`}
                        >
                          {session.status === 'active'
                            ? 'Jarayonda'
                            : session.status === 'unfinished'
                              ? 'Tugallanmagan'
                              : 'Yakunlangan'}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`pill ${session.total && session.correct / session.total >= 0.65 ? 'green' : 'orange'}`}
                        >
                          {session.correct} / {session.total}
                        </span>
                      </td>
                      <td>
                        {session.durationSeconds == null
                          ? '—'
                          : `${Math.floor(session.durationSeconds / 60)}:${String(session.durationSeconds % 60).padStart(2, '0')}`}
                      </td>
                      <td>{session.xp > 0 ? `+${session.xp}` : '0'}</td>
                      <td>
                        <button
                          className="icon-button"
                          aria-label={`${session.title}: javoblar`}
                          onClick={() => open(session.id)}
                        >
                          <ArrowUpRight size={18} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!data.sessions.length && <div className="empty-state">Mashg‘ulotlar mavjud emas.</div>}
            <div className="admin-pagination">
              <button
                className="text-button"
                disabled={!page || loading}
                onClick={() => setPage(page - 1)}
              >
                Oldingi
              </button>
              <span>{page + 1}</span>
              <button
                className="text-button"
                disabled={!data.hasMore || loading}
                onClick={() => setPage(page + 1)}
              >
                Keyingi
              </button>
            </div>
          </section>
        </>
      )}
      {!data && loading && <div className="empty-state">Yuklanmoqda...</div>}
      {review && (
        <Modal title={review.title} onClose={() => setReview(null)} wide>
          <div className="review-summary">
            {review.status !== 'completed' && (
              <span>
                {review.answered} / {review.total} javob berilgan
              </span>
            )}
            <span>
              {review.correct} / {review.total}
            </span>
            <span>{review.xp > 0 ? `+${review.xp} XP` : '0 XP'}</span>
            <span>{new Date(review.date).toLocaleString('uz-UZ')}</span>
          </div>
          <div className="attempt-review">
            {review.attempts.map((attempt, index) => (
              <article key={index}>
                <div className="attempt-heading">
                  <span className={`pill ${attempt.correct ? 'green' : 'orange'}`}>
                    {attempt.correct ? <Check size={14} /> : <X size={14} />} {index + 1}
                  </span>
                  {attempt.seconds != null && (
                    <span>
                      <Clock3 size={13} />
                      {attempt.seconds} soniya
                    </span>
                  )}
                </div>
                <h3>{attempt.question.text}</h3>
                <div className="review-options">
                  {attempt.question.options.map((option, i) => (
                    <div
                      key={i}
                      className={`${attempt.question.correct === i ? 'correct' : ''} ${attempt.selected === i ? 'selected' : ''} ${attempt.selected === i && !attempt.correct ? 'incorrect' : ''}`}
                    >
                      <span>{String.fromCharCode(65 + i)}</span>
                      <strong>{option}</strong>
                      {attempt.question.correct === i && <Check size={15} />}{' '}
                      {attempt.selected === i && <small>Tanlangan</small>}
                    </div>
                  ))}
                </div>
                {attempt.question.explanation && <p>{attempt.question.explanation}</p>}
              </article>
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}
