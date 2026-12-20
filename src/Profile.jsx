import { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import { db } from './firebase';
import { AvatarSvg } from './avatarsAndCoaches';
import './Profile.css';

const CRESTS = ['♔', '♕', '♖', '♗', '♘', '♙', '⚔️', '🏆'];

const prettyDate = (value) => {
  if (!value) return 'Recently';
  const date = typeof value.toDate === 'function' ? value.toDate() : new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Recently'
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

function getEloTier(elo) {
  if (elo >= 2200) return 'Grandmaster';
  if (elo >= 1800) return 'Master';
  if (elo >= 1500) return 'Expert';
  if (elo >= 1250) return 'Club Player';
  if (elo >= 1000) return 'Challenger';
  return 'Novice';
}

function getLocalPuzzleStats() {
  try {
    const raw = JSON.parse(localStorage.getItem('chessMaster_puzzleProgress_v2') || '{}');
    return {
      solved: Object.keys(raw.stars || {}).length,
      xp: Number(raw.xp || 0),
    };
  } catch {
    return { solved: 0, xp: 0 };
  }
}

function getLocalStreak() {
  try {
    const raw = JSON.parse(localStorage.getItem('chessMaster_dailyStreak') || '{}');
    return Number(raw.count || 1);
  } catch {
    return 1;
  }
}

export default function Profile({
  user,
  profile,
  onBack,
  onProfileUpdate,
  onEditOnboarding,
  onReviewMatch,
}) {
  const [matches, setMatches] = useState([]);
  const [elo, setElo] = useState(Number(profile?.elo ?? 1200));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(
    profile?.name || user?.displayName || user?.name || 'Chess Player'
  );
  const [crest, setCrest] = useState(profile?.crest || '♔');
  const [showCrests, setShowCrests] = useState(false);
  const [savingIdentity, setSavingIdentity] = useState(false);

  const total = Number(profile?.totalGamesPlayed || 0);
  const wins = Number(profile?.wins || 0);
  const losses = Number(profile?.losses || 0);
  const draws = Number(profile?.draws || 0);
  const winRate = total > 0 ? Math.round((wins / total) * 100) : 0;
  const level = Math.max(1, Math.min(100, Number(profile?.level || total || 1)));
  const localPuzzles = useMemo(() => getLocalPuzzleStats(), []);
  const puzzlesSolved = Math.max(localPuzzles.solved, Number(profile?.puzzlesSolved || 0));
  const streak = getLocalStreak();
  const xpInLevel = (total * 25 + Math.max(localPuzzles.xp, Number(profile?.puzzleXp || 0))) % 100;
  const displayName = profile?.name || user?.displayName || user?.name || 'Chess Player';
  const displayEmail = profile?.email || user?.email || '';

  useEffect(() => {
    let active = true;
    async function loadUserDoc() {
      if (!user?.uid) return;
      try {
        const snapshot = await getDoc(doc(db, 'users', user.uid));
        if (active && snapshot.exists()) {
          const d = snapshot.data();
          setElo(Number(d.elo ?? profile?.elo ?? 1200));
          if (d.crest) setCrest(d.crest);
          if (d.name) setNameInput(d.name);
        }
      } catch (err) {
        console.error('Could not load player ELO:', err);
      }
    }
    loadUserDoc();
    return () => { active = false; };
  }, [user?.uid, profile?.elo]);

  useEffect(() => {
    let active = true;
    async function loadMatches() {
      if (!user?.uid) {
        setMatches([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      setError('');
      try {
        const matchQuery = query(
          collection(db, 'users', user.uid, 'matches'),
          orderBy('endedAt', 'desc'),
          limit(15)
        );
        const snapshot = await getDocs(matchQuery);
        if (active) {
          setMatches(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })));
        }
      } catch (err) {
        console.error('Could not load match history:', err);
        if (active) setError('Match history could not be loaded. Check Firestore rules.');
      } finally {
        if (active) setLoading(false);
      }
    }
    loadMatches();
    return () => { active = false; };
  }, [user?.uid]);

  const bestElo = useMemo(() => {
    const historyElos = matches
      .map((m) => Number(m.eloAfter || 0))
      .filter((v) => v > 0);
    return Math.max(elo, Number(profile?.bestElo || 0), ...historyElos, 1200);
  }, [elo, profile?.bestElo, matches]);

  const eloTrendPoints = useMemo(() => {
    const ordered = [...matches]
      .reverse()
      .map((m) => Number(m.eloAfter))
      .filter((v) => Number.isFinite(v) && v > 0);
    if (ordered.length === 0) return [1200, elo];
    if (ordered.length === 1) return [Number(matches[0]?.eloBefore || 1200), ordered[0]];
    return ordered;
  }, [matches, elo]);

  const achievements = useMemo(() => {
    const beatHard = matches.some(
      (m) => m.outcome === 'win' && (m.difficulty === 'hard' || m.difficulty === 'master' || m.difficulty === 'grandmaster')
    );
    return [
      { id: 'first-win', icon: '🏆', label: 'First Victory', unlocked: wins >= 1 },
      { id: 'streak-3', icon: '🔥', label: '3-Day Streak', unlocked: streak >= 3 },
      { id: 'puzzle-1', icon: '🧩', label: 'Puzzle Starter', unlocked: puzzlesSolved >= 1 },
      { id: 'beat-hard', icon: '🤖', label: 'Master Slayer', unlocked: beatHard },
      { id: 'games-10', icon: '♟️', label: '10 Matches', unlocked: total >= 10 },
      { id: 'club-elo', icon: '⭐', label: '1300+ ELO', unlocked: bestElo >= 1300 },
    ];
  }, [wins, streak, puzzlesSolved, matches, total, bestElo]);

  const saveIdentity = async (nextName, nextCrest) => {
    if (!user?.uid) return;
    const clean = nextName.trim();
    if (clean.length < 2) return;
    setSavingIdentity(true);
    try {
      await setDoc(
        doc(db, 'users', user.uid),
        { name: clean, crest: nextCrest },
        { merge: true }
      );
      onProfileUpdate?.({ name: clean, crest: nextCrest });
      setEditingName(false);
    } catch (err) {
      console.error('Could not update identity:', err);
    } finally {
      setSavingIdentity(false);
    }
  };

  // ELO Trend SVG coordinates
  const minElo = Math.min(...eloTrendPoints) - 15;
  const maxElo = Math.max(...eloTrendPoints) + 15;
  const range = Math.max(20, maxElo - minElo);
  const svgPoints = eloTrendPoints
    .map((val, i) => {
      const x = (i / Math.max(1, eloTrendPoints.length - 1)) * 280 + 10;
      const y = 76 - ((val - minElo) / range) * 62;
      return `${x},${y}`;
    })
    .join(' ');

  return (
    <main className="profile-page">
      <div className="profile-shell">
        <header className="profile-header">
          <button className="profile-back" type="button" onClick={onBack}>
            ← Dashboard
          </button>
          <div className="profile-brand">
            <span className="profile-brand-mark" aria-hidden="true">♔</span>
            <div>
              <small>CHESS MASTER</small>
              <h1>Player Profile</h1>
            </div>
          </div>
          <span className="profile-tier-pill">{getEloTier(elo)}</span>
        </header>

        {/* HERO IDENTITY CARD */}
        <section className="profile-hero">
          <div className="profile-identity-block">
            <button
              type="button"
              className="profile-avatar-large profile-crest-btn"
              onClick={() => setShowCrests((v) => !v)}
              title="Change crest"
            >
              {profile?.avatarId ? (
                <AvatarSvg avatarId={profile.avatarId} size={68} />
              ) : (
                crest
              )}
              <span className="profile-crest-edit">✎</span>
            </button>

            <div className="profile-identity">
              <span className="profile-kicker">YOUR CHESS IDENTITY</span>
              {editingName ? (
                <div className="profile-name-editor">
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    maxLength={28}
                  />
                  <button
                    type="button"
                    disabled={savingIdentity || nameInput.trim().length < 2}
                    onClick={() => saveIdentity(nameInput, crest)}
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    className="cancel-btn"
                    onClick={() => {
                      setNameInput(displayName);
                      setEditingName(false);
                    }}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <div className="profile-name-row">
                  <h2>{displayName}</h2>
                  <button
                    type="button"
                    className="profile-edit-name-btn"
                    onClick={() => setEditingName(true)}
                  >
                    Edit
                  </button>
                  {onEditOnboarding && (
                    <button
                      type="button"
                      className="profile-edit-name-btn"
                      onClick={onEditOnboarding}
                    >
                      🎓 Edit Onboarding / Coach
                    </button>
                  )}
                </div>
              )}
              {displayEmail && <p>{displayEmail}</p>}
              <div className="profile-level-bar">
                <span>Lv. {level} · {xpInLevel}/100 XP</span>
                <div className="profile-level-track">
                  <div className="profile-level-fill" style={{ width: `${xpInLevel}%` }} />
                </div>
              </div>
            </div>
          </div>

          <div className="profile-elo-card">
            <span className="profile-elo-icon" aria-hidden="true">♜</span>
            <div>
              <small>CURRENT ELO</small>
              <strong>{elo.toLocaleString()}</strong>
              <span>Peak: {bestElo.toLocaleString()}</span>
            </div>
          </div>
        </section>

        {showCrests && (
          <div className="profile-crest-picker">
            <span>Choose your royal crest:</span>
            <div className="profile-crest-options">
              {CRESTS.map((symbol) => (
                <button
                  key={symbol}
                  type="button"
                  className={crest === symbol ? 'selected' : ''}
                  onClick={() => {
                    setCrest(symbol);
                    setShowCrests(false);
                    saveIdentity(displayName, symbol);
                  }}
                >
                  {symbol}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 8-STAT GRID */}
        <section className="profile-stat-grid-8" aria-label="Player statistics">
          {[
            ['WINS', wins, '♔'],
            ['LOSSES', losses, '♟'],
            ['DRAWS', draws, '½'],
            ['WIN RATE', `${winRate}%`, '↗'],
            ['BEST ELO', bestElo.toLocaleString(), '⭐'],
            ['STREAK', `${streak}d`, '🔥'],
            ['PUZZLES', puzzlesSolved, '🧩'],
            ['TOTAL GAMES', total, '♜'],
          ].map(([label, val, icon]) => (
            <article className="profile-stat-tile" key={label}>
              <span className="profile-stat-ico">{icon}</span>
              <small>{label}</small>
              <strong>{val}</strong>
            </article>
          ))}
        </section>

        {/* ELO TREND CHART + ACHIEVEMENTS SHELF */}
        <section className="profile-mid-grid">
          <div className="profile-panel-card">
            <span className="profile-kicker">PERFORMANCE</span>
            <h3>ELO Rating Trend</h3>
            <svg className="profile-elo-svg" viewBox="0 0 300 90" preserveAspectRatio="none">
              <defs>
                <linearGradient id="elo-grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="rgba(229,184,75,0.35)" />
                  <stop offset="100%" stopColor="rgba(229,184,75,0)" />
                </linearGradient>
              </defs>
              <polygon points={`10,82 ${svgPoints} 290,82`} fill="url(#elo-grad)" />
              <polyline fill="none" stroke="#e5b84b" strokeWidth="2.5" points={svgPoints} />
            </svg>
            <div className="profile-elo-caption">
              <span>Start: {eloTrendPoints[0]}</span>
              <span>Now: {eloTrendPoints[eloTrendPoints.length - 1]}</span>
            </div>
          </div>

          <div className="profile-panel-card">
            <span className="profile-kicker">TROPHY CASE</span>
            <h3>Achievements</h3>
            <div className="profile-badges-grid">
              {achievements.map((badge) => (
                <div
                  key={badge.id}
                  className={`profile-badge-item ${badge.unlocked ? 'unlocked' : 'locked'}`}
                >
                  <span>{badge.icon}</span>
                  <small>{badge.label}</small>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* MATCH HISTORY */}
        <section className="profile-history">
          <div className="profile-history-heading">
            <div>
              <span className="profile-kicker">RECENT BATTLES</span>
              <h2>Match History</h2>
            </div>
            <span className="profile-history-count">
              {matches.length} {matches.length === 1 ? 'MATCH' : 'MATCHES'}
            </span>
          </div>

          {loading ? (
            <div className="profile-empty">Loading your matches…</div>
          ) : error ? (
            <div className="profile-empty profile-error" role="alert">{error}</div>
          ) : matches.length === 0 ? (
            <div className="profile-empty">
              No completed matches yet. Finish a game to unlock match history &amp; Free Pro Review.
            </div>
          ) : (
            <div className="profile-match-list">
              {matches.map((match) => (
                <article className="profile-match" key={match.id}>
                  <div className={`match-outcome ${match.outcome || 'draw'}`}>
                    {match.outcome === 'win' ? 'W' : match.outcome === 'loss' ? 'L' : 'D'}
                  </div>
                  <div className="match-main">
                    <strong>vs {match.opponent || 'Opponent'}</strong>
                    <span>
                      {match.mode || 'bot'}
                      {match.difficulty ? ` · ${match.difficulty}` : ''}
                      {match.playerColor ? ` · ${match.playerColor === 'b' ? 'Black' : 'White'}` : ''}
                      {' · '}
                      {Number(match.moves || 0)} moves · {prettyDate(match.endedAt)}
                    </span>
                  </div>
                  <div className="match-actions">
                    {match.pgn && onReviewMatch && (
                      <button
                        type="button"
                        className="match-review-btn"
                        onClick={() => onReviewMatch(match)}
                      >
                        ⚡ Review
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
