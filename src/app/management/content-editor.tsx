import { useEffect, useState } from 'react';
import { Plus, Search, X, Check } from 'lucide-react';
import { api } from '../api';
import type { Assessment, ManagedQuestion, Topic } from '../data';
import Modal from '../components/modal';
import Select from '../components/select';
import Switch from '../components/switch';

type Entity = 'subjects' | 'questions' | 'tests';
type Item = Topic | ManagedQuestion | Assessment;
export default function ContentEditor({
  entity,
  item,
  subjects,
  busy,
  error,
  onSave,
  onClose,
}: {
  entity: Entity;
  item?: Item;
  subjects: Topic[];
  busy: boolean;
  error: string;
  onSave: (data: object) => void;
  onClose: () => void;
}) {
  const subject = item as Topic | undefined;
  const question = item as ManagedQuestion | undefined;
  const test = item as Assessment | undefined;
  const [name, setName] = useState(item && 'name' in item ? item.name : '');
  const [subtitle, setSubtitle] = useState(subject?.subtitle || '');
  const [symbol, setSymbol] = useState(subject?.symbol || 'x');
  const [color, setColor] = useState(subject?.color || 'purple');
  const [time, setTime] = useState(String(subject?.time || 10));
  const [theory, setTheory] = useState(subject?.theory?.join('\n\n') || '');
  const [example, setExample] = useState(subject?.example || '');
  const [published, setPublished] = useState(item?.published ?? false);
  const [position, setPosition] = useState(String(item && 'position' in item ? item.position : 0));
  const [topic, setTopic] = useState(question?.topic || subjects[0]?.id || '');
  const [level, setLevel] = useState(String(question?.level || 1));
  const [questionText, setQuestionText] = useState(question?.text || '');
  const [options, setOptions] = useState(question?.options || ['', '']);
  const [correct, setCorrect] = useState(String(question?.correct || 0));
  const [explanation, setExplanation] = useState(question?.explanation || '');
  const [mode, setMode] = useState(test?.mode || 'practice');
  const [count, setCount] = useState(String(test?.questionCount || 6));
  const [minutes, setMinutes] = useState(String(test?.minutes || 5));
  const [subjectIds, setSubjectIds] = useState<string[]>(test?.subjectIds || []);
  const [questionIds, setQuestionIds] = useState<string[]>(test?.questionIds || []);
  const [selection, setSelection] = useState(
    test?.selectQuestions || test?.questionIds?.length ? 'selected' : 'all',
  );
  const [pool, setPool] = useState<ManagedQuestion[]>([]);
  const [questionTopics, setQuestionTopics] = useState<Record<string, string>>({});
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(false);
  const [poolError, setPoolError] = useState('');
  useEffect(() => {
    if (entity !== 'tests' || selection !== 'selected') {
      return;
    }
    let active = true;
    setPoolError('');
    api<{ questions: ManagedQuestion[]; hasMore: boolean }>(
      `/api/admin/questions?subjects=${encodeURIComponent(subjectIds.join(','))}&q=${encodeURIComponent(search)}&page=${page}`,
    )
      .then((data) => {
        if (active) {
          setPool(data.questions);
          setMore(data.hasMore);
          setQuestionTopics((current) => {
            const next = { ...current };
            for (const q of data.questions) {
              next[q.id] = q.topic;
            }
            return next;
          });
        }
      })
      .catch((error) => {
        if (active) {
          setPoolError(error.message);
        }
      });
    return () => {
      active = false;
    };
  }, [entity, selection, subjectIds, search, page]);
  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (entity === 'subjects') {
      onSave({
        name,
        subtitle,
        symbol,
        color,
        time: Number(time),
        theory: theory
          .split(/\n\s*\n/)
          .map((part) => part.trim())
          .filter(Boolean),
        example,
        published,
        position: Number(position),
      });
    } else if (entity === 'questions') {
      onSave({
        topic,
        level: Number(level),
        text: questionText,
        options,
        correct: Number(correct),
        explanation,
        published,
      });
    } else {
      onSave({
        name,
        mode,
        questionCount: Number(count),
        minutes: Number(minutes),
        subjectIds,
        questionIds: selection === 'selected' ? questionIds : [],
        selectionMode: selection,
        published,
        position: Number(position),
      });
    }
  }
  const title = { subjects: 'Fan', questions: 'Savol', tests: 'Test' }[entity];
  return (
    <Modal
      title={`${title} ${item ? 'tahrirlash' : 'qo‘shish'}`}
      onClose={onClose}
      busy={busy}
      wide={entity !== 'subjects'}
    >
      <form onSubmit={submit} className="editor-form">
        {error && (
          <div className="login-error" role="alert">
            {error}
          </div>
        )}
        {entity !== 'questions' && (
          <label className="form-label">
            Nomi
            <input
              required
              maxLength={entity === 'subjects' ? 100 : 150}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
        )}
        {entity === 'subjects' && (
          <>
            <div className="form-grid">
              <label className="form-label">
                Yo‘nalish
                <input
                  maxLength={100}
                  value={subtitle}
                  onChange={(event) => setSubtitle(event.target.value)}
                />
              </label>
              <label className="form-label">
                Belgi
                <input
                  required
                  maxLength={8}
                  value={symbol}
                  onChange={(event) => setSymbol(event.target.value)}
                />
              </label>
              <label className="form-label">
                Rang
                <Select
                  label="Rang"
                  value={color}
                  onChange={setColor}
                  options={[
                    { value: 'purple', label: 'Binafsha' },
                    { value: 'orange', label: 'To‘q sariq' },
                    { value: 'green', label: 'Yashil' },
                    { value: 'blue', label: 'Ko‘k' },
                  ]}
                />
              </label>
              <label className="form-label">
                Dars vaqti, daqiqa
                <input
                  required
                  inputMode="numeric"
                  value={time}
                  onChange={(event) => setTime(event.target.value)}
                />
              </label>
            </div>
            <label className="form-label">
              Dars mazmuni
              <textarea
                rows={8}
                value={theory}
                onChange={(event) => setTheory(event.target.value)}
                placeholder="Har bir bo‘limni bo‘sh qator bilan ajrating"
              />
            </label>
            <label className="form-label">
              Yechilgan misol
              <textarea
                rows={3}
                maxLength={4000}
                value={example}
                onChange={(event) => setExample(event.target.value)}
              />
            </label>
          </>
        )}
        {entity === 'questions' && (
          <>
            <div className="form-grid">
              <label className="form-label">
                Fan
                <Select
                  label="Fan"
                  value={topic}
                  onChange={setTopic}
                  options={subjects.map((item) => ({ value: item.id, label: item.name }))}
                />
              </label>
              <label className="form-label">
                Daraja
                <Select
                  label="Daraja"
                  value={level}
                  onChange={setLevel}
                  options={[
                    { value: '1', label: '1' },
                    { value: '2', label: '2' },
                    { value: '3', label: '3' },
                  ]}
                />
              </label>
            </div>
            <label className="form-label">
              Savol
              <textarea
                required
                rows={3}
                maxLength={4000}
                value={questionText}
                onChange={(event) => setQuestionText(event.target.value)}
              />
            </label>
            <div className="editor-options">
              {options.map((option, index) => (
                <div key={index}>
                  <span>{String.fromCharCode(65 + index)}</span>
                  <input
                    aria-label={`Javob ${String.fromCharCode(65 + index)}`}
                    required
                    maxLength={1000}
                    value={option}
                    onChange={(event) =>
                      setOptions(
                        options.map((value, i) => (i === index ? event.target.value : value)),
                      )
                    }
                  />
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Javob ${index + 1} o‘chirish`}
                    disabled={options.length <= 2}
                    onClick={() => {
                      setOptions(options.filter((_, i) => i !== index));
                      setCorrect(
                        String(
                          Number(correct) > index
                            ? Number(correct) - 1
                            : Number(correct) === index
                              ? 0
                              : Number(correct),
                        ),
                      );
                    }}
                  >
                    <X size={16} />
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              className="text-button"
              disabled={options.length >= 8}
              onClick={() => setOptions([...options, ''])}
            >
              <Plus size={15} />
              Javob qo‘shish
            </button>
            <label className="form-label">
              To‘g‘ri javob
              <Select
                label="To‘g‘ri javob"
                value={correct}
                onChange={setCorrect}
                options={options.map((value, index) => ({
                  value: String(index),
                  label: `${String.fromCharCode(65 + index)} · ${value || '—'}`,
                }))}
              />
            </label>
            <label className="form-label">
              Yechim izohi
              <textarea
                rows={3}
                maxLength={4000}
                value={explanation}
                onChange={(event) => setExplanation(event.target.value)}
              />
            </label>
          </>
        )}
        {entity === 'tests' && (
          <>
            <div className="form-grid">
              <label className="form-label">
                Test turi
                <Select
                  label="Test turi"
                  value={mode}
                  onChange={(value) => setMode(value as Assessment['mode'])}
                  options={[
                    { value: 'practice', label: 'Mashq' },
                    { value: 'diagnostic', label: 'Diagnostika' },
                  ]}
                />
              </label>
              <label className="form-label">
                Savollar soni
                <input
                  required
                  inputMode="numeric"
                  value={count}
                  onChange={(event) => setCount(event.target.value)}
                />
              </label>
              <label className="form-label">
                Vaqt, daqiqa
                <input
                  required
                  inputMode="numeric"
                  value={minutes}
                  onChange={(event) => setMinutes(event.target.value)}
                />
              </label>
              <label className="form-label">
                Savollar to‘plami
                <Select
                  label="Savollar to‘plami"
                  value={selection}
                  onChange={setSelection}
                  options={[
                    { value: 'all', label: 'Fanlardagi barcha savollar' },
                    { value: 'selected', label: 'Tanlangan savollar' },
                  ]}
                />
              </label>
            </div>
            <div className="form-label">Fanlar</div>
            <div className="choice-chips">
              {subjects.map((subject) => (
                <button
                  type="button"
                  key={subject.id}
                  aria-pressed={subjectIds.includes(subject.id)}
                  className={subjectIds.includes(subject.id) ? 'selected' : ''}
                  onClick={() => {
                    const nextSubjectIds = subjectIds.includes(subject.id)
                      ? subjectIds.filter((id) => id !== subject.id)
                      : [...subjectIds, subject.id];
                    setSubjectIds(nextSubjectIds);
                    setQuestionIds((current) =>
                      current.filter(
                        (id) => !questionTopics[id] || nextSubjectIds.includes(questionTopics[id]),
                      ),
                    );
                    setPage(0);
                  }}
                >
                  {subjectIds.includes(subject.id) && <Check size={14} />} {subject.name}
                </button>
              ))}
            </div>
            {selection === 'selected' && (
              <div className="question-picker">
                <div className="picker-toolbar">
                  <div className="search-control">
                    <Search size={16} />
                    <input
                      aria-label="Test savollarini qidirish"
                      value={search}
                      onChange={(event) => {
                        setSearch(event.target.value);
                        setPage(0);
                      }}
                      placeholder="Savol qidirish"
                    />
                  </div>
                  <span>{questionIds.length} tanlangan</span>
                </div>
                {poolError && <p role="alert">{poolError}</p>}
                <div className="picker-questions">
                  {pool.map((question) => (
                    <button
                      key={question.id}
                      className={`picker-row ${questionIds.includes(question.id) ? 'selected' : ''}`}
                      aria-pressed={questionIds.includes(question.id)}
                      type="button"
                      onClick={() =>
                        setQuestionIds(
                          questionIds.includes(question.id)
                            ? questionIds.filter((id) => id !== question.id)
                            : [...questionIds, question.id],
                        )
                      }
                    >
                      <span className="selection-box">
                        {questionIds.includes(question.id) && <Check size={13} />}
                      </span>
                      <span>{question.text}</span>
                    </button>
                  ))}
                </div>
                <div className="admin-pagination">
                  <button
                    type="button"
                    className="text-button"
                    disabled={!page}
                    onClick={() => setPage(page - 1)}
                  >
                    Oldingi
                  </button>
                  <span>{page + 1}</span>
                  <button
                    type="button"
                    className="text-button"
                    disabled={!more}
                    onClick={() => setPage(page + 1)}
                  >
                    Keyingi
                  </button>
                </div>
              </div>
            )}
          </>
        )}
        <div className="form-grid compact-fields">
          {entity !== 'questions' && (
            <label className="form-label">
              Tartib
              <input
                inputMode="numeric"
                value={position}
                onChange={(event) => setPosition(event.target.value)}
              />
            </label>
          )}
          <div className="switch-field">
            <span>Nashr etilgan</span>
            <Switch checked={published} onChange={setPublished} label="Nashr etilgan" />
          </div>
        </div>
        <div className="editor-footer">
          <button className="secondary-button" type="button" disabled={busy} onClick={onClose}>
            Bekor qilish
          </button>
          <button className="primary-button" disabled={busy} type="submit">
            {busy ? 'Saqlanmoqda...' : 'Saqlash'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
