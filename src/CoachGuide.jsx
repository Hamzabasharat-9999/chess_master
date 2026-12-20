import { useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import { Chessboard } from 'react-chessboard';
import { getCoachById } from './coachData';
import { CoachPortrait } from './avatarsAndCoaches';
import './CoachGuide.css';

const STARTER_LESSONS = [
  {
    id: 'pawn',
    title: 'Pawn Advance',
    prompt: 'Move the white pawn forward two squares to e4.',
    fen: '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1',
    targetUci: 'e2e4',
  },
  {
    id: 'knight',
    title: 'Knight L-Jump',
    prompt: 'Jump the Knight from b1 to c3 in an L-shape.',
    fen: '4k3/8/8/8/8/8/8/1N2K3 w - - 0 1',
    targetUci: 'b1c3',
  },
  {
    id: 'check',
    title: 'Give Check',
    prompt: 'Slide your Rook to e7 to put the Black King in check!',
    fen: '4k3/8/8/8/8/8/8/4R1K1 w - - 0 1',
    targetUci: 'e1e7',
  },
  {
    id: 'mate',
    title: 'Checkmate!',
    prompt: 'Move your Rook to e8 to deliver back-rank checkmate!',
    fen: '6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1',
    targetUci: 'e1e8',
  },
];

function BeginnerMiniDemo({ onNavigatePuzzles }) {
  const [lessonIdx, setLessonIdx] = useState(0);
  const lesson = STARTER_LESSONS[lessonIdx];
  const [demoGame, setDemoGame] = useState(() => new Chess(lesson.fen));
  const [selectedSq, setSelectedSq] = useState(null);
  const [status, setStatus] = useState('');

  const switchLesson = (idx) => {
    const next = STARTER_LESSONS[idx];
    setLessonIdx(idx);
    setDemoGame(new Chess(next.fen));
    setSelectedSq(null);
    setStatus('');
  };

  const attempt = (from, to) => {
    const next = new Chess(demoGame.fen());
    let move;
    try {
      move = next.move({ from, to, promotion: 'q' });
    } catch {
      return false;
    }
    if (!move) return false;
    const uci = `${move.from}${move.to}`;
    if (uci === lesson.targetUci || (lesson.id === 'mate' && next.isCheckmate())) {
      setDemoGame(next);
      setSelectedSq(null);
      setStatus(`✓ Perfect! ${move.san} completed "${lesson.title}".`);
      return true;
    }
    setStatus(`Try moving from ${lesson.targetUci.slice(0, 2)} to ${lesson.targetUci.slice(2, 4)}.`);
    return false;
  };

  const squareStyles = useMemo(() => {
    const styles = {};
    const fromSq = lesson.targetUci.slice(0, 2);
    const toSq = lesson.targetUci.slice(2, 4);
    if (!status.startsWith('✓')) {
      styles[fromSq] = { backgroundColor: 'rgba(229, 184, 75, 0.45)' };
      styles[toSq] = {
        background: 'radial-gradient(circle, rgba(34, 197, 94, 0.55) 26%, transparent 30%)',
      };
    }
    if (selectedSq) {
      styles[selectedSq] = { backgroundColor: 'rgba(229, 184, 75, 0.65)' };
    }
    return styles;
  }, [lesson.targetUci, selectedSq, status]);

  return (
    <div className="starter-demo-wrap">
      <div className="starter-demo-board">
        <Chessboard
          options={{
            position: demoGame.fen(),
            onPieceDrop: ({ sourceSquare, targetSquare }) => attempt(sourceSquare, targetSquare),
            onSquareClick: ({ square }) => {
              if (!square) return;
              if (selectedSq && selectedSq !== square) {
                if (attempt(selectedSq, square)) return;
              }
              const p = demoGame.get(square);
              setSelectedSq(p && p.color === 'w' ? square : null);
            },
            allowDragging: !status.startsWith('✓'),
            darkSquareStyle: { backgroundColor: '#769656' },
            lightSquareStyle: { backgroundColor: '#EEEED2' },
            squareStyles,
          }}
        />
      </div>

      <div className="starter-demo-info">
        <div className="starter-lesson-tabs">
          {STARTER_LESSONS.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              className={lessonIdx === idx ? 'active' : ''}
              onClick={() => switchLesson(idx)}
            >
              {idx + 1}. {item.title}
            </button>
          ))}
        </div>
        <p className="starter-demo-prompt">{lesson.prompt}</p>
        {status && (
          <p className={`starter-demo-status ${status.startsWith('✓') ? 'ok' : 'hint'}`}>
            {status}
          </p>
        )}
        <div className="starter-demo-actions">
          {lessonIdx < STARTER_LESSONS.length - 1 ? (
            <button
              type="button"
              className="rec-btn-primary"
              onClick={() => switchLesson(lessonIdx + 1)}
            >
              Next Mini-Lesson →
            </button>
          ) : (
            <button type="button" className="rec-btn-primary" onClick={onNavigatePuzzles}>
              Start Unit 1 Checkmates →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function RecommendedForYouCard({
  skillLevel = 'basics',
  coachId = 'david',
  onPlayBot,
  onNavigatePuzzles,
  onEditOnboarding,
}) {
  const coach = getCoachById(coachId);

  return (
    <section className="rec-card">
      <div className="rec-header">
        <div className="rec-coach-intro">
          <CoachPortrait coachId={coach.id} size={46} />
          <div>
            <span className="cmd-kicker">RECOMMENDED FOR YOU · COACH {coach.name.toUpperCase()}</span>
            <h3>
              {skillLevel === 'beginner'
                ? 'Interactive Piece Movement Starter'
                : skillLevel === 'basics'
                  ? 'Master Forks, Pins & Beginner Bots'
                  : skillLevel === 'tactics'
                    ? 'Sharpen Calculation & Club Battles'
                    : 'Tournament Training & Master Engines'}
            </h3>
          </div>
        </div>

        {onEditOnboarding && (
          <button type="button" className="rec-edit-btn" onClick={onEditOnboarding}>
            Change Track / Coach
          </button>
        )}
      </div>

      {skillLevel === 'beginner' ? (
        <BeginnerMiniDemo onNavigatePuzzles={onNavigatePuzzles} />
      ) : skillLevel === 'basics' ? (
        <div className="rec-action-strip">
          <p>
            Build unstoppable tactical vision with interactive Fork &amp; Pin drills, then test your skills against the Novice 600 Bot.
          </p>
          <div className="rec-btn-row">
            <button type="button" className="rec-btn-primary" onClick={onNavigatePuzzles}>
              🧩 Fork &amp; Pin Drills →
            </button>
            <button
              type="button"
              className="rec-btn-secondary"
              onClick={() => onPlayBot({ difficulty: 'novice', timeControl: '10+0' })}
            >
              🤖 Play Novice Bot (600)
            </button>
          </div>
        </div>
      ) : skillLevel === 'tactics' ? (
        <div className="rec-action-strip">
          <p>
            Keep your calculation razor-sharp with daily tactical levels and challenge the balanced Club 1200 Bot.
          </p>
          <div className="rec-btn-row">
            <button type="button" className="rec-btn-primary" onClick={onNavigatePuzzles}>
              🧩 Daily Tactical Puzzles →
            </button>
            <button
              type="button"
              className="rec-btn-secondary"
              onClick={() => onPlayBot({ difficulty: 'club', timeControl: '5+0' })}
            >
              🤖 Play Club Bot (1200)
            </button>
          </div>
        </div>
      ) : (
        <div className="rec-action-strip">
          <p>
            Jump straight into rated Blitz &amp; Rapid arenas or test your preparation against the 1800 Master &amp; 2200 Grandmaster engines.
          </p>
          <div className="rec-btn-row">
            <button
              type="button"
              className="rec-btn-primary"
              onClick={() => onPlayBot({ difficulty: 'master', timeControl: '3+2', rated: true })}
            >
              🔥 Rated 3+2 vs Master (1800)
            </button>
            <button
              type="button"
              className="rec-btn-secondary"
              onClick={() => onPlayBot({ difficulty: 'grandmaster', timeControl: '10+0', rated: true })}
            >
              ♔ Rapid 10+0 vs GM (2200)
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

export function CoachDrawer({
  coachId = 'david',
  context = 'dashboard',
  movesCount = 0,
  isCheck = false,
  gameOver = false,
  openingName = null,
  onPlayWithCoach,
  onEditCoach,
}) {
  const [open, setOpen] = useState(false);
  const coach = getCoachById(coachId);

  const liveTip = useMemo(() => {
    if (context === 'dashboard') {
      return coach.greeting;
    }
    if (gameOver) return coach.tips.gameover;
    if (isCheck) return coach.tips.check;
    if (movesCount < 10) {
      return openingName
        ? `You’re playing the ${openingName}. ${coach.tips.opening}`
        : coach.tips.opening;
    }
    if (movesCount >= 36) return coach.tips.endgame;
    return coach.tips.middlegame;
  }, [coach, context, gameOver, isCheck, movesCount, openingName]);

  return (
    <div className={`coach-floating-wrap ${open ? 'is-open' : ''}`}>
      {open && (
        <aside className="coach-drawer-card" aria-label={`Coach ${coach.name} advice`}>
          <header className="coach-drawer-head">
            <CoachPortrait coachId={coach.id} size={42} />
            <div>
              <strong>Coach {coach.name}</strong>
              <small>{coach.role}</small>
            </div>
            <button
              type="button"
              className="coach-drawer-close"
              onClick={() => setOpen(false)}
              aria-label="Collapse coach guide"
            >
              ×
            </button>
          </header>

          <p className="coach-drawer-tip">&ldquo;{liveTip}&rdquo;</p>

          <div className="coach-drawer-actions">
            {onPlayWithCoach && (
              <button
                type="button"
                className="coach-play-btn"
                onClick={() => {
                  setOpen(false);
                  onPlayWithCoach();
                }}
              >
                🎓 Play with Coach →
              </button>
            )}
            {onEditCoach && (
              <button type="button" className="coach-switch-link" onClick={onEditCoach}>
                Switch Coach / Track →
              </button>
            )}
          </div>
        </aside>
      )}

      <button
        type="button"
        className="coach-pill-trigger"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <CoachPortrait coachId={coach.id} size={28} />
        <span>Coach {coach.name}</span>
        <span className="coach-pill-dot" />
      </button>
    </div>
  );
}
