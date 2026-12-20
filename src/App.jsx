import { lazy, Suspense, useEffect, useState, useCallback, useRef } from 'react';
import { Chessboard } from 'react-chessboard';
import { Chess } from 'chess.js';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { onAuthStateChanged, signOut } from 'firebase/auth';

import { auth, db } from './firebase';
import { INITIAL_ELO, BOT_RATINGS, calculateElo } from './elo';
import { setAudioSettings } from './audioEngine';
import { detectOpening } from './openings';
import { DEFAULT_SITE_THEME, SITE_THEMES } from './themes';
import { getCoachById } from './coachData';
import { AvatarSvg, CoachPortrait } from './avatarsAndCoaches';
import { CoachDrawer } from './CoachGuide';
import './App.css';

const Login = lazy(() => import('./Login'));
const ChessGame = lazy(() => import('./ChessGame'));
const OnlineGame = lazy(() => import('./OnlineGame'));
const Profile = lazy(() => import('./Profile'));
const ThemeModal = lazy(() => import('./ThemeModal'));
const Settings = lazy(() => import('./Settings'));
const Leaderboard = lazy(() => import('./Leaderboard'));
const Puzzles = lazy(() => import('./Puzzles'));
const OnboardingModal = lazy(() => import('./OnboardingModal'));

function RouteLoader() {
  return (
    <div className="route-loading-fallback" role="status" aria-live="polite">
      <span className="route-spinner" />
      <span>Loading Chess Master…</span>
    </div>
  );
}

// ============================================
// INITIAL STATS
// ============================================

const initialStats = {
  wins: 0,
  losses: 0,
  draws: 0,
  totalGamesPlayed: 0,
  elo: INITIAL_ELO,
};

// ============================================
// GUEST TRIAL SETTINGS
// ============================================

const GUEST_GAME_LIMIT = 3;
const GUEST_STORAGE_KEY = 'chessMaster_guestGamesPlayed';

function getSavedGuestGames() {
  try {
    const saved = Number(localStorage.getItem(GUEST_STORAGE_KEY) || 0);
    return Math.max(0, Math.min(GUEST_GAME_LIMIT, saved));
  } catch {
    return 0;
  }
}

const NAV_ITEMS = [
  { id: "play", icon: "♟️", label: "Play" },
  { id: "puzzles", icon: "🧩", label: "Puzzles" },
  { id: "leaderboard", icon: "🏆", label: "Leaderboard" },
  { id: "profile", icon: "👤", label: "Profile" },
  { id: "themes", icon: "🎨", label: "Themes" },
  { id: "settings", icon: "⚙️", label: "Settings" },
];

const BOT_PERSONAS = [
  { id: 'novice', name: 'Novice', elo: 600, icon: '♙', tag: 'Relaxed · Occasional slips' },
  { id: 'club', name: 'Club', elo: 1200, icon: '♘', tag: 'Balanced · Solid fundamentals' },
  { id: 'master', name: 'Master', elo: 1800, icon: '♜', tag: 'Sharp · Tactical precision' },
  { id: 'grandmaster', name: 'Grandmaster', elo: 2200, icon: '♔', tag: 'Ruthless · Deep calculation' },
];

const COLOR_CHOICES = [
  { id: 'w', label: 'White', icon: '♔' },
  { id: 'random', label: 'Random', icon: '🎲' },
  { id: 'b', label: 'Black', icon: '♚' },
];

const TIME_CONTROLS = [
  { label: 'Bullet 1+0', value: '1+0' },
  { label: 'Blitz 3+2', value: '3+2' },
  { label: 'Blitz 5+0', value: '5+0' },
  { label: 'Rapid 10+0', value: '10+0' },
  { label: 'Rapid 15+10', value: '15+10' },
  { label: 'Unlimited', value: 'unlimited' },
];

const DEFAULT_GAME_SETTINGS = {
  volume: 70,
  muted: false,
  vibration: true,
  soundPack: 'classic-wood',
  showLegalMoves: true,
  highlightLastMove: true,
  showCoordinates: true,
  autoPromoteQueen: true,
  confirmMove: false,
  confirmResign: true,
  enablePremoves: true,
  reducedMotion: false,
  highContrast: false,
  animationSpeed: 'normal',
};

const STREAK_STORAGE_KEY = 'chessMaster_dailyStreak';

function getAndTouchDailyStreak() {
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  try {
    const saved = JSON.parse(localStorage.getItem(STREAK_STORAGE_KEY) || '{}');
    if (saved.lastDate === today && Number(saved.count) > 0) {
      return Number(saved.count);
    }
    const nextCount = saved.lastDate === yesterday ? Number(saved.count || 0) + 1 : 1;
    localStorage.setItem(STREAK_STORAGE_KEY, JSON.stringify({ lastDate: today, count: nextCount }));
    return nextCount;
  } catch {
    return 1;
  }
}

function getDailyPuzzleProgress() {
  try {
    const v2 = JSON.parse(localStorage.getItem('chessMaster_puzzleProgress_v2') || '{}');
    if (v2.stars && typeof v2.stars === 'object') {
      return {
        solved: Object.keys(v2.stars).length,
        unlockedLevel: Math.max(1, Number(v2.unlockedIndex || 0) + 1),
      };
    }
  } catch {
    // Ignore storage errors.
  }
  return { solved: 0, unlockedLevel: 1 };
}

function getDisplayName(user) {
  return user?.name || user?.email?.split("@")[0] || "Chess Player";
}

function getInitials(name) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() || "").join("");
}

// ============================================
// 3D CINEMATIC SPLASH SCREEN
// ============================================
function SplashScreen({ onPlay, authResolved }) {
  const [ready, setReady] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const triggeredRef = useRef(false);

  const particles = [
    { left: "7%", top: "18%", delay: "0s", size: "3px" },
    { left: "15%", top: "72%", delay: "1.2s", size: "4px" },
    { left: "24%", top: "34%", delay: "2.4s", size: "2px" },
    { left: "33%", top: "83%", delay: "0.7s", size: "3px" },
    { left: "43%", top: "12%", delay: "1.8s", size: "2px" },
    { left: "53%", top: "88%", delay: "3s", size: "4px" },
    { left: "63%", top: "22%", delay: "0.4s", size: "3px" },
    { left: "73%", top: "75%", delay: "2.1s", size: "2px" },
    { left: "84%", top: "31%", delay: "1s", size: "4px" },
    { left: "93%", top: "65%", delay: "2.8s", size: "3px" },
    { left: "11%", top: "48%", delay: "3.4s", size: "2px" },
    { left: "29%", top: "9%", delay: "1.5s", size: "3px" },
    { left: "48%", top: "67%", delay: "2.6s", size: "2px" },
    { left: "68%", top: "48%", delay: "0.9s", size: "3px" },
    { left: "89%", top: "12%", delay: "3.2s", size: "2px" },
    { left: "5%", top: "89%", delay: "1.7s", size: "3px" },
    { left: "78%", top: "91%", delay: "0.3s", size: "2px" },
    { left: "38%", top: "47%", delay: "3.7s", size: "3px" },
  ];

  const chessPieces = [
    { symbol: "♞", className: "piece-knight piece-one" },
    { symbol: "♜", className: "piece-rook piece-two" },
    { symbol: "♟", className: "piece-pawn piece-three" },
    { symbol: "♛", className: "piece-queen piece-four" },
    { symbol: "♝", className: "piece-bishop piece-five" },
    { symbol: "♞", className: "piece-knight piece-six" },
  ];

  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), 1700);
    return () => window.clearTimeout(timer);
  }, []);

  const enterArena = useCallback(() => {
    if (triggeredRef.current) return;
    triggeredRef.current = true;
    setLeaving(true);
    window.setTimeout(onPlay, 380);
  }, [onPlay]);

  useEffect(() => {
    if (ready && authResolved) {
      const autoTimer = window.setTimeout(enterArena, 650);
      return () => window.clearTimeout(autoTimer);
    }
    return undefined;
  }, [ready, authResolved, enterArena]);

  return (
    <main className={`splash-screen ${leaving ? "splash-leaving" : ""}`}>
      <div className="splash-ambient splash-ambient-one" />
      <div className="splash-ambient splash-ambient-two" />
      <div className="splash-ambient splash-ambient-three" />
      <div className="splash-grid" />
      <div className="splash-vignette" />

      <div className="splash-piece-field" aria-hidden="true">
        {chessPieces.map((piece, index) => (
          <span
            key={`${piece.className}-${index}`}
            className={`splash-floating-piece ${piece.className}`}
          >
            {piece.symbol}
          </span>
        ))}
      </div>

      <div className="splash-particles" aria-hidden="true">
        {particles.map((particle, index) => (
          <span
            key={index}
            className="splash-particle"
            style={{
              left: particle.left,
              top: particle.top,
              animationDelay: particle.delay,
              width: particle.size,
              height: particle.size,
            }}
          />
        ))}
      </div>

      <section className="splash-main">
        <div className="splash-emblem-wrap">
          <div className="splash-emblem-ring splash-ring-outer" />
          <div className="splash-emblem-ring splash-ring-inner" />
          <div className="splash-emblem">♔</div>
          <span className="splash-emblem-star">✦</span>
        </div>

        <p className="splash-kicker">
          <span className="splash-kicker-line" />
          THE ART OF STRATEGY
          <span className="splash-kicker-line" />
        </p>

        <h1 className="splash-title splash-title-stacked">
          CHESS
          <br />
          <span>MASTER</span>
        </h1>

        <p className="splash-tagline">
          Think ahead. Play with purpose.
        </p>

        <div className="splash-status">
          <span className={`splash-status-dot ${ready ? "status-ready" : ""}`} />
          <span>{ready ? "ARENA READY" : "PREPARING YOUR ARENA"}</span>
        </div>

        <div className={`splash-loader ${ready ? "loader-complete" : ""}`}>
          <span />
        </div>

        <button
          type="button"
          className={`splash-play ${ready ? "play-visible" : ""}`}
          onClick={enterArena}
          disabled={!ready || leaving}
        >
          <span className="splash-play-icon">♟</span>
          <span>{leaving ? "Entering the Arena..." : "Enter the Arena"}</span>
          <span className="splash-play-arrow">↗</span>
        </button>

        <p className="splash-microcopy">
          A WORLD OF STRATEGY AWAITS
        </p>
      </section>
    </main>
  );
}

