import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Crown, Trophy, Users } from 'lucide-react';
import { Avatar } from '../components/Avatar';
import { useAuth } from '../lib/auth';
import { errMsg, supabase } from '../lib/supabase';
import { nextUtcMondayMs, useCountdown } from '../lib/timers';
import type { Club, ClubMember, ClubRank, UserRank, WeeklyEvent } from '../lib/types';

interface WeeklyWinner {
  week_start: string;
  club_name: string;
  score: number;
  prize_points: number;
}

export function SocialPage() {
  const { profile, refresh } = useAuth();
  const [tab, setTab] = useState<'leaderboard' | 'clubs'>('leaderboard');
  const [boardKind, setBoardKind] = useState<'users' | 'clubs'>('users');
  const [scope, setScope] = useState<'weekly' | 'all'>('weekly');

  const [userRanks, setUserRanks] = useState<UserRank[]>([]);
  const [clubRanks, setClubRanks] = useState<ClubRank[]>([]);
  const [lastWinner, setLastWinner] = useState<WeeklyWinner | null>(null);

  const [myClub, setMyClub] = useState<Club | null>(null);
  const [members, setMembers] = useState<ClubMember[]>([]);
  const [allClubs, setAllClubs] = useState<Club[]>([]);
  const [event, setEvent] = useState<WeeklyEvent | null>(null);

  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const weeklyResetIn = useCountdown(nextUtcMondayMs);

  const loadLeaderboard = useCallback(async () => {
    const [uRes, cRes, wRes] = await Promise.all([
      supabase.rpc('leaderboard_users', { p_scope: scope, p_limit: 50 }),
      supabase.rpc('leaderboard_clubs', { p_scope: scope, p_limit: 50 }),
      supabase.from('club_weekly_results').select('*').order('week_start', { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (uRes.data) setUserRanks(uRes.data as UserRank[]);
    if (cRes.data) setClubRanks(cRes.data as ClubRank[]);
    setLastWinner((wRes.data as WeeklyWinner) ?? null);
  }, [scope]);

  const loadClubs = useCallback(async () => {
    const eRes = await supabase.rpc('current_event');
    if (eRes.data) setEvent(eRes.data as WeeklyEvent);

    if (profile?.club_id) {
      const [cRes, mRes] = await Promise.all([
        supabase.from('clubs').select('*').eq('id', profile.club_id).maybeSingle(),
        supabase.rpc('club_members', { p_club: profile.club_id }),
      ]);
      setMyClub((cRes.data as Club) ?? null);
      setMembers((mRes.data as ClubMember[]) ?? []);
    } else {
      setMyClub(null);
      setMembers([]);
      const { data } = await supabase.from('clubs').select('*').order('created_at', { ascending: false }).limit(30);
      setAllClubs((data as Club[]) ?? []);
    }
  }, [profile?.club_id]);

  useEffect(() => {
    loadLeaderboard();
  }, [loadLeaderboard]);

  useEffect(() => {
    loadClubs();
  }, [loadClubs]);

  async function handleCreateClub(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const { error: err } = await supabase.rpc('create_club', {
        p_name: newName.trim(),
        p_description: newDesc.trim(),
      });
      if (err) throw err;
      setNewName('');
      setNewDesc('');
      await Promise.all([refresh(), loadLeaderboard()]);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleJoinClub(clubId: string) {
    setError('');
    setBusy(true);
    try {
      const { error: err } = await supabase.rpc('join_club', { p_club: clubId });
      if (err) throw err;
      await Promise.all([refresh(), loadLeaderboard()]);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleLeaveClub() {
    setError('');
    setBusy(true);
    try {
      const { error: err } = await supabase.rpc('leave_club');
      if (err) throw err;
      await Promise.all([refresh(), loadLeaderboard()]);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="segmented">
        <button type="button" className={tab === 'leaderboard' ? 'active' : ''} onClick={() => setTab('leaderboard')}>
          Leaderboard
        </button>
        <button type="button" className={tab === 'clubs' ? 'active' : ''} onClick={() => setTab('clubs')}>
          Clubs
        </button>
      </div>

      {error && <div className="error-banner">{error}</div>}

      {tab === 'leaderboard' ? (
        <div className="stack" style={{ gap: 12 }}>
          <div className="row">
            <div className="segmented" style={{ flex: 1 }}>
              <button type="button" className={boardKind === 'users' ? 'active' : ''} onClick={() => setBoardKind('users')}>
                Individuals
              </button>
              <button type="button" className={boardKind === 'clubs' ? 'active' : ''} onClick={() => setBoardKind('clubs')}>
                Clubs
              </button>
            </div>
            <div className="segmented" style={{ width: 170 }}>
              <button type="button" className={scope === 'weekly' ? 'active' : ''} onClick={() => setScope('weekly')}>
                This week
              </button>
              <button type="button" className={scope === 'all' ? 'active' : ''} onClick={() => setScope('all')}>
                All time
              </button>
            </div>
          </div>

          {boardKind === 'clubs' && (
            <div className="card-muted stack" style={{ gap: 4 }}>
              <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
                <strong style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Trophy size={15} color="var(--green-800)" /> Weekly Club Prize
                </strong>
                <div className="row" style={{ gap: 6 }}>
                  <span className="pill tabular" style={{ fontSize: 12 }}>
                    <Clock size={12} /> Resets in {weeklyResetIn}
                  </span>
                  <span className="pill pill-green">+100 pts / active member</span>
                </div>
              </div>
              <p className="muted" style={{ fontSize: 12 }}>
                Only challenge points earned during the current Monday–Sunday UTC week count toward the weekly club prize.
              </p>
              {lastWinner && (
                <p className="muted" style={{ fontSize: 12 }}>
                  Last week&apos;s winner: <strong>{lastWinner.club_name}</strong> ({lastWinner.score} pts).
                </p>
              )}
            </div>
          )}

          {boardKind === 'users' ? (
            userRanks.length === 0 ? (
              <div className="card">
                <p className="muted">No points recorded for this period yet. Complete a daily challenge to be first!</p>
              </div>
            ) : (
              <div className="stack" style={{ gap: 8 }}>
                {userRanks.map((u) => (
                  <Link
                    key={u.user_id}
                    to={`/u/${u.user_id}`}
                    className="card row"
                    style={{ textDecoration: 'none', padding: '10px 14px' }}
                  >
                    <div className="row" style={{ justifyContent: 'flex-start', gap: 10 }}>
                      <span className="tabular muted" style={{ width: 22, fontWeight: 600 }}>#{u.rank}</span>
                      <Avatar url={u.avatar_url} name={u.display_name || u.username} />
                      <div className="stack" style={{ gap: 1 }}>
                        <strong style={{ fontSize: 14 }}>{u.display_name || u.username}</strong>
                        <span className="muted" style={{ fontSize: 12 }}>
                          {u.title_name ?? 'Seedling'}{u.club_name ? ` · ${u.club_name}` : ''}
                        </span>
                      </div>
                    </div>
                    <span className="pill pill-green tabular">{u.points} pts</span>
                  </Link>
                ))}
              </div>
            )
          ) : clubRanks.length === 0 ? (
            <div className="card">
              <p className="muted">No clubs yet. Switch to the Clubs tab to start one.</p>
            </div>
          ) : (
            <div className="stack" style={{ gap: 8 }}>
              {clubRanks.map((c) => (
                <div key={c.club_id} className="card row" style={{ padding: '12px 14px' }}>
                  <div className="row" style={{ justifyContent: 'flex-start', gap: 10 }}>
                    <span className="tabular muted" style={{ width: 22, fontWeight: 600 }}>#{c.rank}</span>
                    <div className="stack" style={{ gap: 2 }}>
                      <strong style={{ fontSize: 15 }}>{c.name}</strong>
                      <span className="muted" style={{ fontSize: 12 }}>{c.member_count} members</span>
                    </div>
                  </div>
                  <span className="pill pill-green tabular">{c.points} pts</span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="stack" style={{ gap: 14 }}>
          {event && (
            <div className="card-muted stack" style={{ gap: 6 }}>
              <div className="row">
                <div>
                  <div className="muted" style={{ fontSize: 11 }}>Current Weekly Event</div>
                  <strong style={{ fontSize: 14 }}>{event.name}</strong>
                </div>
                <span className="pill pill-green">{event.multiplier}x {event.category}</span>
              </div>
              <div className="muted tabular" style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 5 }}>
                <Clock size={12} /> Weekly club challenge resets in {weeklyResetIn}
              </div>
            </div>
          )}

          {myClub ? (
            <div className="stack" style={{ gap: 12 }}>
              <div className="card stack" style={{ gap: 8 }}>
                <div className="row">
                  <h2 style={{ fontSize: 20 }}>{myClub.name}</h2>
                  <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={handleLeaveClub}>
                    Leave club
                  </button>
                </div>
                {myClub.description && <p className="muted">{myClub.description}</p>}
              </div>

              <div className="stack" style={{ gap: 8 }}>
                <div className="row">
                  <strong style={{ fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Users size={15} /> Club Members ({members.length})
                  </strong>
                  <span className="muted" style={{ fontSize: 12 }}>This week&apos;s points</span>
                </div>
                {members.map((m) => (
                  <Link
                    key={m.user_id}
                    to={`/u/${m.user_id}`}
                    className="card row"
                    style={{ textDecoration: 'none', padding: '10px 14px' }}
                  >
                    <div className="row" style={{ justifyContent: 'flex-start', gap: 10 }}>
                      <Avatar url={m.avatar_url} name={m.display_name || m.username} />
                      <div className="stack" style={{ gap: 1 }}>
                        <strong style={{ fontSize: 14, display: 'flex', alignItems: 'center', gap: 5 }}>
                          {m.display_name || m.username}
                          {m.is_owner && <Crown size={13} color="#b45309" />}
                        </strong>
                        <span className="muted" style={{ fontSize: 12 }}>{m.title_name ?? 'Seedling'}</span>
                      </div>
                    </div>
                    <span className="pill pill-green tabular">{m.weekly_points} pts</span>
                  </Link>
                ))}
              </div>
            </div>
          ) : (
            <>
              <form onSubmit={handleCreateClub} className="card stack" style={{ gap: 10 }}>
                <h2 style={{ fontSize: 18 }}>Start a club</h2>
                <div className="field">
                  <label>Club name</label>
                  <input
                    className="input"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    minLength={3}
                    maxLength={40}
                    placeholder="e.g. Oakwood Cyclists"
                    required
                  />
                </div>
                <div className="field">
                  <label>Description (optional)</label>
                  <input
                    className="input"
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                    maxLength={240}
                    placeholder="What brings your club together?"
                  />
                </div>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  Create club
                </button>
              </form>

              <div className="stack" style={{ gap: 8 }}>
                <strong style={{ fontSize: 14 }}>Join an existing club</strong>
                {allClubs.length === 0 ? (
                  <div className="card">
                    <p className="muted">No clubs created yet. Start the first one above!</p>
                  </div>
                ) : (
                  allClubs.map((c) => (
                    <div key={c.id} className="card row">
                      <div className="stack" style={{ gap: 2 }}>
                        <strong>{c.name}</strong>
                        {c.description && <span className="muted" style={{ fontSize: 12 }}>{c.description}</span>}
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={busy}
                        onClick={() => handleJoinClub(c.id)}
                      >
                        Join
                      </button>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
