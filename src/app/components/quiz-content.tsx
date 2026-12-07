import { ArrowRight, Check, CheckCheck, Trophy } from 'lucide-react';
import type { QuizState, Topic } from '../data';
type Props = {
  quiz: QuizState;
  busy: boolean;
  recommended?: Topic;
  levelNames: string[];
  onSelect: (selected: number) => void;
  onCheck: () => void;
  onNext: () => void;
  onLesson: () => void;
  onResults: () => void;
};
export default function QuizContent({
  quiz,
  busy,
  recommended,
  levelNames,
  onSelect,
  onCheck,
  onNext,
  onLesson,
  onResults,
}: Props) {
  const correct = quiz.attempts.filter((attempt) => attempt.correct).length;
  if (quiz.done) {
    return (
      <div className="quiz-result">
        <span className="celebration">
          <Trophy size={42} />
        </span>
        <div className="score-summary">
          <div>
            <strong>
              {correct}
              <span>/{quiz.total}</span>
            </strong>
            <small>To‘g‘ri javob</small>
          </div>
          <div>
            <strong>{quiz.xp > 0 ? `+${quiz.xp}` : '0'}</strong>
            <small>XP</small>
          </div>
          <div>
            <strong>
              {Math.round((correct / quiz.total) * 100)}
              <span>%</span>
            </strong>
            <small>Aniqlik</small>
          </div>
        </div>
        {recommended && (
          <button className="primary-button full" onClick={onLesson}>
            {recommended.name}
            <ArrowRight size={17} />
          </button>
        )}
        <button className="text-button results-link" onClick={onResults}>
          Natijalarim
        </button>
        <span className="saved-note">
          <CheckCheck size={15} />
          Saqlandi
        </span>
      </div>
    );
  }
  return (
    <>
      <div className="quiz-top">
        <span>{quiz.question.topicName}</span>
        <span>
          {quiz.attempts.length + 1} / {quiz.total}
        </span>
      </div>
      <div className="progress quiz-progress">
        <span style={{ width: `${(quiz.attempts.length / quiz.total) * 100}%` }} />
      </div>
      <div className="question-meta">
        <span className="level-dots">
          {[1, 2, 3].map((level) => (
            <i key={level} className={level <= quiz.question.level ? 'filled' : ''} />
          ))}
          {levelNames[quiz.question.level - 1]}
        </span>
      </div>
      <h2 className="question-text">{quiz.question.text}</h2>
      <div className="answer-options">
        {quiz.question.options.map((option, index) => (
          <button
            key={index}
            disabled={quiz.checked || busy}
            className={[
              'answer',
              quiz.selected === index ? 'chosen' : '',
              quiz.checked && index === quiz.question.correct ? 'correct' : '',
              quiz.checked && quiz.selected === index && index !== quiz.question.correct
                ? 'wrong'
                : '',
            ].join(' ')}
            onClick={() => onSelect(index)}
          >
            <span>{String.fromCharCode(65 + index)}</span>
            <strong>{option}</strong>
            {quiz.checked && index === quiz.question.correct && <Check size={20} />}
          </button>
        ))}
      </div>
      {quiz.checked && (
        <div
          role="status"
          className={`feedback ${quiz.selected === quiz.question.correct ? 'success' : 'retry'}`}
        >
          <strong>
            {quiz.selected === quiz.question.correct
              ? 'To‘g‘ri javob'
              : 'To‘g‘ri javobni ko‘rib chiqing'}
          </strong>
          <p>{quiz.question.explanation}</p>
        </div>
      )}
      <div className="quiz-bottom">
        <span />
        <button
          className="primary-button"
          disabled={quiz.selected === null || busy}
          onClick={() => (quiz.checked ? onNext() : onCheck())}
        >
          {quiz.checked
            ? quiz.attempts.length === quiz.total - 1
              ? 'Yakunlash'
              : 'Keyingi'
            : 'Tekshirish'}
          <ArrowRight size={16} />
        </button>
      </div>
    </>
  );
}