// ============================================
// LIVE DASHBOARD BOARD
// ============================================
const PREVIEW_LINES = [
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O'],
  ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'],
  ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4'],
];

function LiveDashboardBoard({ onExplorePosition }) {
  const [lineIndex, setLineIndex] = useState(0);
  const [step, setStep] = useState(1);
  const [paused, setPaused] = useState(false);

  const line = PREVIEW_LINES[lineIndex];
  const game = new Chess();
  for (let i = 0; i < Math.min(step, line.length); i += 1) {
    game.move(line[i]);
  }
  const opening = detectOpening(game.history());

  useEffect(() => {
    if (paused) return undefined;
    const interval = setInterval(() => {
      setStep((current) => {
        if (current < PREVIEW_LINES[lineIndex].length) {
          return current + 1;
        }
        setLineIndex((idx) => (idx + 1) % PREVIEW_LINES.length);
        return 1;
      });
    }, 1800);

    return () => clearInterval(interval);
  }, [lineIndex, paused]);

  const stepPrev = () => {
    setPaused(true);
    setStep((s) => Math.max(1, s - 1));
  };

  const stepNext = () => {
    setPaused(true);
    if (step < line.length) {
      setStep((s) => s + 1);
    } else {
      setLineIndex((idx) => (idx + 1) % PREVIEW_LINES.length);
      setStep(1);
    }
  };

  return (
    <section className="preview-board-card preview-board-showcase">
      <div className="preview-showcase-board-col">
        <div className="preview-board-frame preview-board-frame-lg">
          <Chessboard
            options={{
              position: game.fen(),
              boardStyle: { borderRadius: '8px' },
              darkSquareStyle: { backgroundColor: '#b58863' },
              lightSquareStyle: { backgroundColor: '#f0d9b5' },
              allowDragging: false,
            }}
          />
        </div>
      </div>

      <div className="preview-showcase-info-col">
        <div className="preview-showcase-badges">
          <span className="cmd-kicker">LIVE MASTER LINE</span>
          <span className="preview-ply-pill">Ply {step} / {line.length}</span>
        </div>

        <h3 className="preview-opening-title">
          {opening ? `${opening.eco} · ${opening.name}` : 'Classic Opening Line'}
        </h3>

        <p className="preview-opening-moves">
          {line
            .slice(0, step)
            .map((san, idx) => (idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ${san}` : san))
            .join(' ')}
        </p>

        <div className="preview-step-controls">
          <button
            type="button"
            className="preview-ctrl-btn"
            onClick={stepPrev}
            disabled={step <= 1}
            aria-label="Previous move"
          >
            ← Prev
          </button>
          <button
            type="button"
            className="preview-ctrl-btn"
            onClick={() => setPaused((v) => !v)}
            aria-label={paused ? 'Play master line' : 'Pause master line'}
          >
            {paused ? '▶ Play' : '⏸ Pause'}
          </button>
          <button
            type="button"
            className="preview-ctrl-btn"
            onClick={stepNext}
            aria-label="Next move"
          >
            Next →
          </button>
        </div>

        <button
          type="button"
          className="preview-explore-btn preview-explore-lg"
          onClick={() => onExplorePosition(game.fen())}
        >
          Explore / Play This →
        </button>
      </div>
    </section>
  );
}

// ============================================
// CHESS.COM SIDEBAR
// ============================================

function ChessSidebar({ user, profile, activePage, onNavigate, onSignOut, mobileOpen, onCloseMobile }) {
  const name = getDisplayName(user);

  return (
    <>
      <div className={`sidebar-overlay ${mobileOpen ? "visible" : ""}`} onClick={onCloseMobile} />
      <aside className={`app-sidebar ${mobileOpen ? "mobile-open" : ""}`}>
        <div className="sidebar-brand">
          <span className="brand-piece">♟</span>
          <span>Chess Master</span>
        </div>

        <div className="sidebar-user">
          {profile?.avatarId ? (
            <AvatarSvg avatarId={profile.avatarId} size={38} />
          ) : (
            <div className="user-avatar">{getInitials(name) || "♟"}</div>
          )}
          <div className="sidebar-user-details">
            <div className="sidebar-user-name">{name}</div>
          </div>
        </div>

        <div className="sidebar-section-label">Menu</div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`sidebar-link ${activePage === item.id ? "active" : ""}`}
              onClick={() => {
                onNavigate(item.id);
                onCloseMobile();
              }}
            >
              <span className="sidebar-icon">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <button type="button" className="sidebar-link sidebar-signout" onClick={onSignOut}>
            <span className="sidebar-icon">↪</span>
            <span><span>{user?.isGuest ? 'Exit Guest Mode' : 'Sign Out'}</span></span>
          </button>
        </div>
      </aside>
    </>
  );
}

function NewGameModal({
  initialMode = 'bot',
  onClose,
  onPlayBot,
  onPlayLocal,
  onPlayFriend,
  onPlayCoach,
  defaultConfirmMove = false,
  onToggleConfirmMove,
}) {
  const [mode, setMode] = useState(initialMode);
  const [personaId, setPersonaId] = useState('club');
  const [colorChoice, setColorChoice] = useState('w');
  const [timeControl, setTimeControl] = useState('5+0');
  const [rated, setRated] = useState(true);
  const [confirmMove, setConfirmMove] = useState(defaultConfirmMove);

  const selectedPersona =
    BOT_PERSONAS.find((p) => p.id === personaId) || BOT_PERSONAS[1];
  const colorLabel =
    colorChoice === 'w' ? 'White' : colorChoice === 'b' ? 'Black' : 'Random';

  const handleConfirmToggle = (checked) => {
    setConfirmMove(checked);
    onToggleConfirmMove?.(checked);
  };

  return (
    <div
      className="game-modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className="game-modal game-modal-pro"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-game-title"
      >
        <header className="game-modal-header">
          <div>
            <p className="game-modal-kicker">CONFIGURE YOUR MATCH</p>
            <h2 id="new-game-title">New Game</h2>
            <p>Choose your mode, opponent strength, and time control.</p>
          </div>
          <button
            type="button"
            className="modal-close"
            aria-label="Close new game dialog"
            onClick={onClose}
          >
            ×
          </button>
        </header>

        <div className="game-mode-tabs game-mode-tabs-4" role="tablist" aria-label="Game mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'bot'}
            className={mode === 'bot' ? 'active' : ''}
            onClick={() => setMode('bot')}
          >
            🤖 <span>With Bot</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'local'}
            className={mode === 'local' ? 'active' : ''}
            onClick={() => setMode('local')}
          >
            ♟ <span>With Friend</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'online'}
            className={mode === 'online' ? 'active' : ''}
            onClick={() => setMode('online')}
          >
            🌐 <span>Online</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'coach'}
            className={mode === 'coach' ? 'active' : ''}
            onClick={() => setMode('coach')}
          >
            🎓 <span>With Coach</span>
          </button>
        </div>

        <div className="game-modal-content">
          {mode === 'bot' && (
            <>
              <span className="choice-label">Select Bot Persona</span>
              <div className="bot-persona-grid">
                {BOT_PERSONAS.map((bot) => (
                  <button
                    key={bot.id}
                    type="button"
                    className={`bot-persona-card ${personaId === bot.id ? 'selected' : ''}`}
                    onClick={() => setPersonaId(bot.id)}
                  >
                    <div className="bot-persona-top">
                      <span className="bot-persona-icon">{bot.icon}</span>
                      <span className="bot-elo-pill">{bot.elo} ELO</span>
                    </div>
                    <strong>{bot.name}</strong>
                    <small>{bot.tag}</small>
                  </button>
                ))}
              </div>

              <span className="choice-label" style={{ marginTop: 14 }}>Play as</span>
              <div className="color-choice-row">
                {COLOR_CHOICES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`choice-button ${colorChoice === c.id ? 'selected' : ''}`}
                    onClick={() => setColorChoice(c.id)}
                  >
                    {c.icon} {c.label}
                  </button>
                ))}
              </div>
            </>
          )}

          {mode === 'local' && (
            <section className="modal-mode-panel">
              <div className="modal-mode-intro">
                <span className="modal-option-icon">♟</span>
                <div>
                  <h3>Play with a Friend (Pass &amp; Play)</h3>
                  <p>Two players on one device with automatic board flip and match clocks.</p>
                </div>
              </div>
            </section>
          )}

          {mode === 'online' && (
            <section className="modal-mode-panel">
              <div className="modal-mode-intro">
                <span className="modal-option-icon">🌐</span>
                <div>
                  <h3>Play Online</h3>
                  <p>Create or join a live private room with real-time board sync and chat.</p>
                </div>
              </div>
            </section>
          )}

          {mode === 'coach' && (
            <section className="modal-mode-panel">
              <div className="modal-mode-intro">
                <span className="modal-option-icon">🎓</span>
                <div>
                  <h3>Play with Coach (Guided Learning)</h3>
                  <p>
                    Real-time blunder &amp; hanging-piece warnings, highlighted candidate squares,
                    opening principles, and instant Undo / Try Better Move hints.
                  </p>
                </div>
              </div>
            </section>
          )}

          {mode !== 'online' && (
            <>
              <section className="modal-time-panel">
                <span className="choice-label">Time Control</span>
                <div className="choice-row">
                  {TIME_CONTROLS.map((control) => (
                    <button
                      key={control.value}
                      type="button"
                      className={`choice-button ${timeControl === control.value ? 'selected' : ''}`}
                      onClick={() => setTimeControl(control.value)}
                    >
                      {control.label}
                    </button>
                  ))}
                </div>
              </section>

              {mode !== 'coach' && (
                <div className="modal-toggle-row">
                  <label className="modal-toggle-chip">
                    <input
                      type="checkbox"
                      checked={rated}
                      onChange={(e) => setRated(e.target.checked)}
                    />
                    <span>Rated Match (updates ELO)</span>
                  </label>
                  <label className="modal-toggle-chip">
                    <input
                      type="checkbox"
                      checked={confirmMove}
                      onChange={(e) => handleConfirmToggle(e.target.checked)}
                    />
                    <span>Confirm Move</span>
                  </label>
                </div>
              )}
            </>
          )}
        </div>

        <footer className="game-modal-footer">
          <button type="button" className="modal-secondary-button" onClick={onClose}>
            Cancel
          </button>
          {mode === 'bot' && (
            <button
              type="button"
              className="modal-primary-button"
              onClick={() =>
                onPlayBot({
                  difficulty: selectedPersona.id,
                  timeControl,
                  playerColor: colorChoice,
                  rated,
                })
              }
            >
              ♟ Play vs {selectedPersona.name} ({selectedPersona.elo}) · {colorLabel} →
            </button>
          )}
          {mode === 'local' && (
            <button
              type="button"
              className="modal-primary-button"
              onClick={() => onPlayLocal({ timeControl, rated })}
            >
              Play with Friend ({timeControl}) →
            </button>
          )}
          {mode === 'online' && (
            <button
              type="button"
              className="modal-primary-button"
              onClick={onPlayFriend}
            >
              Enter Online Room →
            </button>
          )}
          {mode === 'coach' && (
            <button
              type="button"
              className="modal-primary-button"
              onClick={() => onPlayCoach({ timeControl })}
            >
              🎓 Start Guided Coach Match →
            </button>
          )}
        </footer>
      </section>
    </div>
  );
}

function ChessDashboard({
  user,
  profile,
  onSignOut,
  onNavigate,
  onPlayBot,
  onPlayLocal,
  onPlayFriend,
  onPlayCoach,
  onEditOnboarding,
  defaultConfirmMove = false,
  onToggleConfirmMove,
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [modalInitialMode, setModalInitialMode] = useState('bot');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [recentMatches, setRecentMatches] = useState([]);
  const [matchesLoading, setMatchesLoading] = useState(false);
  const [streak] = useState(getAndTouchDailyStreak);
  const [puzzleProgress] = useState(getDailyPuzzleProgress);

  const name = getDisplayName(user);
  const elo = Number(profile?.elo ?? INITIAL_ELO);
  const wins = Number(profile?.wins || 0);
  const totalGames = Number(profile?.totalGamesPlayed || 0);
  const winRate = totalGames > 0 ? Math.round((wins / totalGames) * 100) : 0;
  const level = Math.max(1, Math.min(100, Number(profile?.level || totalGames || 1)));
  const xpInLevel = (totalGames * 25 + Number(profile?.puzzleXp || 0)) % 100;

  useEffect(() => {
    let active = true;
    if (!user?.uid || user?.isGuest) {
      return undefined;
    }

    async function fetchRecent() {
      setMatchesLoading(true);
      try {
        const q = query(
          collection(db, 'users', user.uid, 'matches'),
          orderBy('endedAt', 'desc'),
          limit(3)
        );
        const snap = await getDocs(q);
        if (active) {
          setRecentMatches(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        }
      } catch (err) {
        console.warn('Could not load recent matches:', err);
      } finally {
        if (active) setMatchesLoading(false);
      }
    }

    fetchRecent();
    return () => { active = false; };
  }, [user?.uid, user?.isGuest, totalGames]);

  const activeCoach = getCoachById(profile?.coachId || 'david');
  const skillLevel = profile?.skillLevel || 'basics';

  const coachRecommendation =
    skillLevel === 'beginner'
      ? {
          text: 'Start with Unit 1 Checkmates or play a relaxed Novice 600 match.',
          cta: 'Start Checkmates →',
          action: () => onNavigate('puzzles'),
        }
      : skillLevel === 'basics'
        ? {
            text: 'Practice Fork & Pin drills, then test your skills vs Novice 600.',
            cta: 'Fork & Pin Drills →',
            action: () => onNavigate('puzzles'),
          }
        : skillLevel === 'tactics'
          ? {
              text: 'Sharpen calculation with Puzzle Quest or challenge Club 1200.',
              cta: 'Play Club 1200 →',
              action: () => onPlayBot({ difficulty: 'club', timeControl: '5+0' }),
            }
          : {
              text: 'Warm up with rated 3+2 Blitz against Master 1800+ engines.',
              cta: 'Rated 3+2 vs Master →',
              action: () => onPlayBot({ difficulty: 'master', timeControl: '3+2', rated: true }),
            };

  return (
    <div className="app-shell">
      <ChessSidebar user={user} profile={profile} activePage="play" onNavigate={onNavigate} onSignOut={onSignOut} mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />

      <header className="mobile-topbar">
        <button type="button" className="mobile-menu-button" onClick={() => setMobileOpen(!mobileOpen)}>
          {mobileOpen ? "×" : "☰"}
        </button>
        <span className="mobile-brand">♟ Chess Master</span>
      </header>

      <main className="dashboard-main">
        <div className="dashboard-content cmd-dashboard cmd-workspace-grid">
          {/* MAIN CENTER COLUMN */}
          <div className="cmd-main-column">
            {/* COMPACT TOP GREETING + STATS BAR */}
            <header className="cmd-topbar">
              <div className="cmd-greeting">
                <p className="dashboard-eyebrow">PLAY HUB</p>
                <h1>Welcome back, {name}</h1>
              </div>

              <div className="cmd-metrics">
                <div className="cmd-metric-pill cmd-metric-gold">
                  <span className="cmd-metric-label">ELO</span>
                  <strong>{elo.toLocaleString()}</strong>
                </div>
                <div className="cmd-metric-pill">
                  <span className="cmd-metric-label">WIN RATE</span>
                  <strong>{winRate}%</strong>
                </div>
                <div className="cmd-metric-pill cmd-metric-streak">
                  <span className="cmd-metric-label">STREAK</span>
                  <strong>🔥 {streak}d</strong>
                </div>
                <div className="cmd-level-pill">
                  <div className="cmd-level-head">
                    <span>Lv. {level}</span>
                    <small>{xpInLevel}/100 XP</small>
                  </div>
                  <div className="cmd-level-track">
                    <div className="cmd-level-fill" style={{ width: `${xpInLevel}%` }} />
                  </div>
                </div>
              </div>
            </header>

            {/* HERO PLAY CARD + COMPACT COACH SUB-ROW */}
            <section className="cmd-hero-card">
              <div className="cmd-hero-top">
                <div className="cmd-hero-copy">
                  <span className="cmd-kicker">INSTANT MATCHMAKING</span>
                  <h2>Your next move starts here.</h2>
                </div>
                <button
                  type="button"
                  className="play-button cmd-primary-play"
                  onClick={() => setModalOpen(true)}
                >
                  <span className="play-button-icon">♟</span> Play New Game
                </button>
              </div>

              <div className="cmd-quick-grid cmd-quick-grid-4">
                <button
                  type="button"
                  className="cmd-quick-btn"
                  onClick={() => { setModalInitialMode('bot'); setModalOpen(true); }}
                >
                  <span className="cmd-quick-icon">🤖</span>
                  <span>
                    <strong>Play with Bot</strong>
                    <small>600 – 2200 ELO</small>
                  </span>
                </button>

                <button
                  type="button"
                  className="cmd-quick-btn"
                  onClick={() => { setModalInitialMode('local'); setModalOpen(true); }}
                >
                  <span className="cmd-quick-icon">♟</span>
                  <span>
                    <strong>Play with Friend</strong>
                    <small>Pass &amp; Play</small>
                  </span>
                </button>

                <button
                  type="button"
                  className="cmd-quick-btn cmd-quick-online"
                  onClick={onPlayFriend}
                >
                  <span className="cmd-quick-icon">🌐</span>
                  <span>
                    <strong>Play Online</strong>
                    <small>Live Private Room</small>
                  </span>
                </button>

                <button
                  type="button"
                  className="cmd-quick-btn cmd-quick-coach"
                  onClick={() => onPlayCoach({ timeControl: 'unlimited' })}
                >
                  <span className="cmd-quick-icon">🎓</span>
                  <span>
                    <strong>Play with Coach</strong>
                    <small>Live Blunder Hints</small>
                  </span>
                </button>
              </div>

              {/* MERGED COMPACT COACH RECOMMENDATION SUB-ROW */}
              <div className="cmd-coach-subrow">
                <CoachPortrait coachId={activeCoach.id} size={34} />
                <div className="cmd-coach-subcopy">
                  <strong>Coach {activeCoach.name}:</strong>{' '}
                  <span>{coachRecommendation.text}</span>
                </div>
                <button
                  type="button"
                  className="cmd-coach-subcta"
                  onClick={coachRecommendation.action}
                >
                  {coachRecommendation.cta}
                </button>
              </div>
            </section>

            {/* EXPANDED LIVE MASTER LINE SHOWCASE IN MAIN COLUMN */}
            <LiveDashboardBoard
              onExplorePosition={(fen) =>
                onPlayBot({ difficulty: 'club', timeControl: '10+0', initialFen: fen })
              }
            />

            {user?.isGuest && (
              <section className="guest-account-banner">
                <div className="guest-account-banner-content">
                  <strong>Make Chess Master your own.</strong>
                  <span>Create a free account to unlock puzzles, online matches, themes, your profile, and unlimited games.</span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('profile')}
                >
                  Unlock Features →
                </button>
              </section>
            )}
          </div>

          {/* DEDICATED RIGHT SIDE RAIL: PUZZLE QUEST PATH + RECENT MATCHES */}
          <aside className="cmd-right-rail" aria-label="Training and recent activity">
            <section className="cmd-puzzle-card">
              <div className="cmd-puzzle-head">
                <div>
                  <span className="cmd-kicker">ENDLESS TRAINING</span>
                  <h3>Puzzle Quest Path</h3>
                </div>
                <span className="cmd-puzzle-badge">
                  🧩 Lv {puzzleProgress.unlockedLevel}
                </span>
              </div>
              <p>
                {puzzleProgress.solved} puzzles solved · Endless verified tactics beyond Lv 12.
              </p>
              <div className="cmd-puzzle-track">
                <div
                  className="cmd-puzzle-fill"
                  style={{ width: `${Math.min(100, ((puzzleProgress.solved % 12) / 12) * 100 || (puzzleProgress.solved > 0 ? 100 : 12))}%` }}
                />
              </div>
              <button
                type="button"
                className="cmd-puzzle-cta"
                onClick={() => onNavigate('puzzles')}
              >
                Continue Training →
              </button>
            </section>

            <section className="cmd-recent-card">
              <div className="cmd-recent-head">
                <div>
                  <span className="cmd-kicker">MATCH HISTORY</span>
                  <h3>Recent Matches</h3>
                </div>
                {!user?.isGuest && (
                  <button
                    type="button"
                    className="cmd-link-btn"
                    onClick={() => onNavigate('profile')}
                  >
                    View all →
                  </button>
                )}
              </div>

              {user?.isGuest ? (
                <p className="cmd-empty-note">
                  Sign up to save match history and ELO progression.
                </p>
              ) : matchesLoading ? (
                <p className="cmd-empty-note">Loading recent matches…</p>
              ) : recentMatches.length === 0 ? (
                <p className="cmd-empty-note">
                  No completed matches yet. Launch a game to track results!
                </p>
              ) : (
                <ul className="cmd-match-list">
                  {recentMatches.slice(0, 3).map((m) => {
                    const delta =
                      typeof m.eloAfter === 'number' && typeof m.eloBefore === 'number'
                        ? m.eloAfter - m.eloBefore
                        : null;
                    return (
                      <li key={m.id} className="cmd-match-row">
                        <span className={`cmd-outcome-pill outcome-${m.outcome || 'draw'}`}>
                          {m.outcome === 'win' ? 'W' : m.outcome === 'loss' ? 'L' : 'D'}
                        </span>
                        <div className="cmd-match-info cmd-match-single-line">
                          <strong>vs {m.opponent || 'Opponent'}</strong>
                          <small>
                            · {Number(m.moves || 0)}m
                          </small>
                        </div>
                        {delta !== null && (
                          <span className={`cmd-elo-delta ${delta >= 0 ? 'pos' : 'neg'}`}>
                            {delta >= 0 ? `+${delta}` : delta}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </aside>
        </div>
      </main>

      {modalOpen && (
        <NewGameModal
          initialMode={modalInitialMode}
          onClose={() => setModalOpen(false)}
          onPlayBot={(opts) => { setModalOpen(false); onPlayBot(opts); }}
          onPlayLocal={(opts) => { setModalOpen(false); onPlayLocal(opts); }}
          onPlayFriend={() => { setModalOpen(false); onPlayFriend(); }}
          onPlayCoach={(opts) => { setModalOpen(false); onPlayCoach(opts); }}
          defaultConfirmMove={defaultConfirmMove}
          onToggleConfirmMove={onToggleConfirmMove}
        />
      )}
      <CoachDrawer
        coachId={profile?.coachId || 'david'}
        context="dashboard"
        onPlayWithCoach={() => onPlayCoach({ timeControl: 'unlimited' })}
        onEditCoach={user?.isGuest ? undefined : onEditOnboarding}
      />
    </div>
  );
}

// ============================================
// MAIN APP COMPONENT
// ============================================

export default function App() {
  const [stage, setStage] = useState('splash');
  const [activeExtraPage, setActiveExtraPage] = useState(null);

  const [onlineRoomId, setOnlineRoomId] = useState(
    () => new URLSearchParams(window.location.search).get('room')
  );

  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [authResolved, setAuthResolved] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [editingOnboarding, setEditingOnboarding] = useState(false);
  const [difficulty, setDifficulty] = useState('club');
  const [timeControl, setTimeControl] = useState('3+2');
  const [playerColor, setPlayerColor] = useState('w');
  const [ratedMatch, setRatedMatch] = useState(true);
  const [initialFen, setInitialFen] = useState(null);
  const [reviewPgn, setReviewPgn] = useState(null);
  const [pendingGame, setPendingGame] = useState(null);
  const [gameSettings, setGameSettings] = useState(() => {
    try { return { ...DEFAULT_GAME_SETTINGS, ...JSON.parse(localStorage.getItem('chessMaster_gameSettings') || '{}') }; } catch { return DEFAULT_GAME_SETTINGS; }
  });
  const [profileReturnStage, setProfileReturnStage] = useState('menu');
  const [authLoading, setAuthLoading] = useState(false);
  const [appError, setAppError] = useState('');

  // --- GUEST TRIAL STATES ---
  const [guestGamesPlayed, setGuestGamesPlayed] = useState(getSavedGuestGames);
  const [guestPrompt, setGuestPrompt] = useState(false);
  const guestCompletedMatches = useRef(new Set());

  const isGuest = user?.isGuest === true;
  const guestGamesRemaining = Math.max(0, GUEST_GAME_LIMIT - guestGamesPlayed);
  const guestLimitReached = isGuest && guestGamesPlayed >= GUEST_GAME_LIMIT;

  // --- PERSISTENT THEME STATES ---
  const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);

  const [siteTheme, setSiteTheme] = useState(() => {
    try {
      const saved = localStorage.getItem('chessMaster_siteTheme');
      return saved && SITE_THEMES[saved] ? saved : DEFAULT_SITE_THEME;
    } catch {
      return DEFAULT_SITE_THEME;
    }
  });

  const [selectedPieces, setSelectedPieces] = useState(() => {
    try {
      const saved = localStorage.getItem("chessMaster_pieceTheme");
      return ["Classic", "Neo", "Woodcut", "Minimal", "Glass", "Royal Gold"].includes(saved)
        ? saved
        : "Classic";
    } catch {
      return "Classic";
    }
  });

  const [selectedBoard, setSelectedBoard] = useState(() => {
    try {
      const saved = localStorage.getItem("chessMaster_boardTheme");
      return [
        "Sage",
        "Brown",
        "Ocean",
        "Purple",
        "Obsidian Gold",
        "Emerald",
        "Midnight Slate",
        "Marble",
        "Tournament Green",
        "Coral",
      ].includes(saved)
        ? saved
        : "Sage";
    } catch {
      return "Sage";
    }
  });

  useEffect(() => {
    const resolved = SITE_THEMES[siteTheme] ? siteTheme : DEFAULT_SITE_THEME;
    document.documentElement.setAttribute('data-site-theme', resolved);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', SITE_THEMES[resolved].themeColor);
    }
    try {
      localStorage.setItem('chessMaster_siteTheme', resolved);
    } catch {
      // Ignore storage errors.
    }
    if (user?.uid && !user?.isGuest) {
      setDoc(doc(db, 'users', user.uid), { siteTheme: resolved }, { merge: true }).catch(() => {});
    }
  }, [siteTheme, user?.uid, user?.isGuest]);

  useEffect(() => {
    try {
      localStorage.setItem("chessMaster_pieceTheme", selectedPieces);
      localStorage.setItem("chessMaster_boardTheme", selectedBoard);
    } catch (error) {
      console.warn("Could not save chess themes:", error);
    }
  }, [selectedPieces, selectedBoard]);

  useEffect(() => {
    setAudioSettings({
      volume: gameSettings.volume,
      muted: Boolean(gameSettings.muted),
      vibration: Boolean(gameSettings.vibration),
    });
    try { localStorage.setItem('chessMaster_gameSettings', JSON.stringify(gameSettings)); } catch (error) { console.warn('Could not save settings locally:', error); }
    if (user?.uid && !user?.isGuest) {
      setDoc(doc(db, 'users', user.uid), { settings: gameSettings }, { merge: true }).catch((error) => console.warn('Could not sync settings:', error));
    }
  }, [gameSettings, user?.uid, user?.isGuest]);

  const recordedMatches = useRef(new Set());

  // ============================================
  // GUEST MODE — PHASE 4 (FIREBASE ANONYMOUS AUTH)
  // ============================================

  const handleGuestContinue = useCallback(async (firebaseUser) => {
    if (!firebaseUser?.uid || !firebaseUser.isAnonymous) {
      throw new Error('Invalid Firebase guest identity.');
    }

    const guestUser = {
      uid: firebaseUser.uid,
      name: 'Guest Player',
      email: '',
      isGuest: true,
      isAnonymous: true,
    };

    setUser(guestUser);

    setProfile({
      ...initialStats,
      uid: firebaseUser.uid,
      name: 'Guest Player',
      email: '',
      isGuest: true,
      isAnonymous: true,
    });

    setAppError('');
    setGuestPrompt(false);
    setOnlineRoomId(null);
    setActiveExtraPage(null);
    setStage('menu');
  }, []);

  const handleLogin = useCallback(async (signedInUser) => {
    setAuthLoading(true);
    setAppError('');

    try {
      const userRef = doc(db, 'users', signedInUser.uid);
      const snapshot = await getDoc(userRef);

      let data;

      if (snapshot.exists()) {
        data = snapshot.data();
        if (!data.name && signedInUser.displayName) {
          await setDoc(userRef, { name: signedInUser.displayName }, { merge: true });
          data = { ...data, name: signedInUser.displayName };
        }
      } else {
        data = {
          name: signedInUser.displayName || signedInUser.name || 'Chess Player',
          email: signedInUser.email || '',
          ...initialStats,
          joinedAt: serverTimestamp(),
        };
        await setDoc(userRef, data, { merge: true });
      }

      let localOnb = {};
      try {
        localOnb = JSON.parse(
          localStorage.getItem(`chessMaster_onboarding_${signedInUser.uid}`) || '{}'
        );
      } catch {
        localOnb = {};
      }

      const resolvedProfile = {
        ...initialStats,
        ...localOnb,
        ...data,
        uid: signedInUser.uid,
        email: signedInUser.email || data.email || '',
        name: (data.name || localOnb.name || signedInUser.displayName || signedInUser.name || 'Chess Player').trim(),
        onboardingCompleted: Boolean(data.onboardingCompleted || localOnb.onboardingCompleted),
      };

      setUser({
        uid: signedInUser.uid,
        email: resolvedProfile.email,
        name: resolvedProfile.name,
        isGuest: false,
      });

      setProfile({
        ...resolvedProfile,
        isGuest: false,
      });
      if (!resolvedProfile.onboardingCompleted) {
        setEditingOnboarding(false);
        setShowOnboarding(true);
      }
      if (data.settings && typeof data.settings === 'object') {
        setGameSettings((current) => ({ ...current, ...data.settings }));
      }
      if (data.siteTheme && SITE_THEMES[data.siteTheme]) {
        setSiteTheme(data.siteTheme);
      }

      setGuestPrompt(false);
      setGuestGamesPlayed(0);
      try { localStorage.removeItem(GUEST_STORAGE_KEY); } catch { /* ignore */ }
      guestCompletedMatches.current.clear();
      setActiveExtraPage(null);

      const inviteRoomId = new URLSearchParams(window.location.search).get('room');
      setOnlineRoomId(inviteRoomId);
      setPendingGame(null);
      setReviewPgn(null);
      setInitialFen(null);
      setStage((current) => (current === 'splash' ? 'splash' : 'menu'));
    } catch (error) {
      console.error('Could not load the Firestore user profile:', error);
      setAppError('We could not load your profile. Check your connection and Firestore rules.');
      setStage('auth');
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (!firebaseUser) {
        setAuthResolved(true);
        return;
      }
      if (firebaseUser.isAnonymous) {
        setUser((current) =>
          current?.uid === firebaseUser.uid
            ? current
            : {
                uid: firebaseUser.uid,
                name: 'Guest Player',
                email: '',
                isGuest: true,
                isAnonymous: true,
              }
        );
        setProfile((current) =>
          current?.uid === firebaseUser.uid
            ? current
            : {
                ...initialStats,
                uid: firebaseUser.uid,
                name: 'Guest Player',
                email: '',
                isGuest: true,
                isAnonymous: true,
              }
        );
        setAuthResolved(true);
      } else {
        setUser((current) => {
          if (current?.uid === firebaseUser.uid && !current.isGuest) return current;
          handleLogin({
            uid: firebaseUser.uid,
            email: firebaseUser.email || '',
            displayName: firebaseUser.displayName || '',
          });
          return current;
        });
        setAuthResolved(true);
      }
    });
    return () => unsubscribe();
  }, [handleLogin]);

  const handleAwardXP = useCallback(
    (xp, puzzlesSolvedCount) => {
      if (!xp || !user?.uid || user?.isGuest) return;
      const updatePayload = { puzzleXp: increment(xp) };
      if (typeof puzzlesSolvedCount === 'number') {
        updatePayload.puzzlesSolved = puzzlesSolvedCount;
      }
      setDoc(doc(db, 'users', user.uid), updatePayload, { merge: true }).catch((error) =>
        console.warn('Could not save puzzle XP:', error)
      );
    },
    [user]
  );

  const handleSaveRushBest = useCallback(
    (bestScore) => {
      if (!bestScore || !user?.uid || user?.isGuest) return;
      setProfile((prev) =>
        prev ? { ...prev, puzzleRushBest: Math.max(Number(prev.puzzleRushBest || 0), bestScore) } : prev
      );
      setDoc(
        doc(db, 'users', user.uid),
        { puzzleRushBest: bestScore },
        { merge: true }
      ).catch((error) => console.warn('Could not save Puzzle Rush best:', error));
    },
    [user]
  );

  const handleToggleMute = useCallback(() => {
    setGameSettings((prev) => ({ ...prev, muted: !prev.muted }));
  }, []);

  const handleProfileUpdate = useCallback((patch) => {
    setUser((prev) => (prev ? { ...prev, ...patch } : prev));
    setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const handleOpenOnboardingEditor = useCallback(() => {
    setEditingOnboarding(true);
    setShowOnboarding(true);
  }, []);

  const handleOnboardingComplete = useCallback(
    (payload) => {
      handleProfileUpdate(payload);
      setShowOnboarding(false);
      setEditingOnboarding(false);
    },
    [handleProfileUpdate]
  );

  const handleReviewMatch = useCallback((match) => {
    if (!match?.pgn) return;
    setReviewPgn(match.pgn);
    setInitialFen(null);
    setDifficulty(match.difficulty || 'club');
    setTimeControl('unlimited');
    setPlayerColor(match.playerColor === 'b' ? 'b' : 'w');
    setRatedMatch(false);
    setStage('local');
  }, []);

  const recordGame = useCallback(async (result) => {
    if (!user?.uid || !result?.matchId || recordedMatches.current.has(result.matchId)) return;
    recordedMatches.current.add(result.matchId);

    try {
      const userRef = doc(db, 'users', user.uid);
      const matchRef = doc(collection(db, 'users', user.uid, 'matches'), result.matchId);

      await runTransaction(db, async (transaction) => {
        const userSnapshot = await transaction.get(userRef);
        const current = { ...initialStats, ...(userSnapshot.exists() ? userSnapshot.data() : {}) };
        const currentElo = Number(current.elo) || INITIAL_ELO;
        let opponentElo = 1200;
        
        if (result.mode === 'bot') {
          opponentElo = BOT_RATINGS[result.difficulty] || 1400;
        } else if (result.opponentElo) {
          opponentElo = result.opponentElo;
        }

        const actualScore = result.outcome === 'win' ? 1 : result.outcome === 'draw' ? 0.5 : 0;
        const newElo = result.rated === false ? currentElo : calculateElo(currentElo, opponentElo, actualScore);

        const nextTotal = Number(current.totalGamesPlayed || 0) + 1;
        const next = {
          wins: Number(current.wins || 0) + (result.outcome === 'win' ? 1 : 0),
          losses: Number(current.losses || 0) + (result.outcome === 'loss' ? 1 : 0),
          draws: Number(current.draws || 0) + (result.outcome === 'draw' ? 1 : 0),
          totalGamesPlayed: nextTotal,
          level: Math.max(1, Math.min(100, nextTotal)),
          elo: newElo,
          bestElo: Math.max(Number(current.bestElo || currentElo), newElo),
        };

        transaction.set(userRef, { ...next, name: current.name || user.name, email: user.email || current.email || '' }, { merge: true });
        transaction.set(matchRef, {
          matchId: result.matchId, mode: result.mode || 'bot', difficulty: result.difficulty || null,
          playerColor: result.playerColor || 'w',
          outcome: result.outcome, result: result.label,
          opponent: result.opponent || (result.mode === 'local' ? 'Local player' : 'Chess Bot'),
          pgn: result.pgn || '', moves: result.moves || 0,
          eloBefore: currentElo, eloAfter: newElo, endedAt: serverTimestamp(),
        });
      });

      const refreshed = await getDoc(userRef);
      if (refreshed.exists()) {
        setProfile((old) => ({ ...old, ...refreshed.data(), uid: user.uid, email: user.email, name: refreshed.data().name || user.name }));
      }
    } catch (error) {
      recordedMatches.current.delete(result.matchId);
      console.error('Could not save match result:', error);
      setAppError('The match finished, but its result could not be saved. Check your Firestore rules.');
    }
  }, [user]);

  // ============================================
  // GUEST GAME TRACKING
  // ============================================

  const handleGameEnd = useCallback((result) => {
    if (isGuest) {
      if (!result?.matchId) {
        console.warn('Guest match completed without a match ID.');
        return;
      }

      if (guestCompletedMatches.current.has(result.matchId)) {
        return;
      }

      guestCompletedMatches.current.add(result.matchId);

      const next = Math.min(
        GUEST_GAME_LIMIT,
        guestGamesPlayed + 1
      );

      setGuestGamesPlayed(next);

      try {
        localStorage.setItem(GUEST_STORAGE_KEY, String(next));
      } catch (error) {
        console.error('Could not save guest game count:', error);
      }

      if (next >= GUEST_GAME_LIMIT) {
        setGuestPrompt(true);
      }

      return;
    }

    recordGame(result);
  }, [isGuest, guestGamesPlayed, recordGame]);

  const handleSignOut = async () => {
    try { await signOut(auth); } catch (error) { console.error('Sign-out failed:', error); }
    setGuestGamesPlayed(0);
    try { localStorage.removeItem(GUEST_STORAGE_KEY); } catch { /* ignore */ }
    setShowOnboarding(false);
    setEditingOnboarding(false);
    setPendingGame(null);
    setReviewPgn(null);
    setInitialFen(null);
    setUser(null); setProfile(null); setOnlineRoomId(null); setActiveExtraPage(null); setStage('auth');
  };

  // ============================================
  // ACCOUNT FEATURE ACCESS CONTROL
  // ============================================

  const requireAccount = useCallback((featureName = 'this feature') => {
    if (isGuest) {
      console.info(`Account required to access ${featureName}.`);
      setGuestPrompt(true);
      return false;
    }
    return true;
  }, [isGuest]);

  const handleSidebarNavigate = (page) => {
    if (page === 'play') {
      setStage('menu');
      setActiveExtraPage(null);
      return;
    }

    if (!requireAccount(page)) return;

    if (page === 'themes') {
      setStage('menu');
      setActiveExtraPage(null);
      setIsThemeModalOpen(true);
      return;
    }

    if (page === 'profile') {
      setProfileReturnStage('menu');
      setStage('profile');
      setActiveExtraPage(null);
    } else if (page === 'settings') {
      setStage('settings');
      setActiveExtraPage(null);
    } else {
      setActiveExtraPage(page);
    }
  };

  const startBotGame = ({
    difficulty: diff = 'club',
    timeControl: time = '3+2',
    playerColor: chosenColor = 'w',
    rated = true,
    initialFen: fen = null,
  }) => {
    if (isGuest && guestGamesPlayed >= GUEST_GAME_LIMIT) {
      setGuestPrompt(true);
      return;
    }

    const resolvedColor =
      chosenColor === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : chosenColor;

    setDifficulty(diff);
    setTimeControl(time);
    setPlayerColor(resolvedColor);
    setRatedMatch(rated);
    setInitialFen(fen);
    setReviewPgn(null);
    setPendingGame({
      mode: 'bot',
      difficulty: diff,
      timeControl: time,
      playerColor: resolvedColor,
      rated,
      initialFen: fen,
    });
    setStage('launch');
  };

  const startLocalGame = ({ timeControl: time = '5+0', rated = true, initialFen: fen = null }) => {
    if (isGuest && guestGamesPlayed >= GUEST_GAME_LIMIT) {
      setGuestPrompt(true);
      return;
    }

    setTimeControl(time);
    setPlayerColor('w');
    setRatedMatch(rated);
    setInitialFen(fen);
    setReviewPgn(null);
    setPendingGame({ mode: 'local', timeControl: time, rated, initialFen: fen });
    setStage('launch');
  };

  const startCoachGame = ({ timeControl: time = 'unlimited' } = {}) => {
    setDifficulty('novice');
    setTimeControl(time);
    setPlayerColor('w');
    setRatedMatch(false);
    setInitialFen(null);
    setReviewPgn(null);
    setPendingGame({ mode: 'coach', difficulty: 'novice', timeControl: time, rated: false });
    setStage('launch');
  };

  const openOnlineGame = () => {
    if (!requireAccount('online multiplayer')) return;

    const urlRoomId = new URLSearchParams(window.location.search).get('room');
    setOnlineRoomId(urlRoomId);
    setPendingGame({ mode: 'online', roomId: urlRoomId || null });
    setStage('launch');
  };

  const leaveOnlineGame = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    window.history.replaceState({}, '', url);
    setOnlineRoomId(null);
    setStage('menu');
  };

  const renderGuestFeatureGate = () => (
    <>
      <ChessDashboard
        user={user}
        profile={profile}
        onSignOut={handleSignOut}
        onNavigate={handleSidebarNavigate}
        onPlayBot={startBotGame}
        onPlayLocal={startLocalGame}
        onPlayFriend={openOnlineGame}
        onPlayCoach={startCoachGame}
        onEditOnboarding={handleOpenOnboardingEditor}
        defaultConfirmMove={Boolean(gameSettings.confirmMove)}
        onToggleConfirmMove={(val) => setGameSettings((prev) => ({ ...prev, confirmMove: val }))}
      />

      {showOnboarding && !isGuest && (
        <Suspense fallback={null}>
          <OnboardingModal
            isOpen={showOnboarding}
            user={user}
            profile={profile}
            isEditing={editingOnboarding}
            onClose={() => setShowOnboarding(false)}
            onComplete={handleOnboardingComplete}
          />
        </Suspense>
      )}

      <GuestUpgradeModal
        gamesPlayed={guestGamesPlayed}
        onSignUp={() => {
          setGuestPrompt(false);
          setStage('auth');
        }}
        onClose={() => {
          setGuestPrompt(false);
          setStage('menu');
          setActiveExtraPage(null);
        }}
      />
    </>
  );

  // ============================================
  // ROUTING
  // ============================================

  if (stage === 'splash') {
    return (
      <SplashScreen
        authResolved={authResolved}
        onPlay={() => {
          setPendingGame(null);
          setReviewPgn(null);
          setInitialFen(null);
          setStage(user ? 'menu' : 'auth');
        }}
      />
    );
  }

  if (stage === 'auth') {
    return (
      <Suspense fallback={<RouteLoader />}>
        <Login
          onLogin={handleLogin}
          onGuestContinue={handleGuestContinue}
          authLoading={authLoading}
          appError={appError}
        />
      </Suspense>
    );
  }

  if (stage === 'launch' && pendingGame) {
    const modeLabel =
      pendingGame.mode === 'bot'
        ? `${pendingGame.difficulty[0].toUpperCase()}${pendingGame.difficulty.slice(1)} Bot`
        : pendingGame.mode === 'coach'
          ? 'Play with Coach'
          : pendingGame.mode === 'local'
            ? 'Play with Friend'
            : 'Play Online';
    const timeDisplay = pendingGame.mode === 'online'
      ? 'Live Match'
      : pendingGame.timeControl === 'unlimited'
        ? 'Unlimited'
        : String(pendingGame.timeControl).includes('+')
          ? `${pendingGame.timeControl} min`
          : `${pendingGame.timeControl} minutes`;
    return (
      <main className="arena-launch-screen">
        <div className="arena-launch-glow" />
        <button type="button" className="arena-launch-back" onClick={() => { setPendingGame(null); setStage('menu'); }}>← Back to dashboard</button>
        <section className="arena-launch-card">
          <div className="arena-launch-emblem">♔</div>
          <p className="dashboard-eyebrow">Match configured</p>
          <h1>Enter the Arena</h1>
          <p className="arena-launch-subtitle">Your board is ready. Take a breath, focus, and make your first move count.</p>
          <div className="arena-launch-details"><span><small>MODE</small><strong>{modeLabel}</strong></span><span><small>TIME CONTROL</small><strong>{timeDisplay}</strong></span></div>
          <button type="button" className="arena-launch-enter" onClick={() => { const next = pendingGame; setPendingGame(null); if (next.mode === 'online') { setOnlineRoomId(next.roomId || null); setStage('online'); } else { setDifficulty(next.difficulty || 'medium'); setTimeControl(next.timeControl || '5'); setInitialFen(next.initialFen || null); setStage(next.mode); } }}>♟ Enter the Arena <span>→</span></button>
        </section>
      </main>
    );
  }

  if (
    isGuest &&
    (
      stage === 'profile' ||
      stage === 'online' ||
      stage === 'settings' ||
      activeExtraPage === 'puzzles' ||
      activeExtraPage === 'leaderboard'
    )
  ) {
    return renderGuestFeatureGate();
  }

  if (stage === 'settings') {
    return (
      <Suspense fallback={<RouteLoader />}>
        <Settings
          onBack={() => setStage('menu')}
          settings={gameSettings}
          onSettingsChange={setGameSettings}
          onResetDefaults={() => {
            setGameSettings(DEFAULT_GAME_SETTINGS);
          }}
          onClearPuzzleProgress={() => {
            try {
              localStorage.removeItem('chessMaster_puzzleProgress_v2');
              localStorage.removeItem('chessMaster_dailyPuzzlesSolved');
            } catch {
              // Ignore storage errors.
            }
          }}
          onEditOnboarding={handleOpenOnboardingEditor}
          onSignOut={handleSignOut}
        />
        {showOnboarding && (
          <OnboardingModal
            isOpen={showOnboarding}
            user={user}
            profile={profile}
            isEditing={editingOnboarding}
            onClose={() => setShowOnboarding(false)}
            onComplete={handleOnboardingComplete}
          />
        )}
      </Suspense>
    );
  }

  if (stage === 'profile') {
    return (
      <Suspense fallback={<RouteLoader />}>
        <Profile
          user={user}
          profile={profile}
          onBack={() => setStage(profileReturnStage)}
          onProfileUpdate={handleProfileUpdate}
          onEditOnboarding={handleOpenOnboardingEditor}
          onReviewMatch={handleReviewMatch}
        />
        {showOnboarding && (
          <OnboardingModal
            isOpen={showOnboarding}
            user={user}
            profile={profile}
            isEditing={editingOnboarding}
            onClose={() => setShowOnboarding(false)}
            onComplete={handleOnboardingComplete}
          />
        )}
      </Suspense>
    );
  }

  if (activeExtraPage === "leaderboard") {
    return (
      <Suspense fallback={<RouteLoader />}>
        <Leaderboard currentUser={user} onBack={() => setActiveExtraPage(null)} />
      </Suspense>
    );
  }

  if (activeExtraPage === "puzzles") {
    return (
      <Suspense fallback={<RouteLoader />}>
        <Puzzles
          onBack={() => setActiveExtraPage(null)}
          onAwardXP={handleAwardXP}
          rushBest={Number(profile?.puzzleRushBest || 0)}
          onSaveRushBest={handleSaveRushBest}
          selectedPieces={selectedPieces}
          selectedBoard={selectedBoard}
        />
      </Suspense>
    );
  }

  if (stage === 'bot' || stage === 'local' || stage === 'coach') {
    return (
      <Suspense fallback={<RouteLoader />}>
        <ChessGame
          mode={stage}
          difficulty={difficulty}
          playerColor={playerColor}
          rated={ratedMatch}
          user={profile}
          coachId={profile?.coachId || 'david'}
          timeControl={timeControl}
          initialFen={initialFen}
          reviewPgn={reviewPgn}
          level={Math.max(1, Math.min(100, Number(profile?.totalGamesPlayed || 0)))}
          onBack={() => { setInitialFen(null); setReviewPgn(null); setStage('menu'); }}
          onGameEnd={handleGameEnd}
          onToggleMute={handleToggleMute}
          selectedPieces={selectedPieces}
          selectedBoard={selectedBoard}
          settings={gameSettings}
        />

        {guestPrompt && isGuest && (
          <GuestUpgradeModal
            gamesPlayed={guestGamesPlayed}
            onSignUp={() => {
              setGuestPrompt(false);
              setStage('auth');
            }}
            onClose={() => {
              if (!guestLimitReached) {
                setGuestPrompt(false);
              }
            }}
          />
        )}
      </Suspense>
    );
  }

  if (stage === 'online') {
    return (
      <Suspense fallback={<RouteLoader />}>
        <OnlineGame
          roomId={onlineRoomId}
          user={profile}
          onRoomCreated={(id) => setOnlineRoomId(id)}
          onBack={leaveOnlineGame}
          onGameEnd={handleGameEnd}
          selectedPieces={selectedPieces}
          selectedBoard={selectedBoard}
          settings={gameSettings}
        />
      </Suspense>
    );
  }

  return (
    <>
      <ChessDashboard
        user={user}
        profile={profile}
        onSignOut={handleSignOut}
        onNavigate={handleSidebarNavigate}
        onPlayBot={startBotGame}
        onPlayLocal={startLocalGame}
        onPlayFriend={openOnlineGame}
        onPlayCoach={startCoachGame}
        onEditOnboarding={handleOpenOnboardingEditor}
        defaultConfirmMove={Boolean(gameSettings.confirmMove)}
        onToggleConfirmMove={(val) => setGameSettings((prev) => ({ ...prev, confirmMove: val }))}
      />

      {showOnboarding && !isGuest && (
        <Suspense fallback={null}>
          <OnboardingModal
            isOpen={showOnboarding}
            user={user}
            profile={profile}
            isEditing={editingOnboarding}
            onClose={() => setShowOnboarding(false)}
            onComplete={handleOnboardingComplete}
          />
        </Suspense>
      )}

      {isGuest && (
        <div className="guest-trial-indicator">
          <span className="guest-trial-dot" />
          Guest Trial: {guestGamesPlayed}/{GUEST_GAME_LIMIT} games used <strong>{guestGamesRemaining} remaining</strong>
        </div>
      )}

      {guestPrompt && isGuest && (
        <GuestUpgradeModal
          gamesPlayed={guestGamesPlayed}
          onSignUp={() => {
            setGuestPrompt(false);
            setStage('auth');
          }}
          onClose={() => {
            if (!guestLimitReached) {
              setGuestPrompt(false);
            }
          }}
        />
      )}

      {isThemeModalOpen && (
        <Suspense fallback={null}>
          <ThemeModal
            isOpen={isThemeModalOpen}
            onClose={() => setIsThemeModalOpen(false)}
            currentSiteTheme={siteTheme}
            setSiteTheme={setSiteTheme}
            currentPieces={selectedPieces}
            currentBoard={selectedBoard}
            setPieces={setSelectedPieces}
            setBoard={setSelectedBoard}
            showCoordinates={gameSettings.showCoordinates !== false}
            onToggleCoordinates={(val) => setGameSettings((prev) => ({ ...prev, showCoordinates: val }))}
          />
        </Suspense>
      )}
    </>
  );
}

function GuestUpgradeModal({ gamesPlayed, onSignUp, onClose }) {
  const remaining = Math.max(0, GUEST_GAME_LIMIT - gamesPlayed);
  const limitReached = remaining === 0;

  return (
    <div className="guest-upgrade-backdrop">
      <section
        className="guest-upgrade-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="guest-upgrade-title"
      >
        {!limitReached && (
          <button
            type="button"
            className="guest-upgrade-close"
            onClick={onClose}
            aria-label="Close"
          >
            ×
          </button>
        )}

        <div className="guest-upgrade-icon">
          {limitReached ? '♔' : '♟'}
        </div>

        <p className="guest-upgrade-kicker">
          CHESS MASTER MEMBERSHIP
        </p>

        <h2 id="guest-upgrade-title">
          {limitReached
            ? 'Your free games are complete!'
            : 'Enjoying your guest experience?'}
        </h2>

        <p className="guest-upgrade-description">
          {limitReached
            ? 'You have completed all 3 free guest games. Create an account or log in to continue your chess journey.'
            : `You have ${remaining} free ${remaining === 1 ? 'game' : 'games'} remaining. Create an account to unlock your complete chess experience.`}
        </p>

        <div className="guest-upgrade-progress">
          <div className="guest-upgrade-progress-label">
            <span>Free games used</span>
            <strong>{gamesPlayed}/{GUEST_GAME_LIMIT}</strong>
          </div>

          <div className="guest-upgrade-progress-track">
            <div
              className="guest-upgrade-progress-fill"
              style={{
                width: `${(gamesPlayed / GUEST_GAME_LIMIT) * 100}%`
              }}
            />
          </div>
        </div>

        <button
          type="button"
          className="guest-upgrade-primary"
          onClick={onSignUp}
        >
          Create Account / Log In <span>→</span>
        </button>

        {!limitReached && (
          <button
            type="button"
            className="guest-upgrade-secondary"
            onClick={onClose}
          >
            Continue Playing
          </button>
        )}

        <p className="guest-upgrade-note">
          Your chess journey deserves a permanent home.
        </p>
      </section>
    </div>
  );
}