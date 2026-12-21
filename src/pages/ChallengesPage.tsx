import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Circle, Clock, Sparkles } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { errMsg, supabase } from '../lib/supabase';
import { nextUtcMidnightMs, useCountdown } from '../lib/timers';
import type { Challenge, WeeklyEvent } from '../lib/types';

export function ChallengesPage() {
  const { refresh } = useAuth();
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [doneIds, setDoneIds] = useState<Set<string>>(new Set());
  const [event, setEvent] = useState<WeeklyEvent | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');
  const dailyResetIn = useCountdown(nextUtcMidnightMs);

  const load = useCallback(async () => {
    const [cRes, dRes, eRes] = await Promise.all([
      supabase.rpc('daily_challenges'),
      supabase.rpc('my_completions_today'),
      supabase.rpc('current_event'),
    ]);
    if (cRes.data) setChallenges(cRes.data as Challenge[]);
    if (dRes.data) setDoneIds(new Set(dRes.data as string[]));
    if (eRes.data) setEvent(eRes.data as WeeklyEvent);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function complete(ch: Challenge) {
    setError('');
    setToast('');
    setBusyId(ch.id);
    try {
      const { data, error: err } = await supabase.rpc('complete_challenge', { p_challenge: ch.id });
      if (err) throw err;
      const res = data as { points: number; event_bonus: boolean; streak: number; new_badges: string[] };
      const badgeNote = res.new_badges?.length ? ` Unlocked badge: ${res.new_badges.join(', ')}!` : '';
      setToast(`+${res.points} eco-points${res.event_bonus ? ' (weekly event bonus!)' : ''}. Streak: ${res.streak}d.${badgeNote}`);
      await Promise.all([load(), refresh()]);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="stack" style={{ gap: 4 }}>
        <div className="row">
          <h1 style={{ fontSize: 22 }}>Daily Challenges</h1>
          <span className="pill tabular" style={{ fontSize: 12 }}>
            <Clock size={12} /> Resets in {dailyResetIn}
          </span>
        </div>
        <p className="muted">
          Complete today&apos;s actions to earn eco-points, grow your streak, and boost your club&apos;s weekly score.
        </p>
      </div>

      {event && (
        <div className="card-muted stack" style={{ gap: 4, borderColor: '#c3e0ce', background: 'var(--green-50)' }}>
          <div className="row">
            <strong style={{ color: 'var(--green-900)', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Sparkles size={15} /> {event.name}
            </strong>
            <span className="pill pill-green">{event.multiplier}x points</span>
          </div>
          <p className="muted" style={{ color: 'var(--green-900)' }}>{event.description}</p>
        </div>
      )}

      {toast && <div className="success-banner">{toast}</div>}
      {error && <div className="error-banner">{error}</div>}

      <div className="stack" style={{ gap: 10 }}>
        {challenges.map((ch) => {
          const done = doneIds.has(ch.id);
          const isBonus = event?.category === ch.category;
          const pts = isBonus && event ? Math.round(ch.points * event.multiplier) : ch.points;

          return (
            <div key={ch.id} className="card stack" style={{ gap: 10, opacity: done ? 0.78 : 1 }}>
              <div className="row" style={{ alignItems: 'flex-start' }}>
                <div className="stack" style={{ gap: 4, flex: 1 }}>
                  <div className="row" style={{ justifyContent: 'flex-start', gap: 6, flexWrap: 'wrap' }}>
                    <span className="pill">{ch.category}</span>
                    {isBonus && <span className="pill pill-green">Event {event?.multiplier}x</span>}
                    <span className="muted tabular" style={{ fontSize: 12 }}>~{ch.kg_saved} kg CO₂e saved</span>
                  </div>
                  <strong style={{ fontSize: 16 }}>{ch.title}</strong>
                  <p className="muted">{ch.description}</p>
                </div>
              </div>

              <div className="row">
                <span className="pill pill-green tabular">+{pts} pts</span>
                <button
                  type="button"
                  className={done ? 'btn btn-secondary btn-sm' : 'btn btn-primary btn-sm'}
                  disabled={done || busyId === ch.id}
                  onClick={() => complete(ch)}
                >
                  {done ? (
                    <>
                      <CheckCircle2 size={15} /> Completed
                    </>
                  ) : busyId === ch.id ? (
                    'Saving...'
                  ) : (
                    <>
                      <Circle size={15} /> Mark done
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
