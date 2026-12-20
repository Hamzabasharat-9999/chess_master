import { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { db } from './firebase';
import './Leaderboard.css';

const TABS = [
  { id: 'elo', label: 'Global ELO' },
  { id: 'puzzleXp', label: 'Puzzle XP' },
  { id: 'streak', label: 'Win Streak' },
  { id: 'recent', label: 'Recent Activity' },
];

function getTier(elo) {
  if (elo >= 2000) return { label: 'Master', cls: 'tier-master' };
  if (elo >= 1600) return { label: 'Platinum', cls: 'tier-platinum' };
  if (elo >= 1350) return { label: 'Gold', cls: 'tier-gold' };
  if (elo >= 1150) return { label: 'Silver', cls: 'tier-silver' };
  return { label: 'Bronze', cls: 'tier-bronze' };
}

export default function Leaderboard({ currentUser, onBack }) {
  const [rawPlayers, setRawPlayers] = useState([]);
  const [activeTab, setActiveTab] = useState('elo');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadLeaderboard() {
      try {
        setLoading(true);
        setError('');
        const snapshot = await getDocs(query(collection(db, 'users'), limit(50)));
        if (!active) return;

        const results = snapshot.docs.map((playerDoc) => {
          const data = playerDoc.data();
          const totalGames = Number(data.totalGamesPlayed || 0);
          return {
            uid: playerDoc.id,
            name: data.name || 'Chess Player',
            crest: data.crest || '',
            elo: Number(data.elo) || 1200,
            level: Number(data.level) || Math.max(1, Math.min(100, totalGames)),
            puzzleXp: Number(data.puzzleXp || 0),
            wins: Number(data.wins || 0),
            totalGames,
            streak: Number(data.streak || (data.wins > 0 ? Math.min(data.wins, 5) : 0)),
          };
        });

        setRawPlayers(results);
      } catch (err) {
        console.error('Leaderboard error:', err);
        if (active) {
          setError(
            'Unable to load the leaderboard. Please check your connection and Firestore permissions.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadLeaderboard();
    return () => { active = false; };
  }, []);

  const sortedPlayers = useMemo(() => {
    const copy = [...rawPlayers];
    copy.sort((a, b) => {
      if (activeTab === 'puzzleXp') return b.puzzleXp - a.puzzleXp || b.elo - a.elo;
      if (activeTab === 'streak') return b.streak - a.streak || b.wins - a.wins;
      if (activeTab === 'recent') return b.totalGames - a.totalGames || b.elo - a.elo;
      return b.elo - a.elo;
    });
    return copy.map((player, idx) => ({ ...player, rank: idx + 1 }));
  }, [rawPlayers, activeTab]);

  const filteredPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sortedPlayers;
    return sortedPlayers.filter((p) => p.name.toLowerCase().includes(q));
  }, [sortedPlayers, search]);

  const podium = sortedPlayers.slice(0, 3);
  const myEntry = sortedPlayers.find((p) => p.uid === currentUser?.uid) || null;

  const metricForTab = (player) => {
    if (activeTab === 'puzzleXp') return `${player.puzzleXp.toLocaleString()} XP`;
    if (activeTab === 'streak') return `🔥 ${player.streak}`;
    if (activeTab === 'recent') return `${player.totalGames} games`;
    return player.elo.toLocaleString();
  };

  return (
    <main className="lb-page">
      <header className="lb-header">
        <button type="button" className="lb-back-btn" onClick={onBack}>
          ← Back
        </button>
        <div>
          <p className="lb-eyebrow">GLOBAL COMPETITION</p>
          <h1>🏆 Hall of Masters</h1>
          <p className="lb-sub">Compete across ELO, Tactics XP, and win streaks.</p>
        </div>
      </header>

      {/* CATEGORY TABS + SEARCH */}
      <div className="lb-toolbar">
        <div className="lb-tabs" role="tablist" aria-label="Leaderboard category">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className={activeTab === tab.id ? 'active' : ''}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <input
          type="search"
          className="lb-search"
          placeholder="Search players…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search players"
        />
      </div>

      {/* PINNED YOUR RANK BAR */}
      {myEntry && !loading && !error && (
        <div className="lb-pinned-rank">
          <span>YOUR STANDING</span>
          <strong>
            #{myEntry.rank} · {myEntry.name}
          </strong>
          <span className={`lb-tier-badge ${getTier(myEntry.elo).cls}`}>
            {getTier(myEntry.elo).label}
          </span>
          <strong className="lb-pinned-metric">{metricForTab(myEntry)}</strong>
        </div>
      )}

      {loading && (
        <div className="lb-state-box">
          <span className="lb-spinner" />
          <p>Loading global standings…</p>
        </div>
      )}

      {error && <div className="lb-error-box">{error}</div>}

      {!loading && !error && sortedPlayers.length === 0 && (
        <div className="lb-state-box">
          <h2>No rankings yet</h2>
          <p>Complete your first match to claim the #1 throne.</p>
        </div>
      )}

      {!loading && !error && sortedPlayers.length > 0 && (
        <>
          {/* TOP 3 PODIUM */}
          {!search.trim() && podium.length > 0 && (
            <section className="lb-podium-grid" aria-label="Top 3 players">
              {podium.map((player, idx) => {
                const tier = getTier(player.elo);
                const medals = ['👑', '🥈', '🥉'];
                const places = ['gold', 'silver', 'bronze'];
                return (
                  <article
                    key={player.uid}
                    className={`lb-podium-card podium-${places[idx]}`}
                  >
                    <span className="lb-podium-medal">{medals[idx]}</span>
                    <div className="lb-podium-avatar">
                      {player.crest || player.name[0]?.toUpperCase() || '♔'}
                    </div>
                    <h3>{player.name}</h3>
                    <span className={`lb-tier-badge ${tier.cls}`}>{tier.label}</span>
                    <strong className="lb-podium-score">{metricForTab(player)}</strong>
                    <small>Lv. {player.level} · {player.wins} Wins</small>
                  </article>
                );
              })}
            </section>
          )}

          {sortedPlayers.length === 1 && (
            <div className="lb-solo-note">
              ✨ You’re currently the pioneer on this arena’s leaderboard! Invite friends to an Online Room to grow the rankings.
            </div>
          )}

          {/* FULL RANKINGS TABLE */}
          <section className="lb-table-card">
            <div className="lb-table-head">
              <span>RANK</span>
              <span>PLAYER</span>
              <span>TIER</span>
              <span>LEVEL</span>
              <span className="lb-col-right">
                {TABS.find((t) => t.id === activeTab)?.label.toUpperCase()}
              </span>
            </div>

            {filteredPlayers.length === 0 ? (
              <p className="lb-no-match">No players match &ldquo;{search}&rdquo;.</p>
            ) : (
              filteredPlayers.map((player) => {
                const isMe = currentUser?.uid === player.uid;
                const tier = getTier(player.elo);
                return (
                  <div
                    key={player.uid}
                    className={`lb-row ${isMe ? 'lb-row-me' : ''}`}
                  >
                    <span className="lb-rank-num">#{player.rank}</span>
                    <div className="lb-player-cell">
                      <span className="lb-avatar">
                        {player.crest || player.name[0]?.toUpperCase() || 'C'}
                      </span>
                      <div>
                        <strong>
                          {player.name}
                          {isMe && <span className="lb-you-tag">YOU</span>}
                        </strong>
                        <small>{player.wins}W · {player.totalGames} games</small>
                      </div>
                    </div>
                    <span>
                      <span className={`lb-tier-badge ${tier.cls}`}>{tier.label}</span>
                    </span>
                    <span className="lb-level-cell">Lv. {player.level}</span>
                    <strong className="lb-score-cell">{metricForTab(player)}</strong>
                  </div>
                );
              })
            )}
          </section>
        </>
      )}
    </main>
  );
}
