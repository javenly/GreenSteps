import { ChangeEvent, FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Award, Building2, Camera, Check, ExternalLink, LogOut, ShoppingBag, SlidersHorizontal, Trash2, Users } from 'lucide-react';
import { Avatar } from '../components/Avatar';
import { useAuth } from '../lib/auth';
import { KOFI_URL, USE_KOFI, openExternal } from '../lib/native';
import { errMsg, supabase } from '../lib/supabase';
import type { Badge, Profile, Title } from '../lib/types';

export function ProfilePage() {
  const { id: paramId } = useParams<{ id?: string }>();
  const { session, profile: myProfile, refresh, signOut } = useAuth();
  const targetId = paramId ?? session?.user.id ?? '';
  const isMe = !paramId || paramId === session?.user.id;

  const [viewed, setViewed] = useState<Profile | null>(isMe ? myProfile : null);
  const [clubName, setClubName] = useState<string | null>(null);
  const [titles, setTitles] = useState<Title[]>([]);
  const [ownedTitles, setOwnedTitles] = useState<Set<string>>(new Set());
  const [badges, setBadges] = useState<Badge[]>([]);
  const [earnedBadges, setEarnedBadges] = useState<Set<string>>(new Set());

  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [showShop, setShowShop] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAll = useCallback(async () => {
    if (!targetId) return;
    const [pRes, tRes, bRes, ubRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', targetId).maybeSingle(),
      supabase.from('titles').select('*').order('sort'),
      supabase.from('badges').select('*').order('sort'),
      supabase.from('user_badges').select('badge_id').eq('user_id', targetId),
    ]);

    const prof = (pRes.data as Profile) ?? null;
    setViewed(prof);
    if (prof) {
      setDisplayName(prof.display_name ?? '');
      setBio(prof.bio ?? '');
      if (prof.club_id) {
        const { data: c } = await supabase.from('clubs').select('name').eq('id', prof.club_id).maybeSingle();
        setClubName((c as { name: string } | null)?.name ?? null);
      } else {
        setClubName(null);
      }
    }
    if (tRes.data) setTitles(tRes.data as Title[]);
    if (bRes.data) setBadges(bRes.data as Badge[]);
    if (ubRes.data) setEarnedBadges(new Set((ubRes.data as { badge_id: string }[]).map((x) => x.badge_id)));

    if (isMe) {
      const { data: ut } = await supabase.from('user_titles').select('title_id').eq('user_id', targetId);
      if (ut) setOwnedTitles(new Set((ut as { title_id: string }[]).map((x) => x.title_id)));
    }
  }, [targetId, isMe]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Real-time updates for any viewed profile & its badges
  useEffect(() => {
    if (!targetId) return;
    const ch = supabase
      .channel(`pub-profile-${targetId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${targetId}` },
        (payload) => setViewed(payload.new as Profile),
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'user_badges', filter: `user_id=eq.${targetId}` },
        (payload) => {
          const bid = (payload.new as { badge_id: string }).badge_id;
          setEarnedBadges((prev) => new Set([...prev, bid]));
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [targetId]);

  async function handleAvatarUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !session?.user.id) return;
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
      const path = `${session.user.id}/avatar-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from('avatars').upload(path, file, { upsert: true });
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from('avatars').getPublicUrl(path);
      const { error: updErr } = await supabase
        .from('profiles')
        .update({ avatar_url: pub.publicUrl })
        .eq('id', session.user.id);
      if (updErr) throw updErr;
      await Promise.all([refresh(), loadAll()]);
      setNotice('Avatar updated.');
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveBio(e: FormEvent) {
    e.preventDefault();
    if (!session?.user.id) return;
    setError('');
    setBusy(true);
    try {
      const { error: err } = await supabase
        .from('profiles')
        .update({ display_name: displayName.trim() || null, bio: bio.trim() || null })
        .eq('id', session.user.id);
      if (err) throw err;
      setEditing(false);
      await Promise.all([refresh(), loadAll()]);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function buyTitle(titleId: string) {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const { error: err } = await supabase.rpc('buy_title', { p_title: titleId });
      if (err) throw err;
      await Promise.all([refresh(), loadAll()]);
      setNotice('Title unlocked!');
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function equipTitle(titleId: string) {
    setError('');
    setBusy(true);
    try {
      const { error: err } = await supabase.rpc('equip_title', { p_title: titleId });
      if (err) throw err;
      await Promise.all([refresh(), loadAll()]);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleJoinBusiness(e: FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const { error: err } = await supabase.rpc('join_business', { p_code: inviteCode.trim() });
      if (err) throw err;
      setInviteCode('');
      await Promise.all([refresh(), loadAll()]);
      setNotice('Joined business!');
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleLeaveBusiness() {
    setError('');
    setBusy(true);
    try {
      const { error: err } = await supabase.rpc('leave_business');
      if (err) throw err;
      await Promise.all([refresh(), loadAll()]);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteAccount() {
    if (!window.confirm('Permanently delete your account and all your data? This cannot be undone.')) return;
    setBusy(true);
    try {
      const { error: err } = await supabase.rpc('delete_my_account');
      if (err) throw err;
      await signOut();
    } catch (e) {
      setError(errMsg(e));
      setBusy(false);
    }
  }

  if (!viewed) {
    return (
      <div className="card">
        <p className="muted">Loading profile...</p>
      </div>
    );
  }

  const equippedTitle = titles.find((t) => t.id === viewed.title_id)?.name ?? 'Seedling';

  return (
    <div className="stack" style={{ gap: 16 }}>
      {error && <div className="error-banner">{error}</div>}
      {notice && <div className="success-banner">{notice}</div>}

      {/* Header Card */}
      <div className="card stack" style={{ gap: 12 }}>
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <div className="row" style={{ justifyContent: 'flex-start', gap: 12 }}>
            <div style={{ position: 'relative' }}>
              <Avatar url={viewed.avatar_url} name={viewed.display_name || viewed.username} size="lg" />
              {isMe && (
                <label
                  htmlFor="avatar-upload"
                  style={{
                    position: 'absolute',
                    right: -2,
                    bottom: -2,
                    width: 26,
                    height: 26,
                    borderRadius: '50%',
                    background: 'var(--green-800)',
                    color: '#fff',
                    display: 'grid',
                    placeItems: 'center',
                    cursor: 'pointer',
                    border: '2px solid #fff',
                  }}
                  title="Upload avatar"
                >
                  <Camera size={13} />
                  <input
                    id="avatar-upload"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    style={{ display: 'none' }}
                    onChange={handleAvatarUpload}
                    disabled={busy}
                  />
                </label>
              )}
            </div>

            <div className="stack" style={{ gap: 3 }}>
              <h1 style={{ fontSize: 20 }}>{viewed.display_name || viewed.username}</h1>
              <span className="muted">@{viewed.username}</span>
              <div className="row" style={{ justifyContent: 'flex-start', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
                <span className="pill pill-green">{equippedTitle}</span>
                {clubName && (
                  <span className="pill">
                    <Users size={11} /> {clubName}
                  </span>
                )}
                {viewed.account_type === 'business' && (
                  <span className="pill">
                    <Building2 size={11} /> Business
                  </span>
                )}
              </div>
            </div>
          </div>

          {isMe && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditing(!editing)}>
              {editing ? 'Cancel' : 'Edit'}
            </button>
          )}
        </div>

        {viewed.bio && !editing && <p className="muted">{viewed.bio}</p>}

        {isMe && editing && (
          <form onSubmit={handleSaveBio} className="stack" style={{ gap: 8 }}>
            <div className="field">
              <label>Display name</label>
              <input className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={40} />
            </div>
            <div className="field">
              <label>Bio</label>
              <textarea className="textarea" rows={2} value={bio} onChange={(e) => setBio(e.target.value)} maxLength={160} />
            </div>
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
              Save profile
            </button>
          </form>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
          <div className="card-muted" style={{ padding: 8, textAlign: 'center' }}>
            <div className="muted" style={{ fontSize: 11 }}>Lifetime</div>
            <div className="serif tabular" style={{ fontSize: 17 }}>{viewed.lifetime_points}</div>
          </div>
          <div className="card-muted" style={{ padding: 8, textAlign: 'center' }}>
            <div className="muted" style={{ fontSize: 11 }}>Streak</div>
            <div className="serif tabular" style={{ fontSize: 17 }}>{viewed.current_streak}d</div>
          </div>
          <div className="card-muted" style={{ padding: 8, textAlign: 'center' }}>
            <div className="muted" style={{ fontSize: 11 }}>Done</div>
            <div className="serif tabular" style={{ fontSize: 17 }}>{viewed.challenges_completed}</div>
          </div>
          <div className="card-muted" style={{ padding: 8, textAlign: 'center' }}>
            <div className="muted" style={{ fontSize: 11 }}>Saved</div>
            <div className="serif tabular" style={{ fontSize: 17 }}>{Math.round(viewed.kg_saved)}kg</div>
          </div>
        </div>
      </div>

      {/* Badges */}
      <div className="card stack" style={{ gap: 10 }}>
        <div className="row">
          <h2 style={{ fontSize: 18, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Award size={17} /> Badges
          </h2>
          <span className="muted tabular">{earnedBadges.size} / {badges.length}</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          {badges.map((b) => {
            const has = earnedBadges.has(b.id);
            return (
              <div
                key={b.id}
                className={has ? 'card-muted stack' : 'card stack'}
                style={{
                  padding: 10,
                  gap: 2,
                  opacity: has ? 1 : 0.5,
                  borderColor: has ? '#c3e0ce' : 'var(--border)',
                  background: has ? 'var(--green-50)' : 'var(--surface)',
                }}
              >
                <strong style={{ fontSize: 13 }}>{b.name}</strong>
                <span className="muted" style={{ fontSize: 11 }}>{b.description}</span>
              </div>
            );
          })}
        </div>
      </div>

      {isMe && (
        <>
          {/* Title Shop */}
          <div className="card stack" style={{ gap: 10 }}>
            <div className="row">
              <div>
                <h2 style={{ fontSize: 18, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <ShoppingBag size={17} /> Title Shop
                </h2>
                <span className="muted">Balance: <strong className="tabular">{viewed.points_balance} pts</strong></span>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowShop(!showShop)}>
                {showShop ? 'Hide shop' : 'Browse titles'}
              </button>
            </div>

            {showShop && (
              <div className="stack" style={{ gap: 8 }}>
                {titles
                  .filter((t) => USE_KOFI || t.id !== 'kofi_supporter')
                  .map((t) => {
                  const owned = ownedTitles.has(t.id);
                  const equipped = viewed.title_id === t.id;
                  return (
                    <div key={t.id} className="card-muted row" style={{ padding: '10px 12px' }}>
                      <div className="stack" style={{ gap: 1 }}>
                        <strong style={{ fontSize: 14 }}>{t.name}</strong>
                        <span className="muted" style={{ fontSize: 12 }}>{t.description}</span>
                      </div>
                      {equipped ? (
                        <span className="pill pill-green"><Check size={12} /> Equipped</span>
                      ) : owned ? (
                        <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => equipTitle(t.id)}>
                          Equip
                        </button>
                      ) : t.id === 'kofi_supporter' ? (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => openExternal(KOFI_URL)}
                        >
                          <ExternalLink size={13} /> Ko-fi
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm tabular"
                          disabled={busy || viewed.points_balance < t.cost}
                          onClick={() => buyTitle(t.id)}
                        >
                          {t.cost} pts
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Business Membership for Personal Accounts */}
          {viewed.account_type === 'personal' && (
            <div className="card stack" style={{ gap: 10 }}>
              <h2 style={{ fontSize: 18 }}>Business Team</h2>
              {viewed.business_id ? (
                <div className="row">
                  <span className="muted">You are connected to a business account.</span>
                  <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={handleLeaveBusiness}>
                    Leave
                  </button>
                </div>
              ) : (
                <form onSubmit={handleJoinBusiness} className="row">
                  <input
                    className="input"
                    placeholder="Enter business invite code"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    required
                  />
                  <button type="submit" className="btn btn-secondary" disabled={busy}>
                    Join
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Account Actions */}
          <div className="card stack" style={{ gap: 8 }}>
            <Link to="/survey" className="btn btn-secondary btn-block">
              <SlidersHorizontal size={15} /> Update Footprint Survey
            </Link>
            <button type="button" className="btn btn-secondary btn-block" onClick={signOut}>
              <LogOut size={15} /> Sign out
            </button>
            <button type="button" className="btn btn-danger btn-block" disabled={busy} onClick={handleDeleteAccount}>
              <Trash2 size={15} /> Delete account
            </button>
          </div>
        </>
      )}
    </div>
  );
}
