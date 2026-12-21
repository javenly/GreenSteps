import { FormEvent, useState } from 'react';
import { Building2, User } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { errMsg, supabase } from '../lib/supabase';

export function OnboardingPage() {
  const { profile, refresh, signOut } = useAuth();
  const [username, setUsername] = useState(profile?.username ?? '');
  const [displayName, setDisplayName] = useState(profile?.display_name ?? '');
  const [accountType, setAccountType] = useState<'personal' | 'business'>('personal');
  const [businessName, setBusinessName] = useState('');
  const [industry, setIndustry] = useState('Technology & Software');
  const [employees, setEmployees] = useState(10);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const { error: err } = await supabase.rpc('complete_onboarding', {
        p_username: username.trim().toLowerCase(),
        p_display_name: displayName.trim() || null,
        p_account_type: accountType,
        p_business_name: accountType === 'business' ? businessName.trim() : null,
        p_industry: accountType === 'business' ? industry : null,
        p_employees: accountType === 'business' ? employees : 1,
      });
      if (err) throw err;
      await refresh();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="app-shell">
      <div className="page-content">
        <div className="row">
          <h1 style={{ fontSize: 24 }}>Set up your profile</h1>
          <button type="button" className="btn btn-ghost btn-sm" onClick={signOut}>
            Sign out
          </button>
        </div>
        <p className="muted">
          Choose how you want to use Javenly Green Steps. Personal accounts can still join a business later using an invite code.
        </p>

        {error && <div className="error-banner">{error}</div>}

        <form onSubmit={submit} className="card stack" style={{ gap: 14 }}>
          <div className="field">
            <label htmlFor="ob-username">Username (3–20 lowercase letters, numbers, underscores)</label>
            <input
              id="ob-username"
              className="input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              pattern="[a-zA-Z0-9_]{3,20}"
              required
            />
          </div>

          <div className="field">
            <label htmlFor="ob-display">Display name</label>
            <input
              id="ob-display"
              className="input"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={40}
              placeholder="How others see you"
            />
          </div>

          <div className="field">
            <label>Account type</label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <button
                type="button"
                className={`card ${accountType === 'personal' ? 'pill-green' : ''}`}
                style={{ textAlign: 'left', padding: 12, borderColor: accountType === 'personal' ? 'var(--green-700)' : 'var(--border)' }}
                onClick={() => setAccountType('personal')}
              >
                <div className="row" style={{ justifyContent: 'flex-start', gap: 6, marginBottom: 4 }}>
                  <User size={16} />
                  <strong>Personal</strong>
                </div>
                <div className="muted" style={{ fontSize: 12 }}>Household &amp; daily habits</div>
              </button>

              <button
                type="button"
                className={`card ${accountType === 'business' ? 'pill-green' : ''}`}
                style={{ textAlign: 'left', padding: 12, borderColor: accountType === 'business' ? 'var(--green-700)' : 'var(--border)' }}
                onClick={() => setAccountType('business')}
              >
                <div className="row" style={{ justifyContent: 'flex-start', gap: 6, marginBottom: 4 }}>
                  <Building2 size={16} />
                  <strong>Business</strong>
                </div>
                <div className="muted" style={{ fontSize: 12 }}>Company &amp; team footprint</div>
              </button>
            </div>
          </div>

          {accountType === 'business' && (
            <div className="card-muted stack">
              <div className="field">
                <label htmlFor="ob-biz">Business name</label>
                <input
                  id="ob-biz"
                  className="input"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  required
                  maxLength={60}
                />
              </div>
              <div className="field">
                <label htmlFor="ob-ind">Industry</label>
                <select id="ob-ind" className="select" value={industry} onChange={(e) => setIndustry(e.target.value)}>
                  <option>Technology &amp; Software</option>
                  <option>Retail &amp; Consumer Goods</option>
                  <option>Food &amp; Hospitality</option>
                  <option>Professional Services</option>
                  <option>Manufacturing &amp; Logistics</option>
                  <option>Education &amp; Nonprofit</option>
                  <option>Other</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="ob-emp">Number of employees</label>
                <input
                  id="ob-emp"
                  type="number"
                  min={1}
                  max={1000000}
                  className="input"
                  value={employees}
                  onChange={(e) => setEmployees(Math.max(1, Number(e.target.value) || 1))}
                  required
                />
              </div>
            </div>
          )}

          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
            {busy ? 'Saving...' : 'Continue to quick survey'}
          </button>
        </form>
      </div>
    </div>
  );
}
