import { useState } from 'react';
import { api } from './api';

export default function PasswordForm() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      await api('/api/password', 'PUT', { currentPassword, password });
      setCurrentPassword('');
      setPassword('');
      setSaved(true);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Parol o‘zgarmadi.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="password-form" onSubmit={save}>
      <h3>Parolni o‘zgartirish</h3>
      <p className="small muted">Boshqa qurilmalardagi sessiyalar yopiladi.</p>
      <label className="form-label">
        Joriy parol
        <input
          type="password"
          autoComplete="current-password"
          required
          maxLength={128}
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
        />
      </label>
      <label className="form-label">
        Yangi parol
        <input
          type="password"
          autoComplete="new-password"
          required
          minLength={12}
          maxLength={128}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </label>
      {error && (
        <p className="login-error" role="alert">
          {error}
        </p>
      )}
      {saved && (
        <p className="login-message" role="status">
          Parol yangilandi.
        </p>
      )}
      <button className="secondary-button full" disabled={busy} type="submit">
        {busy ? 'Saqlanmoqda...' : 'Parolni yangilash'}
      </button>
    </form>
  );
}
