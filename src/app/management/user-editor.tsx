import { useState } from 'react';
import type { AdminUser } from '../api';
import Modal from '../components/modal';
import Select from '../components/select';
import Switch from '../components/switch';

export default function UserEditor({
  account,
  selfId,
  busy,
  error,
  onSave,
  onClose,
}: {
  account?: AdminUser;
  selfId: string;
  busy: boolean;
  error: string;
  onSave: (data: object) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(account?.name || '');
  const [email, setEmail] = useState(account?.email || '');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState(account?.role || 'student');
  const [disabled, setDisabled] = useState(account?.disabled || false);
  return (
    <Modal
      title={account ? 'Hisobni tahrirlash' : 'Foydalanuvchi qo‘shish'}
      onClose={onClose}
      busy={busy}
    >
      <form
        className="editor-form"
        onSubmit={(event) => {
          event.preventDefault();
          onSave({ name, email, role, disabled, ...(password ? { password } : {}) });
        }}
      >
        {error && (
          <p className="login-error" role="alert">
            {error}
          </p>
        )}
        <label className="form-label">
          Ism
          <input
            required
            maxLength={28}
            autoComplete="off"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label className="form-label">
          Elektron pochta
          <input
            required
            type="email"
            maxLength={254}
            autoComplete="off"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <label className="form-label">
          {account ? 'Yangi parol' : 'Parol'}
          <input
            type="password"
            autoComplete="new-password"
            required={!account}
            minLength={12}
            maxLength={128}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        <label className="form-label">
          Ruxsat
          <Select
            label="Ruxsat"
            disabled={account?.id === selfId}
            value={role}
            onChange={(value) => setRole(value as AdminUser['role'])}
            options={[
              { value: 'student', label: 'O‘quvchi' },
              { value: 'admin', label: 'Administrator' },
            ]}
          />
        </label>
        <div className="switch-field">
          <span>Hisob faol</span>
          <Switch
            checked={!disabled}
            onChange={(value) => setDisabled(!value)}
            disabled={account?.id === selfId}
            label="Hisob faol"
          />
        </div>
        <div className="editor-footer">
          <button type="button" className="secondary-button" disabled={busy} onClick={onClose}>
            Bekor qilish
          </button>
          <button className="primary-button" type="submit" disabled={busy}>
            {busy ? 'Saqlanmoqda...' : 'Saqlash'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
