import { useState } from 'react';
import type { SiteSettings } from '../data';
import Switch from '../components/switch';

export default function SiteSettingsForm({
  settings,
  busy,
  error,
  onSave,
}: {
  settings: SiteSettings;
  busy: boolean;
  error: string;
  onSave: (value: SiteSettings) => void;
}) {
  const [draft, setDraft] = useState(settings);
  const [goals, setGoals] = useState(settings.dailyGoals.join(', '));
  const [numericDraft, setNumericDraft] = useState<Record<string, string>>({
    correctXp: String(settings.correctXp),
    incorrectXp: String(settings.incorrectXp),
    masteryGain: String(settings.masteryGain),
    masteryLoss: String(settings.masteryLoss),
    intermediateThreshold: String(settings.intermediateThreshold),
    advancedThreshold: String(settings.advancedThreshold),
  });
  const fields = [
    ['name', 'Sayt nomi'],
    ['tagline', 'Shior'],
    ['heroTitle', 'Bosh sahifa sarlavhasi'],
    ['heroDescription', 'Bosh sahifa tavsifi'],
  ] as const;
  const numbers = [
    ['correctXp', 'To‘g‘ri javob XP'],
    ['incorrectXp', 'Xato javob XP'],
    ['masteryGain', 'O‘zlashtirish o‘sishi'],
    ['masteryLoss', 'O‘zlashtirish kamayishi'],
    ['intermediateThreshold', 'O‘rta daraja chegarasi'],
    ['advancedThreshold', 'Yuqori daraja chegarasi'],
  ] as const;
  return (
    <form
      className="panel site-settings editor-form"
      onSubmit={(event) => {
        event.preventDefault();
        onSave({
          ...draft,
          dailyGoals: goals.split(',').map((value) => Number(value.trim())),
          correctXp: Number(numericDraft.correctXp),
          incorrectXp: Number(numericDraft.incorrectXp),
          masteryGain: Number(numericDraft.masteryGain),
          masteryLoss: Number(numericDraft.masteryLoss),
          intermediateThreshold: Number(numericDraft.intermediateThreshold),
          advancedThreshold: Number(numericDraft.advancedThreshold),
        });
      }}
    >
      {error && (
        <p className="login-error" role="alert">
          {error}
        </p>
      )}
      <div className="settings-section">
        <h3>Sayt</h3>
        <div className="form-grid">
          {fields.map(([key, label]) => (
            <label className="form-label" key={key}>
              {label}
              <input
                required={key === 'name' || key === 'heroTitle'}
                maxLength={key === 'name' ? 40 : key === 'heroDescription' ? 1000 : 200}
                value={draft[key]}
                onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
              />
            </label>
          ))}
        </div>
        <div className="switch-field">
          <span>Ro‘yxatdan o‘tish</span>
          <Switch
            label="Ro‘yxatdan o‘tish"
            checked={draft.registrationOpen}
            onChange={(value) => setDraft({ ...draft, registrationOpen: value })}
          />
        </div>
      </div>
      <div className="settings-section">
        <h3>Ta’lim sozlamalari</h3>
        <label className="form-label">
          Kunlik maqsadlar, daqiqa
          <input required value={goals} onChange={(event) => setGoals(event.target.value)} />
        </label>
        <div className="form-grid">
          {draft.levelNames.map((name, index) => (
            <label className="form-label" key={index}>
              {index + 1}-daraja nomi
              <input
                required
                maxLength={40}
                value={name}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    levelNames: draft.levelNames.map((value, i) =>
                      i === index ? event.target.value : value,
                    ),
                  })
                }
              />
            </label>
          ))}
          {numbers.map(([key, label]) => (
            <label className="form-label" key={key}>
              {label}
              <input
                required
                inputMode="numeric"
                value={numericDraft[key]}
                onChange={(event) =>
                  setNumericDraft({ ...numericDraft, [key]: event.target.value })
                }
              />
            </label>
          ))}
        </div>
      </div>
      <div className="editor-footer">
        <button className="primary-button" type="submit" disabled={busy}>
          {busy ? 'Saqlanmoqda...' : 'Saqlash'}
        </button>
      </div>
    </form>
  );
}
