'use client';

import { useEffect, useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import './login.css';

const SAVED_EMAIL_KEY = 'cc_saved_admin_email';

function formatCountdown(totalSec: number): string {
  const clamped = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function parseLockoutSeconds(message: string | undefined): number {
  const text = String(message || '');
  const secMatch = text.match(/try again in\s+(\d+)\s*seconds?/i);
  if (secMatch) return Number(secMatch[1]);
  if (/temporarily locked|too many failed login attempts/i.test(text)) {
    return 15 * 60;
  }
  return 0;
}

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [lockSecondsLeft, setLockSecondsLeft] = useState(0);
  const [alert, setAlert] = useState<{ type: 'error' | 'info'; message: string } | null>(null);
  const isLocked = lockSecondsLeft > 0;

  useEffect(() => {
    if (!isLocked) return;
    const timer = window.setInterval(() => {
      setLockSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          setAlert({ type: 'info', message: 'Lockout period ended. You can try signing in again.' });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isLocked]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(SAVED_EMAIL_KEY);
      if (saved) setEmail(saved);
    } catch {
      // ignore storage errors
    }

    const params = new URLSearchParams(window.location.search);
    const reason = params.get('reason');
    if (reason) {
      setAlert({ type: 'error', message: reason });
    }
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setAlert(null);

    if (!email.trim() || !password) {
      setAlert({ type: 'error', message: 'Please enter your Admin email and password.' });
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });

      const payload = (await res.json()) as {
        ok?: boolean;
        error?: string;
        locked?: boolean;
        remainingSeconds?: number;
        user?: { email: string };
      };

      if (!res.ok || !payload.ok) {
        const lockSec =
          payload.locked && payload.remainingSeconds
            ? payload.remainingSeconds
            : parseLockoutSeconds(payload.error);
        if (lockSec > 0) {
          setLockSecondsLeft(lockSec);
          setAlert({
            type: 'error',
            message: `Account temporarily locked due to too many failed login attempts. Try again in ${formatCountdown(lockSec)}.`,
          });
        } else {
          setAlert({ type: 'error', message: payload.error || 'Invalid email or password.' });
        }
        setLoading(false);
        return;
      }

      setLockSecondsLeft(0);

      try {
        if (remember) localStorage.setItem(SAVED_EMAIL_KEY, payload.user?.email || email.trim());
        else localStorage.removeItem(SAVED_EMAIL_KEY);
      } catch {
        // ignore
      }

      router.replace('/dashboard');
      router.refresh();
    } catch (err) {
      setAlert({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to sign in right now.',
      });
      setLoading(false);
    }
  }

  return (
    <main className="login-shell">
      {/* Left Brand Hero */}
      <section className="login-hero">
        <img
          src="/assets/images/denim-promo.png"
          alt="Denim Store Kochi"
          className="hero-bg-img"
        />
        <div className="hero-overlay" />

        <div className="hero-content">
          <div className="brand-lockup">
            <img
              src="/assets/images/logo-denim-store-white.png"
              alt="Denim Store Kochi — Wholesale Division"
              className="hero-logo-img"
            />
          </div>

          <div className="hero-copy">
            <span className="hero-pill">Wholesale Admin Portal</span>
            <h1 className="hero-heading">
              Premium Denim
              <br />
              Store Management
            </h1>
            <p className="hero-desc">
              Track real-time inventory, color-wise stock distribution, wholesale orders, and
              top-selling denim fits from one clean dashboard.
            </p>
          </div>

          <div className="hero-stats">
            <div className="hero-stat-card">
              <div className="hero-stat-val">Next.js</div>
              <div className="hero-stat-lbl">App Router</div>
            </div>
            <div className="hero-stat-card">
              <div className="hero-stat-val">RLS</div>
              <div className="hero-stat-lbl">Protected DB</div>
            </div>
            <div className="hero-stat-card">
              <div className="hero-stat-val">Live</div>
              <div className="hero-stat-lbl">Supabase Sync</div>
            </div>
          </div>
        </div>
      </section>

      {/* Right Login Card */}
      <section className="login-panel">
        <div className="login-card">
          <div className="mobile-brand">
            <img
              src="/assets/images/logo-denim-store-dark.png"
              alt="Denim Store Kochi — Wholesale Division"
              className="mobile-logo-img"
            />
          </div>

          <div className="card-header">
            <div className="admin-avatar-badge">MR</div>
            <h2 className="login-title">Welcome Back</h2>
            <p className="login-subtitle">Sign in to access your admin dashboard</p>
          </div>

          {alert && (
            <div className={`login-alert ${alert.type}`} role="alert">
              {lockSecondsLeft > 0
                ? `Account temporarily locked due to too many failed login attempts. Try again in ${formatCountdown(lockSecondsLeft)}.`
                : alert.message}
            </div>
          )}

          <form className="login-form" autoComplete="on" onSubmit={handleSubmit} noValidate>
            <div className="field-group">
              <label htmlFor="loginEmail" className="field-label">
                Admin Email
              </label>
              <div className="input-wrap">
                <svg
                  className="input-icon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect width="20" height="16" x="2" y="4" rx="2" />
                  <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                </svg>
                <input
                  id="loginEmail"
                  name="email"
                  type="email"
                  autoComplete="username"
                  placeholder="rc1rafi@gmail.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="login-input"
                />
              </div>
            </div>

            <div className="field-group">
              <label htmlFor="loginPassword" className="field-label">
                Password
              </label>
              <div className="input-wrap">
                <svg
                  className="input-icon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
                <input
                  id="loginPassword"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="login-input has-toggle"
                />
                <button
                  type="button"
                  className="eye-btn"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                      <path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
                      <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
                      <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
                      <path d="m2 2 20 20" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                      <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            <div className="options-row">
              <label className="remember-label">
                <input
                  type="checkbox"
                  className="login-checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                />
                <span>Remember me</span>
              </label>
              <button
                type="button"
                className="forgot-btn"
                onClick={() =>
                  setAlert({
                    type: 'info',
                    message: 'Reset your Admin password inside Supabase Dashboard → Authentication → Users.',
                  })
                }
              >
                Forgot password?
              </button>
            </div>

            <button type="submit" disabled={loading || lockSecondsLeft > 0} className="submit-btn">
              <span>
                {loading
                  ? 'Verifying...'
                  : lockSecondsLeft > 0
                    ? `Locked (${formatCountdown(lockSecondsLeft)})`
                    : 'Sign In'}
              </span>
              {loading ? (
                <span className="spinner" aria-hidden="true" />
              ) : lockSecondsLeft > 0 ? null : (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M5 12h14" />
                  <path d="m12 5 7 7-7 7" />
                </svg>
              )}
            </button>
          </form>

          <div className="demo-box">
            <div className="demo-info">
              <span className="demo-tag">Protected Access</span>
              <span className="demo-creds">Sign in with your verified Supabase Admin account.</span>
            </div>
          </div>

          <p className="card-footer">&copy; 2026 Denim Store Kochi &middot; Wholesale Division</p>
        </div>
      </section>
    </main>
  );
}
