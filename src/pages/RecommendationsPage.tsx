import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ChevronDown, ChevronUp, Circle, SlidersHorizontal } from 'lucide-react';
import { useAuth } from '../lib/auth';
import {
  BUSINESS_DEFAULTS,
  BusinessAnswers,
  Footprint,
  PERSONAL_DEFAULTS,
  PersonalAnswers,
} from '../lib/emissions';
import { businessRecommendations, personalRecommendations } from '../lib/recommendations';

const VISIBLE_COUNT = 6;

export function RecommendationsPage() {
  const { profile, footprint } = useAuth();
  const storageKey = `jgs_checked_recs_${profile?.id ?? 'default'}`;

  const [checkedIds, setCheckedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [showCompleted, setShowCompleted] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      setCheckedIds(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
      setCheckedIds([]);
    }
  }, [storageKey]);

  const toggleChecked = (id: string) => {
    setCheckedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch { /* ignore storage quota errors */ }
      return next;
    });
  };

  const recs = useMemo(() => {
    if (!footprint) return [];
    const fp: Footprint = {
      subject: footprint.subject,
      totalKg: footprint.total_kg,
      headlineKg: footprint.headline_kg,
      breakdown: footprint.breakdown ?? {},
    };
    if (footprint.subject === 'business') {
      const a: BusinessAnswers = {
        ...BUSINESS_DEFAULTS,
        ...(footprint.answers as Partial<BusinessAnswers>),
        spend: {
          ...BUSINESS_DEFAULTS.spend,
          ...((footprint.answers as Partial<BusinessAnswers>)?.spend ?? {}),
        },
      };
      return businessRecommendations(a, fp);
    }
    const a: PersonalAnswers = {
      ...PERSONAL_DEFAULTS,
      ...(footprint.answers as Partial<PersonalAnswers>),
    };
    return personalRecommendations(a, fp);
  }, [footprint]);

  const checkedSet = useMemo(() => new Set(checkedIds), [checkedIds]);
  const activeRecs = useMemo(
    () => recs.filter((r) => !checkedSet.has(r.id)).slice(0, VISIBLE_COUNT),
    [recs, checkedSet],
  );
  const completedRecs = useMemo(
    () => recs.filter((r) => checkedSet.has(r.id)),
    [recs, checkedSet],
  );
  const totalSavedKg = useMemo(
    () => completedRecs.reduce((sum, r) => sum + r.savingKg, 0),
    [completedRecs],
  );

  if (!footprint) {
    return (
      <div className="card stack">
        <h1 style={{ fontSize: 22 }}>Recommendations</h1>
        <p className="muted">Complete the quick survey first to get tailored ways to lower your footprint.</p>
        <Link to="/survey" className="btn btn-primary">Take survey</Link>
      </div>
    );
  }

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="row">
        <div className="stack" style={{ gap: 3 }}>
          <h1 style={{ fontSize: 22 }}>
            {footprint.subject === 'business' ? 'Business Action Plan' : 'Personal Recommendations'}
          </h1>
          <p className="muted">Check off actions as you do them—new ones will fill in automatically.</p>
        </div>
        <Link to="/survey" className="btn btn-secondary btn-sm">
          <SlidersHorizontal size={14} /> Edit
        </Link>
      </div>

      {completedRecs.length > 0 && (
        <div className="card-muted row" style={{ borderColor: '#c3e0ce', background: 'var(--green-50)' }}>
          <span style={{ fontSize: 13, color: 'var(--green-900)', fontWeight: 600 }}>
            {completedRecs.length} {completedRecs.length === 1 ? 'action' : 'actions'} checked off
          </span>
          <span className="pill pill-green tabular">~{totalSavedKg.toLocaleString()} kg CO₂e / yr</span>
        </div>
      )}

      {activeRecs.length === 0 ? (
        <div className="card stack" style={{ gap: 8 }}>
          <strong>You&apos;ve checked off every recommendation!</strong>
          <p className="muted">
            Great work. You can uncheck completed items below or update your survey to recalculate.
          </p>
        </div>
      ) : (
        <div className="stack" style={{ gap: 10 }}>
          {activeRecs.map((r) => (
            <div key={r.id} className="card stack" style={{ gap: 8 }}>
              <div className="row">
                <span className="pill">{r.topic}</span>
                <span className={`pill ${r.effort === 'Easy' ? 'pill-green' : r.effort === 'Moderate' ? 'pill-amber' : ''}`}>
                  {r.effort}
                </span>
              </div>
              <strong style={{ fontSize: 16 }}>{r.title}</strong>
              <p className="muted">{r.body}</p>
              <div className="row" style={{ paddingTop: 2 }}>
                <span className="tabular" style={{ fontSize: 13, fontWeight: 600, color: 'var(--green-800)' }}>
                  Est. savings: ~{r.savingKg.toLocaleString()} kg CO₂e / yr
                </span>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => toggleChecked(r.id)}
                >
                  <Circle size={15} /> Check off
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {completedRecs.length > 0 && (
        <div className="stack" style={{ gap: 8 }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ justifyContent: 'space-between', width: '100%' }}
            onClick={() => setShowCompleted((s) => !s)}
          >
            <span>Completed ({completedRecs.length})</span>
            {showCompleted ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>

          {showCompleted && (
            <div className="stack" style={{ gap: 8 }}>
              {completedRecs.map((r) => (
                <div key={r.id} className="card-muted stack" style={{ gap: 6, opacity: 0.85 }}>
                  <div className="row">
                    <strong style={{ fontSize: 14, textDecoration: 'line-through' }}>{r.title}</strong>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => toggleChecked(r.id)}
                    >
                      <CheckCircle2 size={14} /> Undo
                    </button>
                  </div>
                  <span className="muted tabular" style={{ fontSize: 12 }}>
                    {r.topic} · ~{r.savingKg.toLocaleString()} kg CO₂e / yr
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
