import { FormEvent, useState } from 'react';
import { Leaf } from 'lucide-react';
import { Browser } from '@capacitor/browser';
import { isConfigured, errMsg, supabase } from '../lib/supabase';
import { isNative, NATIVE_REDIRECT } from '../lib/native';
import githubIcon from '../../GitHub_Invertocat_Black.png';

export function AuthPage() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function handleOAuth(provider: 'github') {
    setError('');
    setBusy(true);
    try {
      const redirectTo = isNative ? NATIVE_REDIRECT : window.location.origin;
      const { data, error: err } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo, skipBrowserRedirect: isNative },
      });
      if (err) throw err;
      if (isNative && data?.url) {
        await Browser.open({ url: data.url });
      }
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleEmailAuth(e: FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      if (mode === 'signin') {
        const { error: err } = await supabase.auth.signInWithPassword({ email, password });
        if (err) throw err;
      } else {
        const { data, error: err } = await supabase.auth.signUp({ email, password });
        if (err) throw err;
        if (!data.session) {
          setNotice('Check your email for a confirmation link to finish signing up.');
        }
      }
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="app-shell">
      <div className="page-content" style={{ justifyContent: 'center', minHeight: '100dvh' }}>
        <div className="stack" style={{ gap: 18 }}>
          <div className="brand-mark">
            <div className="brand-dot"><Leaf size={16} /></div>
            <span className="brand-name" style={{ fontSize: 20 }}>Javenly Green Steps</span>
          </div>

          <div className="stack" style={{ gap: 6 }}>
            <h1 style={{ fontSize: 28, lineHeight: 1.15 }}>
              Measure your footprint. Take daily steps that add up.
            </h1>
            <p className="muted">
              Track household or business emissions against real-world data, complete daily challenges, and compete weekly with clubs.
            </p>
          </div>

          {!isConfigured && (
            <div className="error-banner">
              Supabase is not configured yet. Copy <code>.env.example</code> to <code>.env</code> and add your <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_PUBLISHABLE_KEY</code>.
            </div>
          )}

          {error && <div className="error-banner">{error}</div>}
          {notice && <div className="success-banner">{notice}</div>}

          <div className="card stack" style={{ gap: 12 }}>
            <p className="muted" style={{ fontSize: 13, margin: 0 }}>
              This app is part of the Javenly Account System. You can use your existing Javenly Account to sign in.
            </p>

            <button
              type="button"
              className="btn btn-secondary btn-block"
              disabled={busy || !isConfigured}
              onClick={() => handleOAuth('github')}
            >
              <img
                src={githubIcon}
                alt=""
                aria-hidden="true"
                style={{ width: 18, height: 18, objectFit: 'contain' }}
              />
              <span>Continue with GitHub</span>
            </button>

            <div className="divider" />

            <div className="segmented">
              <button type="button" className={mode === 'signin' ? 'active' : ''} onClick={() => setMode('signin')}>
                Sign in
              </button>
              <button type="button" className={mode === 'signup' ? 'active' : ''} onClick={() => setMode('signup')}>
                Create account
              </button>
            </div>

            <form onSubmit={handleEmailAuth} className="stack">
              <div className="field">
                <label htmlFor="auth-email">Email</label>
                <input
                  id="auth-email"
                  type="email"
                  className="input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="auth-pass">Password</label>
                <input
                  id="auth-pass"
                  type="password"
                  className="input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  minLength={6}
                  required
                />
              </div>
              <button type="submit" className="btn btn-primary btn-block" disabled={busy || !isConfigured}>
                {busy ? 'Please wait...' : mode === 'signin' ? 'Sign in with email' : 'Create account'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
