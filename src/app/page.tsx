'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  Eye,
  EyeOff,
  GraduationCap,
  LoaderCircle,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import Dashboard from './dashboard';
import AdminPanel from './admin';
import type { SiteSettings } from './data';
import { api, type User } from './api';

export default function Home() {
  const [status, setStatus] = useState<'checking' | 'signed-out' | 'signed-in'>('checking');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [user, setUser] = useState<User | null>(null);
  const [register, setRegister] = useState(false);
  const [name, setName] = useState('');
  const [registrationOpen, setRegistrationOpen] = useState(false);
  const [site, setSite] = useState<SiteSettings | null>(null);

  const checkSession = useCallback(async () => {
    try {
      const data = await api<{
        authenticated: boolean;
        user: User | null;
        registrationOpen: boolean;
        site: SiteSettings;
      }>('/api/session');
      setUser(data.user);
      setSite(data.site);
      document.title = data.site.name;
      setRegistrationOpen(data.registrationOpen);
      setStatus(data.authenticated ? 'signed-in' : 'signed-out');
    } catch {
      setStatus((current) => (current === 'checking' ? 'signed-out' : current));
      setError('Ulanishni tekshiring va qayta urinib ko‘ring.');
    }
  }, []);

  useEffect(() => {
    checkSession();
  }, [checkSession]);
  useEffect(() => {
    if (status !== 'signed-in') {
      return;
    }
    const onFocus = () => {
      if (document.visibilityState === 'visible') {
        checkSession();
      }
    };
    const timer = setInterval(checkSession, 60_000);
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [status, checkSession]);

  async function login(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const data = await api<{ authenticated: boolean; user: User }>(
        register ? '/api/register' : '/api/session',
        'POST',
        { email, password, ...(register ? { name } : {}) },
      );
      setUser(data.user);
      setPassword('');
      setShowPassword(false);
      setStatus('signed-in');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Serverga ulanish amalga oshmadi.');
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    try {
      await api('/api/session', 'DELETE');
      setUser(null);
      setStatus('signed-out');
      setPassword('');
      setShowPassword(false);
      setError('');
      setMessage('Hisobdan chiqdingiz. Yana kirishingiz mumkin.');
    } catch {
      throw new Error('Chiqish amalga oshmadi. Internet aloqasini tekshiring.');
    }
  }

  if (status === 'signed-in' && user && site) {
    return user.role === 'admin' ? (
      <AdminPanel key={user.id} user={user} site={site} onLogout={logout} />
    ) : (
      <Dashboard key={user.id} user={user} onLogout={logout} />
    );
  }
  return (
    <div className="login-shell">
      <section className="login-story">
        <div className="brand login-brand">
          <span className="brand-mark">
            <BookOpen size={24} />
            <span />
          </span>
          <span>
            {site?.name}
            <span className="brand-dot">.</span>
          </span>
        </div>
        <div className="login-story-body">
          <span className="login-eyebrow">
            <Sparkles size={15} /> SIZGA MOSLASHADIGAN TA’LIM
          </span>
          <h1>{site?.heroTitle}</h1>
          <p>{site?.heroDescription}</p>
          <div className="login-illustration" aria-hidden="true">
            <div className="login-orbit" />
            <span className="floating-math one">x²</span>
            <span className="floating-math two">ƒ</span>
            <div className="learning-preview">
              <div className="preview-icon">
                <GraduationCap size={25} />
              </div>
              <span>Bugun yana bir qadam oldinga</span>
              <strong>Sizga mos o‘quv yo‘li</strong>
              <div className="preview-line">
                <i />
                <i />
                <i />
                <i />
              </div>
              <div className="preview-bottom">
                <span>
                  <Check size={13} /> Bilimingizga mos
                </span>
                <span>01 / 04</span>
              </div>
            </div>
            <span className="floating-check">
              <Check size={17} /> Ajoyib natija!
            </span>
          </div>
        </div>
        <p className="login-story-footer">{site?.tagline}</p>
      </section>
      <section className="login-form-side">
        <div className="login-topline">
          <span className="platform-badge">
            <span /> Adaptiv ta’lim
          </span>
          <span>O‘zbekcha · UZ</span>
        </div>
        <div className="login-card">
          <span className="login-welcome-icon">
            <LockKeyhole size={25} />
          </span>
          <span className="eyebrow">SHAXSIY O‘QUV MAKONINGIZ</span>
          <h2>{register ? 'Hisob yarating' : 'Xush kelibsiz!'}</h2>
          <p className="login-subtitle">
            {register
              ? 'O‘quv yo‘lingizni shaxsiy hisob bilan boshlang.'
              : 'Hisobingizga kiring va o‘rganishni davom ettiring.'}
          </p>
          {status === 'checking' ? (
            <div className="login-loading" role="status">
              <LoaderCircle className="spin" size={23} /> Hisobingiz tekshirilmoqda...
            </div>
          ) : (
            <form onSubmit={login}>
              {register && (
                <>
                  <label className="login-label" htmlFor="account-name">
                    Ismingiz
                  </label>
                  <div className="login-input">
                    <GraduationCap size={18} />
                    <input
                      id="account-name"
                      name="name"
                      autoComplete="given-name"
                      required
                      maxLength={28}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      disabled={busy}
                    />
                  </div>
                </>
              )}
              <label className="login-label" htmlFor="account-email">
                Login — elektron pochta
              </label>
              <div className="login-input">
                <Mail size={18} />
                <input
                  id="account-email"
                  type="email"
                  name="email"
                  autoComplete="username"
                  placeholder="Login manzilingizni kiriting"
                  required
                  maxLength={254}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={busy}
                />
              </div>
              <label className="login-label" htmlFor="account-password">
                Parol{register ? ' (kamida 12 belgi)' : ''}
              </label>
              <div className="login-input">
                <LockKeyhole size={18} />
                <input
                  id="account-password"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  autoComplete={register ? 'new-password' : 'current-password'}
                  placeholder="Parolingizni kiriting"
                  required
                  minLength={register ? 12 : 1}
                  maxLength={128}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={busy}
                />
                <button
                  className="password-toggle"
                  type="button"
                  aria-label={showPassword ? 'Parolni yashirish' : 'Parolni ko‘rsatish'}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              <p className="login-session-note">
                <ShieldCheck size={14} /> Ushbu qurilmada 8 soatlik kirish
              </p>
              {error && (
                <div className="login-error" role="alert">
                  {error}
                </div>
              )}
              {message && (
                <div className="login-message" role="status">
                  <Check size={16} />
                  {message}
                </div>
              )}
              <button className="primary-button login-submit" disabled={busy} type="submit">
                {busy ? (
                  <>
                    <LoaderCircle size={17} className="spin" /> Tekshirilmoqda...
                  </>
                ) : (
                  <>
                    {register ? 'Ro‘yxatdan o‘tish' : 'Hisobga kirish'} <ArrowRight size={17} />
                  </>
                )}
              </button>
              {registrationOpen && (
                <button
                  className="text-button account-switch"
                  disabled={busy}
                  type="button"
                  onClick={() => {
                    setRegister(!register);
                    setError('');
                    setMessage('');
                    setPassword('');
                  }}
                >
                  {register ? 'Hisobingiz bormi? Kirish' : 'Yangi hisob yaratish'}
                </button>
              )}
            </form>
          )}
        </div>
        <p className="login-bottom">
          {site?.name}. <span>{site?.tagline}</span>
        </p>
      </section>
    </div>
  );
}
