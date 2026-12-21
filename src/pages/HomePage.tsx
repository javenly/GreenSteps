import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Building2, Flame, Leaf, SlidersHorizontal, Sparkles } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { BREAKDOWN_LABELS, PARIS_TARGET_KG, fmtTonnes } from '../lib/emissions';
import { supabase } from '../lib/supabase';
import type { BusinessOverview } from '../lib/types';

export function HomePage() {
  const { profile, footprint } = useAuth();
  const [biz, setBiz] = useState<BusinessOverview | null>(null);

  useEffect(() => {
    if (!profile?.business_id) {
      setBiz(null);
      return;
    }
    supabase
      .rpc('business_overview', { p_business: profile.business_id })
      .then(({ data }) => {
        if (data) setBiz(data as BusinessOverview);
      });
  }, [profile?.business_id]);

  if (!footprint) {
    return (
      <div className="card stack">
        <h1 style={{ fontSize: 22 }}>Take your quick survey</h1>
        <p className="muted">
          Calculate your annual carbon footprint to unlock personalized recommendations and track your progress.
        </p>
        <Link to="/survey" className="btn btn-primary">
          Start survey
        </Link>
      </div>
    );
  }

  const isUnder = footprint.headline_kg < PARIS_TARGET_KG;
  const isOverOrEqual = !isUnder;
  const entries = Object.entries(footprint.breakdown ?? {}).sort((a, b) => b[1] - a[1]);
  const maxVal = Math.max(1, ...entries.map(([, v]) => v));

  return (
    <div className="stack" style={{ gap: 16 }}>
      {/* Emissions Card: green if under 1.5 t CO2e/year (met Paris Agreement), white if over (did not meet) */}
      <div className={isUnder ? 'card-green stack' : 'card-white-emissions stack'} style={{ gap: 12 }}>
        <div className="row">
          <span style={{ fontSize: 13, opacity: isUnder ? 0.88 : 0.72, fontWeight: 500 }}>
            {footprint.subject === 'business' ? 'Per-employee annual footprint' : 'Your annual footprint'}
          </span>
          <span
            className="pill"
            style={
              isUnder
                ? { background: 'rgba(255,255,255,0.16)', color: '#fff', borderColor: 'rgba(255,255,255,0.28)' }
                : { background: 'var(--green-50)', color: 'var(--green-900)', borderColor: '#c3e0ce' }
            }
          >
            {isUnder ? 'Under 1.5 t goal' : 'Above 1.5 t goal'}
          </span>
        </div>

        <div className="row" style={{ alignItems: 'baseline' }}>
          <div>
            <span className="serif tabular" style={{ fontSize: 38, lineHeight: 1 }}>
              {fmtTonnes(footprint.headline_kg, 2)}
            </span>
            <span style={{ fontSize: 15, marginLeft: 6, opacity: 0.85 }}>t CO₂e / year</span>
          </div>
          {footprint.subject === 'business' && (
            <span className="tabular" style={{ fontSize: 13, opacity: 0.8 }}>
              {fmtTonnes(footprint.total_kg, 1)} t total
            </span>
          )}
        </div>

        {isUnder ? (
          <div
            style={{
              padding: '8px 12px',
              borderRadius: 8,
              background: 'rgba(255, 255, 255, 0.16)',
              border: '1px solid rgba(255, 255, 255, 0.28)',
              color: '#ffffff',
              fontSize: 13,
              lineHeight: 1.4,
            }}
          >
            <strong>On track for the 1.5°C goal.</strong> Your footprint is under 1.5 t CO₂e/year, aligning with Paris Agreement 1.5°C lifestyle targets.
          </div>
        ) : (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 8,
              background: 'var(--surface-muted)',
              border: '1px solid var(--border)',
              color: 'var(--ink)',
              fontSize: 13,
              lineHeight: 1.4,
            }}
          >
            <strong>Room to grow toward 1.5°C.</strong> The Paris Agreement aims to limit warming to 1.5°C, which works out to roughly 1.5–2.3 t CO₂e per person each year. Explore your recommendations for easy ways to lower yours.
          </div>
        )}

        <div className="row" style={{ paddingTop: 4 }}>
          <Link
            to="/survey"
            className="btn btn-sm"
            style={
              isUnder
                ? { background: '#ffffff', color: 'var(--green-900)' }
                : { background: 'var(--green-800)', color: '#ffffff' }
            }
          >
            <SlidersHorizontal size={14} />
            Update survey
          </Link>
          <Link
            to="/recommendations"
            className="btn btn-sm"
            style={
              isUnder
                ? { background: 'rgba(255,255,255,0.16)', color: '#ffffff' }
                : { background: 'var(--surface-muted)', color: 'var(--ink)' }
            }
          >
            <Sparkles size={14} />
            Recommendations
          </Link>
        </div>
      </div>

      {/* Rewards & Eco-Points Summary */}
      <div className="card stack" style={{ gap: 12 }}>
        <div className="row">
          <h2 style={{ fontSize: 18 }}>Rewards &amp; Progress</h2>
          <Link to="/profile" className="muted" style={{ textDecoration: 'none', fontWeight: 500 }}>
            Title Shop →
          </Link>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
          <div className="card-muted" style={{ padding: 10 }}>
            <div className="muted" style={{ fontSize: 11 }}>Eco-points</div>
            <div className="serif tabular" style={{ fontSize: 20 }}>{profile?.points_balance ?? 0}</div>
          </div>
          <div className="card-muted" style={{ padding: 10 }}>
            <div className="muted" style={{ fontSize: 11 }}>Streak</div>
            <div className="serif tabular" style={{ fontSize: 20, display: 'flex', alignItems: 'center', gap: 4 }}>
              <Flame size={16} color="#b45309" />
              {profile?.current_streak ?? 0}d
            </div>
          </div>
          <div className="card-muted" style={{ padding: 10 }}>
            <div className="muted" style={{ fontSize: 11 }}>CO₂e saved</div>
            <div className="serif tabular" style={{ fontSize: 20 }}>{Math.round(profile?.kg_saved ?? 0)} kg</div>
          </div>
        </div>
        <div className="row" style={{ fontSize: 13 }}>
          <span className="muted" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <Award size={15} /> {profile?.challenges_completed ?? 0} daily challenges completed
          </span>
          <Link to="/challenges" className="btn btn-secondary btn-sm">
            Today&apos;s challenges
          </Link>
        </div>
      </div>

      {/* Emissions Breakdown */}
      <div className="card stack" style={{ gap: 12 }}>
        <div className="row">
          <h2 style={{ fontSize: 18 }}>Where it comes from</h2>
          <span className="muted tabular">{fmtTonnes(footprint.total_kg, 2)} t total</span>
        </div>
        <div className="stack" style={{ gap: 10 }}>
          {entries.map(([key, val]) => (
            <div key={key} className="stack" style={{ gap: 4 }}>
              <div className="row" style={{ fontSize: 13 }}>
                <span>{BREAKDOWN_LABELS[key] ?? key}</span>
                <span className="tabular muted">{Math.round(val).toLocaleString()} kg</span>
              </div>
              <div style={{ height: 7, borderRadius: 999, background: 'var(--surface-muted)', overflow: 'hidden' }}>
                <div
                  style={{
                    height: '100%',
                    width: `${Math.max(3, Math.round((val / maxVal) * 100))}%`,
                    background: 'var(--green-700)',
                    borderRadius: 999,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Connected Business Overview */}
      {biz && (
        <div className="card stack" style={{ gap: 10 }}>
          <div className="row">
            <div className="row" style={{ justifyContent: 'flex-start', gap: 8 }}>
              <Building2 size={17} color="var(--green-800)" />
              <h2 style={{ fontSize: 17 }}>{biz.name}</h2>
            </div>
            <span className="pill">{biz.employee_count} staff</span>
          </div>
          {biz.footprint ? (
            <p className="muted">
              Company footprint: <strong className="tabular">{fmtTonnes(biz.footprint.total_kg, 1)} t</strong> total (
              <span className="tabular">{fmtTonnes(biz.footprint.headline_kg, 2)} t</span> per employee).
            </p>
          ) : (
            <p className="muted">Business footprint survey not yet completed.</p>
          )}
          {biz.is_owner && biz.invite_code && (
            <div className="card-muted row" style={{ padding: '8px 12px', fontSize: 13 }}>
              <span>Team invite code</span>
              <code style={{ fontWeight: 600, letterSpacing: '0.06em' }}>{biz.invite_code}</code>
            </div>
          )}
        </div>
      )}

      {!profile?.club_id && (
        <div className="card-muted row">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Leaf size={16} color="var(--green-800)" />
            <span style={{ fontSize: 13 }}>Join a club to compete in the weekly prize pool.</span>
          </div>
          <Link to="/social" className="btn btn-secondary btn-sm">Clubs</Link>
        </div>
      )}
    </div>
  );
}
