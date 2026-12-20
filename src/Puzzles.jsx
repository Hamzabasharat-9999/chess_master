import { useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import { Chessboard } from 'react-chessboard';
import { PIECE_THEMES, BOARD_THEMES } from './themes';
import { playChessSound } from './audioEngine';
import { buildUnitsUpTo, getPuzzleByGlobalIndex } from './endlessPuzzles';
import './Puzzles.css';

const STORAGE_KEY = 'chessMaster_puzzleProgress_v2';
const RUSH_BEST_KEY = 'chessMaster_puzzleRushBest';

function loadRushBest(initialBest = 0) {
  try {
    const saved = Number(localStorage.getItem(RUSH_BEST_KEY) || 0);
    return Math.max(saved, Number(initialBest || 0));
  } catch {
    return Number(initialBest || 0);
  }
}

function formatRushTime(sec) {
  const safe = Math.max(0, Math.floor(sec));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

function loadProgress() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return {
      unlockedIndex: Math.max(0, Number(raw.unlockedIndex || 0)),
      stars: raw.stars && typeof raw.stars === 'object' ? raw.stars : {},
      xp: Number(raw.xp || 0),
      streak: Number(raw.streak || 0),
    };
  } catch {
    return { unlockedIndex: 0, stars: {}, xp: 0, streak: 0 };
  }
}

function saveProgress(next) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    const today = new Date().toISOString().slice(0, 10);
    localStorage.setItem(
      'chessMaster_dailyPuzzlesSolved',
      JSON.stringify({ date: today, solvedIds: Object.keys(next.stars || {}) })
    );
  } catch {
    // Ignore storage errors.
  }
}

export default function Puzzles({
  onBack,
  onAwardXP,
  rushBest: rushBestProp = 0,
  onSaveRushBest,
  selectedPieces = 'Classic',
  selectedBoard = 'Sage',
}) {
  const [modeTab, setModeTab] = useState('path'); // 'path' | 'rush'
  const [progress, setProgress] = useState(loadProgress);
  const [activeIndex, setActiveIndex] = useState(null);
  const [boardGame, setBoardGame] = useState(null);
  const [selectedSquare, setSelectedSquare] = useState(null);
  const [hearts, setHearts] = useState(3);
  const [combo, setCombo] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [shake, setShake] = useState(false);

  // Puzzle Rush (3-Min / 3-Strike) state
  const [rushBest, setRushBest] = useState(() => loadRushBest(rushBestProp));
  const [rushState, setRushState] = useState('idle'); // 'idle' | 'playing' | 'over'
  const [rushSeconds, setRushSeconds] = useState(180);
  const [rushStrikes, setRushStrikes] = useState(0);
  const [rushScore, setRushScore] = useState(0);
  const [rushPuzzleIdx, setRushPuzzleIdx] = useState(0);
  const [rushGame, setRushGame] = useState(null);
  const [rushSelectedSq, setRushSelectedSq] = useState(null);
  const [rushFlash, setRushFlash] = useState('');

  const rushLevel = useMemo(
    () => (rushState === 'playing' ? getPuzzleByGlobalIndex(rushPuzzleIdx) : null),
    [rushState, rushPuzzleIdx]
  );

  useEffect(() => {
    if (rushState !== 'playing') return undefined;
    const timer = window.setInterval(() => {
      setRushSeconds((prev) => {
        if (prev <= 1) {
          setRushState('over');
          playChessSound('draw');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [rushState]);

  const startPuzzleRush = () => {
    const startIdx = Math.floor(Math.random() * 6);
    const first = getPuzzleByGlobalIndex(startIdx);
    setRushPuzzleIdx(startIdx);
    setRushGame(new Chess(first.fen));
    setRushSelectedSq(null);
    setRushScore(0);
    setRushStrikes(0);
    setRushSeconds(180);
    setRushFlash('');
    setRushState('playing');
  };

  const commitRushBest = (score) => {
    if (score > rushBest) {
      setRushBest(score);
      try {
        localStorage.setItem(RUSH_BEST_KEY, String(score));
      } catch {
        // Ignore storage errors.
      }
      onSaveRushBest?.(score);
    }
  };

  const tryRushMove = (from, to) => {
    if (rushState !== 'playing' || !rushGame || !rushLevel) return false;
    const next = new Chess(rushGame.fen());
    let move;
    try {
      move = next.move({ from, to, promotion: 'q' });
    } catch {
      return false;
    }
    if (!move) return false;

    const uci = `${move.from}${move.to}${move.promotion || ''}`;
    const expected = rushLevel.solution[0];
    const isCorrect =
      uci === expected ||
      uci.slice(0, 4) === expected.slice(0, 4) ||
      (rushLevel.acceptAnyMate && next.isCheckmate());

    if (isCorrect) {
      playChessSound('win');
      const nextScore = rushScore + 1;
      setRushScore(nextScore);
      commitRushBest(nextScore);
      onAwardXP?.(10);
      setRushFlash('✓ +1');
      const nextIdx = rushPuzzleIdx + 1;
      const upcoming = getPuzzleByGlobalIndex(nextIdx);
      setRushPuzzleIdx(nextIdx);
      setRushGame(new Chess(upcoming.fen));
      setRushSelectedSq(null);
      return true;
    }

    playChessSound('lose');
    setShake(true);
    window.setTimeout(() => setShake(false), 380);
    const nextStrikes = rushStrikes + 1;
    setRushStrikes(nextStrikes);
    setRushFlash(`✕ Strike ${nextStrikes}/3`);
    if (nextStrikes >= 3) {
      commitRushBest(rushScore);
      setRushState('over');
    }
    return false;
  };

  const handleRushSquareClick = ({ square }) => {
    if (!square || rushState !== 'playing' || !rushGame) return;
    if (rushSelectedSq && rushSelectedSq !== square) {
      const legal = rushGame.moves({ square: rushSelectedSq, verbose: true });
      if (legal.some((m) => m.to === square)) {
        tryRushMove(rushSelectedSq, square);
        return;
      }
    }
    const piece = rushGame.get(square);
    setRushSelectedSq(piece && piece.color === rushGame.turn() ? square : null);
  };

  const units = useMemo(
    () => buildUnitsUpTo(progress.unlockedIndex),
    [progress.unlockedIndex]
  );

  const activeLevel = useMemo(
    () => (activeIndex !== null ? getPuzzleByGlobalIndex(activeIndex) : null),
    [activeIndex]
  );

  const activePieceTheme = PIECE_THEMES[selectedPieces] || PIECE_THEMES.Classic;
  const activeBoardTheme = BOARD_THEMES[selectedBoard] || BOARD_THEMES.Sage;

  const customPieces = useMemo(() => {
    return Object.fromEntries(
      Object.entries(activePieceTheme.pieces).map(([piece, url]) => [
        piece,
        () => (
          <img
            src={url}
            alt={piece}
            draggable={false}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              pointerEvents: 'none',
              filter: activePieceTheme.filter || 'drop-shadow(0 2px 3px rgba(0,0,0,0.4))',
            }}
          />
        ),
      ])
    );
  }, [activePieceTheme]);

  const completedCount = Object.keys(progress.stars).length;
  const totalStars = Object.values(progress.stars).reduce((a, b) => a + Number(b || 0), 0);

  const openLevelByIndex = (globalIdx) => {
    const level = getPuzzleByGlobalIndex(globalIdx);
    setActiveIndex(globalIdx);
    setBoardGame(new Chess(level.fen));
    setSelectedSquare(null);
    setHearts(3);
    setShowHint(false);
    setFeedback(null);
    setShake(false);
  };

  const tryMove = (sourceSquare, targetSquare) => {
    if (!activeLevel || activeIndex === null || !boardGame || feedback?.type === 'success' || hearts <= 0) {
      return false;
    }

    const next = new Chess(boardGame.fen());
    let move;
    try {
      move = next.move({ from: sourceSquare, to: targetSquare, promotion: 'q' });
    } catch {
      return false;
    }
    if (!move) return false;

    const uci = `${move.from}${move.to}${move.promotion || ''}`;
    const expected = activeLevel.solution[0];
    const isCorrect =
      uci === expected ||
      uci.slice(0, 4) === expected.slice(0, 4) ||
      (activeLevel.acceptAnyMate && next.isCheckmate());

    if (isCorrect) {
      setBoardGame(next);
      setSelectedSquare(null);
      playChessSound('win');

      const earnedStars = Math.max(1, hearts);
      const prevStars = Number(progress.stars[activeLevel.id] || 0);
      const isFirstClear = prevStars === 0;

      const updated = {
        unlockedIndex: Math.max(progress.unlockedIndex, activeIndex + 1),
        stars: {
          ...progress.stars,
          [activeLevel.id]: Math.max(prevStars, earnedStars),
        },
        xp: progress.xp + (isFirstClear ? activeLevel.xp : 5),
        streak: progress.streak + 1,
      };

      setProgress(updated);
      saveProgress(updated);
      setCombo((c) => c + 1);
      onAwardXP?.(isFirstClear ? activeLevel.xp : 5, Object.keys(updated.stars).length);

      setFeedback({
        type: 'success',
        text: `Brilliant! ${move.san} solves "${activeLevel.title}" (+${isFirstClear ? activeLevel.xp : 5} XP · ${'★'.repeat(earnedStars)})`,
      });
      return true;
    }

    playChessSound('lose');
    setCombo(0);
    setShake(true);
    window.setTimeout(() => setShake(false), 420);

    const remainingHearts = Math.max(0, hearts - 1);
    setHearts(remainingHearts);

    if (remainingHearts === 0) {
      setFeedback({
        type: 'failed',
        text: `Out of hearts! Click Reset Board to try "${activeLevel.title}" again.`,
      });
    } else {
      setFeedback({
        type: 'error',
        text: `${move.san} isn't the winning move. ${remainingHearts} ${remainingHearts === 1 ? 'heart' : 'hearts'} left!`,
      });
    }
    return false;
  };

  const handleSquareClick = ({ square }) => {
    if (!square || !boardGame || feedback?.type === 'success' || hearts <= 0) return;

    if (selectedSquare && selectedSquare !== square) {
      const legal = boardGame.moves({ square: selectedSquare, verbose: true });
      if (legal.some((m) => m.to === square)) {
        tryMove(selectedSquare, square);
        return;
      }
    }

    const piece = boardGame.get(square);
    if (piece && piece.color === boardGame.turn()) {
      setSelectedSquare(square);
    } else {
      setSelectedSquare(null);
    }
  };

  const squareStyles = useMemo(() => {
    const styles = {};
    if (selectedSquare && boardGame) {
      styles[selectedSquare] = { backgroundColor: 'rgba(229, 184, 75, 0.48)' };
      const legal = boardGame.moves({ square: selectedSquare, verbose: true });
      for (const m of legal) {
        styles[m.to] = {
          background:
            'radial-gradient(circle, rgba(229, 184, 75, 0.55) 22%, transparent 25%)',
        };
      }
    }
    if (showHint && activeLevel) {
      const fromSq = activeLevel.solution[0].slice(0, 2);
      const toSq = activeLevel.solution[0].slice(2, 4);
      styles[fromSq] = { backgroundColor: 'rgba(34, 197, 94, 0.52)' };
      styles[toSq] = {
        backgroundColor: 'rgba(34, 197, 94, 0.32)',
        boxShadow: 'inset 0 0 0 3px #4ade80',
      };
    }
    return styles;
  }, [selectedSquare, boardGame, showHint, activeLevel]);

  const goToNextLevel = () => {
    if (activeIndex === null) return;
    openLevelByIndex(activeIndex + 1);
  };

  return (
    <main className="duo-puzzles-page">
      <header className="duo-topbar">
        <div className="duo-topbar-left">
          <button
            type="button"
            className="duo-back-btn"
            onClick={activeLevel ? () => setActiveIndex(null) : onBack}
          >
            ← {activeLevel ? 'Path Map' : 'Dashboard'}
          </button>
          <div>
            <span className="duo-kicker">ENDLESS TACTICS PATH</span>
            <h1>{activeLevel ? `Lv ${activeIndex + 1} · ${activeLevel.title}` : 'Puzzle Quest'}</h1>
          </div>
        </div>

        <div className="duo-hud-pills">
          <div className="duo-mode-switcher" role="tablist" aria-label="Puzzle mode">
            <button
              type="button"
              role="tab"
              aria-selected={modeTab === 'path'}
              className={modeTab === 'path' ? 'active' : ''}
              onClick={() => { setModeTab('path'); setRushState('idle'); }}
            >
              🗺️ Endless Path
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={modeTab === 'rush'}
              className={modeTab === 'rush' ? 'active' : ''}
              onClick={() => { setModeTab('rush'); setActiveIndex(null); }}
            >
              ⚡ Puzzle Rush
            </button>
          </div>
          <span className="duo-hud-pill duo-hud-streak">🔥 {Math.max(progress.streak, combo)}</span>
          <span className="duo-hud-pill duo-hud-stars">★ {totalStars}</span>
          <span className="duo-hud-pill duo-hud-xp">✦ {progress.xp} XP</span>
        </div>
      </header>

      {modeTab === 'rush' ? (
        <section className="rush-shell">
          {rushState === 'idle' && (
            <div className="rush-intro-card">
              <span className="duo-kicker">3 MINUTES · 3 STRIKES</span>
              <h2>⚡ Puzzle Rush</h2>
              <p>
                Solve as many verified chess tactics as you can in 3 minutes. Three wrong moves end the run!
              </p>
              <div className="rush-best-pill">🏆 Personal Best: <strong>{rushBest}</strong></div>
              <button type="button" className="duo-primary-btn rush-start-btn" onClick={startPuzzleRush}>
                ⚡ Start 3-Minute Rush →
              </button>
            </div>
          )}

          {rushState === 'playing' && rushGame && rushLevel && (
            <section className="duo-challenge-layout">
              <div className={`duo-board-stage ${shake ? 'duo-shake' : ''}`}>
                <div className="duo-challenge-hud">
                  <span className={`rush-timer ${rushSeconds <= 20 ? 'is-low' : ''}`}>
                    ⏱ {formatRushTime(rushSeconds)}
                  </span>
                  <div className="rush-strikes" aria-label={`${rushStrikes} of 3 strikes`}>
                    {[1, 2, 3].map((s) => (
                      <span key={s} className={s <= rushStrikes ? 'strike-used' : 'strike-open'}>
                        ✕
                      </span>
                    ))}
                  </div>
                  <span className="duo-reward-pill">Score: {rushScore}</span>
                </div>

                <div className="duo-board-frame">
                  <Chessboard
                    options={{
                      position: rushGame.fen(),
                      onPieceDrop: ({ sourceSquare, targetSquare }) =>
                        tryRushMove(sourceSquare, targetSquare),
                      onSquareClick: handleRushSquareClick,
                      allowDragging: true,
                      darkSquareStyle: { backgroundColor: activeBoardTheme.dark },
                      lightSquareStyle: { backgroundColor: activeBoardTheme.light },
                      squareStyles: rushSelectedSq
                        ? { [rushSelectedSq]: { backgroundColor: 'rgba(229, 184, 75, 0.5)' } }
                        : {},
                      pieces: customPieces,
                    }}
                  />
                </div>
              </div>

              <aside className="duo-challenge-sidebar">
                <span className="duo-kicker">PUZZLE RUSH · BEST {rushBest}</span>
                <h2>{rushLevel.title}</h2>
                <p className="duo-prompt">{rushLevel.prompt}</p>
                {rushFlash && (
                  <div className={`duo-feedback ${rushFlash.startsWith('✓') ? 'feedback-success' : 'feedback-error'}`}>
                    {rushFlash}
                  </div>
                )}
                <button
                  type="button"
                  className="duo-secondary-btn"
                  onClick={() => { commitRushBest(rushScore); setRushState('over'); }}
                >
                  End Run Early
                </button>
              </aside>
            </section>
          )}

          {rushState === 'over' && (
            <div className="rush-intro-card">
              <span className="duo-kicker">RUSH COMPLETE</span>
              <h2>Final Score: {rushScore}</h2>
              <p>
                {rushScore > 0 && rushScore >= rushBest
                  ? '🎉 New Personal Best! Synced to your profile.'
                  : `Personal Best: ${rushBest} · Time remaining: ${formatRushTime(rushSeconds)}`}
              </p>
              <div className="duo-challenge-actions">
                <button type="button" className="duo-primary-btn" onClick={startPuzzleRush}>
                  ↻ Play Rush Again
                </button>
                <button type="button" className="duo-secondary-btn" onClick={() => setModeTab('path')}>
                  Back to Endless Path
                </button>
              </div>
            </div>
          )}
        </section>
      ) : !activeLevel ? (
        <section className="duo-path-shell">
          <div className="duo-progress-banner">
            <div>
              <strong>
                Level {progress.unlockedIndex + 1} Unlocked · {completedCount} Puzzles Solved
              </strong>
              <small>Units 1–4 teach core tactics; Unit 5+ unlocks infinite endless mastery levels.</small>
            </div>
            <div className="duo-overall-track">
              <div
                className="duo-overall-fill"
                style={{ width: `${Math.min(100, ((completedCount % 12) / 12) * 100 || (completedCount > 0 ? 100 : 0))}%` }}
              />
            </div>
          </div>

          <div className="duo-units">
            {units.map((unit) => (
              <section className="duo-unit-block" key={unit.id}>
                <div className="duo-unit-banner" style={{ borderColor: `${unit.accent}55` }}>
                  <span className="duo-unit-tag" style={{ color: unit.accent }}>
                    UNIT {unit.number} {unit.number >= 5 ? '· ENDLESS' : ''}
                  </span>
                  <h2>{unit.title.replace(/^Unit \d+:\s*/, '')}</h2>
                  <p>{unit.subtitle}</p>
                </div>

                <div className="duo-node-path">
                  {unit.levels.map((level, localIdx) => {
                    const globalIdx = (unit.number - 1) * 3 + localIdx;
                    const stars = Number(progress.stars[level.id] || 0);
                    const isCompleted = stars > 0;
                    const isUnlocked = globalIdx <= progress.unlockedIndex || isCompleted;
                    const isCurrent = isUnlocked && !isCompleted && globalIdx === progress.unlockedIndex;
                    const offsetClass =
                      localIdx % 3 === 1 ? 'offset-right' : localIdx % 3 === 2 ? 'offset-left' : '';

                    return (
                      <div className={`duo-node-row ${offsetClass}`} key={level.id}>
                        <button
                          type="button"
                          className={[
                            'duo-level-node',
                            isCompleted ? 'node-completed' : '',
                            isCurrent ? 'node-active' : '',
                            !isUnlocked ? 'node-locked' : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                          disabled={!isUnlocked}
                          onClick={() => openLevelByIndex(globalIdx)}
                        >
                          <span className="duo-node-icon">
                            {!isUnlocked ? '🔒' : level.icon}
                          </span>
                          <span className="duo-node-number">Lv {globalIdx + 1}</span>
                        </button>

                        <div className="duo-node-meta">
                          <strong>{level.title}</strong>
                          <div className="duo-node-stars" aria-label={`${stars} of 3 stars`}>
                            {[1, 2, 3].map((s) => (
                              <span key={s} className={s <= stars ? 'star-lit' : 'star-dim'}>
                                ★
                              </span>
                            ))}
                            <small>+{level.xp} XP</small>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        </section>
      ) : (
        <section className="duo-challenge-layout">
          <div className={`duo-board-stage ${shake ? 'duo-shake' : ''}`}>
            <div className="duo-challenge-hud">
              <div className="duo-hearts" aria-label={`${hearts} hearts remaining`}>
                {[1, 2, 3].map((h) => (
                  <span key={h} className={h <= hearts ? 'heart-full' : 'heart-lost'}>
                    ♥
                  </span>
                ))}
              </div>
              <span className="duo-turn-badge">White to move</span>
              <span className="duo-reward-pill">+{activeLevel.xp} XP</span>
            </div>

            <div className="duo-board-frame">
              <Chessboard
                options={{
                  position: boardGame.fen(),
                  onPieceDrop: ({ sourceSquare, targetSquare }) =>
                    tryMove(sourceSquare, targetSquare),
                  onSquareClick: handleSquareClick,
                  allowDragging: hearts > 0 && feedback?.type !== 'success',
                  darkSquareStyle: { backgroundColor: activeBoardTheme.dark },
                  lightSquareStyle: { backgroundColor: activeBoardTheme.light },
                  squareStyles,
                  pieces: customPieces,
                }}
              />
            </div>
          </div>

          <aside className="duo-challenge-sidebar">
            <span className="duo-kicker">LEVEL {activeIndex + 1} OBJECTIVE</span>
            <h2>{activeLevel.title}</h2>
            <p className="duo-prompt">{activeLevel.prompt}</p>

            {showHint && (
              <div className="duo-hint-box">
                <strong>💡 Hint</strong>
                <p>{activeLevel.hint}</p>
              </div>
            )}

            {feedback && (
              <div className={`duo-feedback feedback-${feedback.type}`} role="status">
                {feedback.text}
              </div>
            )}

            <div className="duo-challenge-actions">
              {feedback?.type === 'success' ? (
                <button
                  type="button"
                  className="duo-primary-btn"
                  onClick={goToNextLevel}
                >
                  Next Level (Lv {activeIndex + 2}) →
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="duo-secondary-btn"
                    onClick={() => setShowHint(true)}
                    disabled={showHint || hearts <= 0}
                  >
                    💡 Hint
                  </button>
                  <button
                    type="button"
                    className="duo-secondary-btn"
                    onClick={() => openLevelByIndex(activeIndex)}
                  >
                    ↻ Reset Board
                  </button>
                </>
              )}
            </div>

            {feedback?.type !== 'success' && (
              <button
                type="button"
                className="duo-skip-btn"
                onClick={goToNextLevel}
              >
                Skip to Next (Practice) →
              </button>
            )}
          </aside>
        </section>
      )}
    </main>
  );
}
