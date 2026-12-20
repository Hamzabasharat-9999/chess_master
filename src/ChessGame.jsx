
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { Chessboard } from 'react-chessboard';
import AudioPlayer from './AudioPlayer';
import { playChessSound } from './audioEngine';
import Clock from './Clock';
import './ChessGame.css';
import './Clock.css';

import { PIECE_THEMES, BOARD_THEMES } from './themes';
import { detectOpening } from './openings';
import { getCoachById } from './coachData';
import { CoachPortrait } from './avatarsAndCoaches';
import { CoachDrawer } from './CoachGuide';

const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const PIECE_NAMES = { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' };

function findSafeCandidateMove(beforeGame, avoidedUci) {
  const moves = beforeGame.moves({ verbose: true });
  for (const m of moves) {
    const uci = `${m.from}${m.to}`;
    if (uci === avoidedUci) continue;
    const sim = new Chess(beforeGame.fen());
    sim.move(m);
    const opp = m.color === 'w' ? 'b' : 'w';
    if (!sim.isAttacked(m.to, opp)) {
      return { from: m.from, to: m.to, san: m.san };
    }
  }
  return moves[0] ? { from: moves[0].from, to: moves[0].to, san: moves[0].san } : null;
}

const THEME_FOR_LEVEL = (level) =>
  level <= 10 ? 'basic' : level <= 30 ? 'blue' : level <= 60 ? 'green' : 'pro';

const SKILL_LEVEL = {
  novice: 1,
  easy: 1,
  club: 5,
  medium: 5,
  master: 13,
  hard: 15,
  grandmaster: 20,
};

function parseTimeControl(tc) {
  const raw = String(tc || '5').trim().toLowerCase();
  if (raw === 'unlimited' || raw === '0') {
    return { initial: 0, increment: 0, unlimited: true, label: 'UNLIMITED' };
  }
  if (raw.includes('+')) {
    const [mins, inc] = raw.split('+').map(Number);
    const initial = Math.max(10, (Number.isFinite(mins) ? mins : 5) * 60);
    const increment = Math.max(0, Number.isFinite(inc) ? inc : 0);
    const tag = mins <= 1 ? 'BULLET' : mins <= 5 ? 'BLITZ' : 'RAPID';
    return { initial, increment, unlimited: false, label: `${mins}+${increment} ${tag}` };
  }
  const mins = Number(raw);
  if (!Number.isFinite(mins) || mins <= 0) {
    return { initial: 300, increment: 0, unlimited: false, label: '5 MIN' };
  }
  return { initial: mins * 60, increment: 0, unlimited: false, label: `${mins} MIN` };
}

function cpToWinPercent(cp) {
  const clamped = Math.max(-1000, Math.min(1000, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

function moveAccuracy(winBefore, winAfter) {
  const loss = Math.max(0, winBefore - winAfter);
  const acc = 103.1668 * Math.exp(-0.04354 * loss) - 3.1669;
  return Math.max(0, Math.min(100, acc));
}

function classifyMove({ uci, bestMove, drop, moverBefore, moverAfter, captured }) {
  if (uci && bestMove && uci === bestMove) {
    if (captured && moverAfter >= 150 && moverBefore <= 150) return 'Brilliant';
    if (moverBefore <= -50 && moverAfter >= 80) return 'Great';
    return 'Best';
  }
  if (moverBefore >= 250 && moverAfter < 100 && drop > 200) return 'Miss';
  if (drop <= 12) return 'Best';
  if (drop <= 32) return 'Excellent';
  if (drop <= 68) return 'Good';
  if (drop <= 135) return 'Inaccuracy';
  if (drop <= 250) return 'Mistake';
  return 'Blunder';
}

const CLASS_META = {
  Brilliant: { icon: '!!', color: '#22d3ee' },
  Great: { icon: '!', color: '#60a5fa' },
  Best: { icon: '★', color: '#4ade80' },
  Excellent: { icon: '✓', color: '#86efac' },
  Good: { icon: '●', color: '#a3e635' },
  Inaccuracy: { icon: '?!', color: '#facc15' },
  Mistake: { icon: '?', color: '#fb923c' },
  Miss: { icon: '✕', color: '#f472b6' },
  Blunder: { icon: '??', color: '#ef4444' },
};

function getResult(game, mode, playerColor = 'w') {
  if (game.isCheckmate()) {
    const winnerColor = game.turn() === 'w' ? 'b' : 'w';
    const winner = winnerColor === 'w' ? 'White' : 'Black';
    const userWon = mode === 'bot' ? winnerColor === playerColor : winnerColor === 'w';

    return {
      outcome: userWon ? 'win' : 'loss',
      title: userWon
        ? 'You Win!'
        : mode === 'bot'
          ? 'Bot Wins'
          : `${winner} Wins`,
      detail: `Checkmate. ${winner} wins the game.`,
    };
  }

  const detail = game.isStalemate()
    ? 'The game ended in stalemate.'
    : game.isThreefoldRepetition()
      ? 'The position repeated three times.'
      : game.isInsufficientMaterial()
        ? 'There is not enough material to checkmate.'
        : game.isDraw()
          ? 'The game ended in a draw.'
          : 'The game has ended.';

  return { outcome: 'draw', title: 'Draw', detail };
}

function squareCenter(square, orientation) {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]);

  const column = orientation === 'white' ? file : 7 - file;
  const row = orientation === 'white' ? 8 - rank : rank - 1;

  return {
    x: ((column + 0.5) / 8) * 100,
    y: ((row + 0.5) / 8) * 100,
  };
}

// ============================================
// POST-GAME ANALYSIS ENGINE
// ============================================

function analysePositionsWithStockfish(fens, depth = 6) {
  return new Promise((resolve, reject) => {
    const worker = new Worker('/stockfish/stockfish-19-lite-single.js');
    const results = [];
    let currentIndex = 0;
    let latestScore = null;
    let settled = false;
    let timeoutId = null;

    function finish(error, output) {
      if (settled) return;
      settled = true;
      if (timeoutId) clearTimeout(timeoutId);
      worker.terminate();
      if (error) {
        console.error('Stockfish Error:', error);
        reject(error);
      } else {
        resolve(output);
      }
    }

    function runNext() {
      if (currentIndex >= fens.length) {
        finish(null, results);
        return;
      }
      latestScore = null;
      if (timeoutId) clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        finish(new Error('Stockfish analysis timed out.'));
      }, 30000);
      worker.postMessage(`position fen ${fens[currentIndex]}`);
      worker.postMessage(`go depth ${depth}`);
    }

    worker.onerror = (event) => {
      finish(new Error(event.message || 'Stockfish worker failed.'));
    };

    worker.onmessage = (event) => {
      const line = String(event.data || '').trim();

      if (line === 'uciok') {
        worker.postMessage('isready');
        return;
      }

      if (line === 'readyok') {
        runNext();
        return;
      }

      const scoreMatch = line.match(/info .*?score (cp|mate) (-?\d+)/);
      if (scoreMatch) {
        const type = scoreMatch[1];
        const value = Number(scoreMatch[2]);
        latestScore =
          type === 'cp'
            ? value
            : value > 0
              ? 100000 - value
              : -100000 - value;
      }

      if (line.startsWith('bestmove ')) {
        const bestMove = line.split(/\s+/)[1];
        results.push({
          score: latestScore ?? 0,
          bestMove: bestMove && bestMove !== '(none)' ? bestMove : null,
        });
        currentIndex += 1;
        runNext();
      }
    };

    worker.postMessage('uci');
  });
}

function renderResultCardPng({
  title,
  detail,
  playerName,
  opponentName,
  openingLabel,
  timeLabel,
  movesCount,
  accuracyText,
  boardMatrix,
  darkSquare,
  lightSquare,
}) {
  const canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 440;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // White & Yellow luxury card background
  ctx.fillStyle = '#f8f7f3';
  ctx.fillRect(0, 0, 800, 440);

  // Outer gold accent bar & border
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 0, 800, 10);
  ctx.strokeStyle = 'rgba(202, 138, 4, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(14, 22, 772, 404);

  // Left info block
  ctx.fillStyle = '#ca8a04';
  ctx.font = '700 13px Inter, sans-serif';
  ctx.fillText('♔  CHESS MASTER · MATCH SUMMARY', 40, 62);

  ctx.fillStyle = '#14171f';
  ctx.font = '700 36px Georgia, serif';
  ctx.fillText(title || 'Match Complete', 40, 114);

  ctx.fillStyle = '#525b6c';
  ctx.font = '500 15px Inter, sans-serif';
  ctx.fillText(detail || '', 40, 146);

  // Players pill
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(40, 174, 380, 74);
  ctx.strokeStyle = 'rgba(24, 24, 27, 0.12)';
  ctx.lineWidth = 1;
  ctx.strokeRect(40, 174, 380, 74);

  ctx.fillStyle = '#14171f';
  ctx.font = '700 17px Inter, sans-serif';
  ctx.fillText(`${playerName}  vs  ${opponentName}`, 58, 206);
  ctx.fillStyle = '#525b6c';
  ctx.font = '600 13px Inter, sans-serif';
  ctx.fillText(`${timeLabel}  ·  ${movesCount} moves`, 58, 232);

  // Opening & Accuracy
  ctx.fillStyle = '#ca8a04';
  ctx.font = '700 12px Inter, sans-serif';
  ctx.fillText('OPENING', 40, 286);
  ctx.fillStyle = '#14171f';
  ctx.font = '600 16px Inter, sans-serif';
  ctx.fillText(openingLabel || 'Standard Chess', 40, 310);

  if (accuracyText) {
    ctx.fillStyle = '#ca8a04';
    ctx.font = '700 12px Inter, sans-serif';
    ctx.fillText('STOCKFISH ACCURACY', 40, 348);
    ctx.fillStyle = '#14171f';
    ctx.font = '700 16px Inter, sans-serif';
    ctx.fillText(accuracyText, 40, 372);
  }

  ctx.fillStyle = '#64748b';
  ctx.font = '600 12px Inter, sans-serif';
  ctx.fillText('Play free with Stockfish 19 Lite Review · Chess Master', 40, 408);

  // Right miniature final board (296x296)
  const bx = 464;
  const by = 72;
  const sq = 37;
  const glyphMap = {
    wp: '♙', wn: '♘', wb: '♗', wr: '♖', wq: '♕', wk: '♔',
    bp: '♟', bn: '♞', bb: '♝', br: '♜', bq: '♛', bk: '♚',
  };

  ctx.strokeStyle = '#eab308';
  ctx.lineWidth = 4;
  ctx.strokeRect(bx - 3, by - 3, sq * 8 + 6, sq * 8 + 6);

  for (let r = 0; r < 8; r += 1) {
    for (let f = 0; f < 8; f += 1) {
      ctx.fillStyle = (r + f) % 2 === 0 ? (lightSquare || '#f0d9b5') : (darkSquare || '#b58863');
      ctx.fillRect(bx + f * sq, by + r * sq, sq, sq);
      const cell = boardMatrix?.[r]?.[f];
      if (cell) {
        const key = `${cell.color}${cell.type}`;
        ctx.fillStyle = cell.color === 'w' ? '#ffffff' : '#111827';
        ctx.strokeStyle = cell.color === 'w' ? '#111827' : '#ffffff';
        ctx.lineWidth = 0.8;
        ctx.font = '26px "Segoe UI Symbol", Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(glyphMap[key] || '', bx + f * sq + sq / 2, by + r * sq + sq / 2 + 1);
      }
    }
  }

  return canvas.toDataURL('image/png');
}

export default function ChessGame({
  mode = 'local',
  difficulty = 'club',
  playerColor = 'w',
  rated = true,
  user,
  coachId = 'david',
  level = 1,
  timeControl = '5',
  initialFen = null,
  reviewPgn = null,
  onBack,
  onGameEnd,
  onToggleMute,
  selectedPieces = 'Classic',
  selectedBoard = 'Sage',
  settings = {},
}) {
  const parsedClock = useMemo(() => parseTimeControl(timeControl), [timeControl]);
  const [startFen, setStartFen] = useState(() => initialFen || new Chess().fen());
  const [activePlayerColor, setActivePlayerColor] = useState(playerColor);
  const botColor = activePlayerColor === 'b' ? 'w' : 'b';

  const [game, setGame] = useState(() => {
    if (reviewPgn) {
      const loaded = new Chess();
      try {
        loaded.loadPgn(reviewPgn);
        return loaded;
      } catch {
        // Fallback to fresh board if PGN fails to parse
      }
    }
    if (initialFen) {
      try { return new Chess(initialFen); } catch { /* fallback */ }
    }
    return new Chess();
  });
  const [orientation, setOrientation] = useState(() =>
    playerColor === 'b' ? 'black' : 'white'
  );
  const [boardWidth, setBoardWidth] = useState(480);
  const [lastMove, setLastMove] = useState(null);
  const [pendingMove, setPendingMove] = useState(null);
  const [stagedMove, setStagedMove] = useState(null);
  const [shareStatus, setShareStatus] = useState('');
  const [rightHighlights, setRightHighlights] = useState({});
  const [viewPly, setViewPly] = useState(null);
  const [showEvalBar, setShowEvalBar] = useState(() => mode === 'coach' || Boolean(reviewPgn));
  const [liveEvalCp, setLiveEvalCp] = useState(0);

  const [whiteTime, setWhiteTime] = useState(() => parsedClock.initial);
  const [blackTime, setBlackTime] = useState(() => parsedClock.initial);

  const [timeoutResult, setTimeoutResult] = useState(null);
  const [confirmResign, setConfirmResign] = useState(false);
  const [resignedResult, setResignedResult] = useState(null);

  const [matchId, setMatchId] = useState(
    () => `${Date.now()}-${Math.random().toString(36).slice(2)}`
  );

  const [selectedSquare, setSelectedSquare] = useState(null);

  // Pro Game Review states
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState('');
  const [showAnalysis, setShowAnalysis] = useState(false);
  const [analysisResults, setAnalysisResults] = useState(null);
  const [reviewPly, setReviewPly] = useState(null);
  const [showBestArrow, setShowBestArrow] = useState(true);
  const [retryMode, setRetryMode] = useState(false);
  const [retryFeedback, setRetryFeedback] = useState(null);
  const [coachGuidance, setCoachGuidance] = useState(null);
  const [prevPlayerFen, setPrevPlayerFen] = useState(null);

  const recordedMatch = useRef('');
  const playedResult = useRef('');
  const reviewAutoTriggered = useRef(false);
  const engineRef = useRef(null);
  const engineReady = useRef(false);
  const pendingFen = useRef('');
  const gameRef = useRef(game);
  const pendingMoveRef = useRef(pendingMove);
  const mutedRef = useRef(Boolean(settings.muted));
  const incrementRef = useRef(parsedClock.increment);

  useEffect(() => {
    gameRef.current = game;
  }, [game]);

  useEffect(() => {
    pendingMoveRef.current = pendingMove;
  }, [pendingMove]);

  useEffect(() => {
    mutedRef.current = Boolean(settings.muted);
  }, [settings.muted]);

  useEffect(() => {
    incrementRef.current = parsedClock.increment;
  }, [parsedClock.increment]);

  const isCoachMode = mode === 'coach';
  const isBotMode = mode === 'bot' || isCoachMode;
  const activeCoach = useMemo(() => getCoachById(coachId), [coachId]);
  const isUnlimited = parsedClock.unlimited;

  const gameOver =
    game.isGameOver() || Boolean(timeoutResult) || Boolean(resignedResult);

  const isBotThinking =
    isBotMode && game.turn() === botColor && !gameOver;

  const currentOpening = useMemo(
    () => detectOpening(game.history()),
    [game]
  );

  const theme = THEME_FOR_LEVEL(
    Math.max(1, Math.min(100, Number(level) || 1))
  );

  const result = useMemo(
    () =>
      timeoutResult ||
      (game.isGameOver() ? getResult(game, mode, activePlayerColor) : null),
    [game, mode, activePlayerColor, timeoutResult]
  );

  const historyList = useMemo(() => game.history({ verbose: true }), [game]);

  const positionSnapshots = useMemo(() => {
    const replay = new Chess(startFen);
    const fens = [replay.fen()];
    for (const m of historyList) {
      try {
        replay.move({ from: m.from, to: m.to, promotion: m.promotion || 'q' });
        fens.push(replay.fen());
      } catch {
        break;
      }
    }
    return fens;
  }, [historyList, startFen]);

  const displayResult = resignedResult || result;

  // Result is rendered in the side panel, never as a full-screen modal.
  const showResultPanel = Boolean(
    displayResult && (gameOver || resignedResult)
  );

  const playerName = user?.name || 'You';

  const opponentName = isCoachMode
    ? `Coach ${activeCoach.name}`
    : isBotMode
      ? `Stockfish · ${difficulty[0].toUpperCase()}${difficulty.slice(1)}`
      : 'Player 2';

  // ============================================
  // ACTIVE THEMES & CUSTOM PIECES
  // ============================================

  const activePieceTheme =
    PIECE_THEMES[selectedPieces] ||
    PIECE_THEMES.Classic ||
    Object.values(PIECE_THEMES)[0];

  const activeBoardTheme =
    BOARD_THEMES[selectedBoard] ||
    BOARD_THEMES.Sage ||
    Object.values(BOARD_THEMES)[0];

  const customPieces = useMemo(() => {
    if (!activePieceTheme) return {};

    const piecesMap = activePieceTheme.pieces
      ? activePieceTheme.pieces
      : activePieceTheme;

    return Object.fromEntries(
      Object.entries(piecesMap)
        .filter(([key]) => /^[wb][PNBRQK]$/.test(key))
        .map(([piece, imageUrl]) => [
          piece,
          () => (
            <img
              src={imageUrl}
              alt={piece}
              draggable={false}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'contain',
                pointerEvents: 'none',
                filter:
                  activePieceTheme.filter ||
                  'drop-shadow(0px 3px 3px rgba(0,0,0,0.4))',
              }}
            />
          ),
        ])
    );
  }, [activePieceTheme]);

  // ============================================
  // RESPONSIVE BOARD WIDTH
  // ============================================

  useEffect(() => {
    const updateBoardWidth = () => {
      const available =
        document.querySelector('.board-column')?.clientWidth ||
        window.innerWidth - 32;

      const reserveForSideClocks = available >= 820 ? 240 : 4;

      setBoardWidth(
        Math.max(
          220,
          Math.min(
            540,
            available - reserveForSideClocks,
            window.innerHeight - 220
          )
        )
      );
    };

    updateBoardWidth();

    window.addEventListener('resize', updateBoardWidth);

    const column = document.querySelector('.board-column');

    const observer =
      typeof ResizeObserver !== 'undefined' && column
        ? new ResizeObserver(updateBoardWidth)
        : null;

    if (column && observer) {
      observer.observe(column);
    }

    return () => {
      window.removeEventListener('resize', updateBoardWidth);
      observer?.disconnect();
    };
  }, []);

  // ============================================
  // STOCKFISH ENGINE
  // ============================================

  useEffect(() => {
    if (!isBotMode) return undefined;

    let worker;

    try {
      worker = new Worker('/stockfish/stockfish-19-lite-single.js');

      engineRef.current = worker;

      worker.onmessage = (event) => {
        const line = String(event.data || '').trim();

        const evalMatch = line.match(/info .*?score (cp|mate) (-?\d+)/);
        if (evalMatch) {
          const type = evalMatch[1];
          const val = Number(evalMatch[2]);
          const sideToMove = gameRef.current.turn();
          const rawCp = type === 'cp' ? val : val > 0 ? 10000 - val : -10000 - val;
          setLiveEvalCp(sideToMove === 'w' ? rawCp : -rawCp);
        }

        if (line === 'uciok') {
          worker.postMessage(
            `setoption name Skill Level value ${SKILL_LEVEL[difficulty] ?? 5}`
          );

          worker.postMessage('isready');
        } else if (line === 'readyok') {
          engineReady.current = true;

          const current = gameRef.current;

          if (
            isBotMode &&
            current.turn() === botColor &&
            !current.isGameOver()
          ) {
            pendingFen.current = current.fen();

            worker.postMessage(
              `setoption name Skill Level value ${SKILL_LEVEL[difficulty] ?? 5}`
            );

            worker.postMessage(`position fen ${current.fen()}`);
            worker.postMessage('go movetime 700');
          }
        } else if (line.startsWith('bestmove ')) {
          const moveText = line.split(/\s+/)[1];
          const expectedFen = pendingFen.current;
          const current = gameRef.current;

          if (
            !engineReady.current ||
            !moveText ||
            moveText === '(none)' ||
            current.fen() !== expectedFen ||
            current.isGameOver() ||
            current.turn() !== botColor
          ) {
            return;
          }

          const next = new Chess(current.fen());

          try {
            const move = next.move({
              from: moveText.slice(0, 2),
              to: moveText.slice(2, 4),
              promotion: moveText[4] || 'q',
            });

            if (move) {
              setLastMove({
                from: move.from,
                to: move.to,
                color: move.color,
              });

              const queuedPremove = pendingMoveRef.current;
              if (queuedPremove) {
                const checkGame = new Chess(next.fen());

                try {
                  const premoveResult = checkGame.move({
                    from: queuedPremove.from,
                    to: queuedPremove.to,
                    promotion: 'q',
                  });

                  if (premoveResult) {
                    setTimeout(() => {
                      setGame(checkGame);

                      setLastMove({
                        from: premoveResult.from,
                        to: premoveResult.to,
                        color: premoveResult.color,
                      });

                      if (!mutedRef.current) {
                        playChessSound(
                          premoveResult.captured ? 'capture' : 'move'
                        );
                      }
                    }, 300);
                  }
                } catch (error) {
                  console.error('Invalid premove:', error);
                }

                setPendingMove(null);
              } else {
                setGame(next);
                if (incrementRef.current > 0) {
                  setBlackTime((t) => t + incrementRef.current);
                }
              }

              if (!mutedRef.current) {
                playChessSound(move.captured ? 'capture' : 'move');
              }

              if (next.isCheck() && !mutedRef.current) {
                playChessSound('check');
              }
            }
          } catch (error) {
            console.error('Stockfish returned an invalid move:', error);
          }
        }
      };

      worker.onerror = (error) =>
        console.error('Stockfish worker failed to load.', error);

      worker.postMessage('uci');
    } catch (error) {
      console.error('Could not start Stockfish:', error);
    }

    return () => {
      engineReady.current = false;
      pendingFen.current = '';

      worker?.terminate();

      if (engineRef.current === worker) {
        engineRef.current = null;
      }
    };
  }, [isBotMode, difficulty, botColor]);

  useEffect(() => {
    const engine = engineRef.current;

    if (
      !isBotMode ||
      !engine ||
      !engineReady.current ||
      game.turn() !== botColor ||
      gameOver ||
      game.isGameOver()
    ) {
      return;
    }

    pendingFen.current = game.fen();

    engine.postMessage(
      `setoption name Skill Level value ${SKILL_LEVEL[difficulty] ?? 5}`
    );

    engine.postMessage(`position fen ${game.fen()}`);
    engine.postMessage('go movetime 700');
  }, [game, isBotMode, difficulty, botColor, gameOver]);

  // ============================================
  // GAME CLOCK
  // ============================================

  useEffect(() => {
    if (isUnlimited || gameOver) return undefined;

    const timer = window.setInterval(() => {
      if (gameRef.current.isGameOver()) return;

      if (gameRef.current.turn() === 'w') {
        setWhiteTime((value) => {
          if (value <= 1) {
            setTimeoutResult({
              outcome: 'loss',
              title: 'Time Out',
              detail: 'White ran out of time. Black wins on time.',
            });

            return 0;
          }

          return value - 1;
        });
      } else {
        setBlackTime((value) => {
          if (value <= 1) {
            setTimeoutResult({
              outcome: 'win',
              title: 'You Win on Time!',
              detail: 'Black ran out of time. White wins on time.',
            });

            return 0;
          }

          return value - 1;
        });
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isUnlimited, game, gameOver]);

  // ============================================
  // RECORD COMPLETED MATCH
  // ============================================

  useEffect(() => {
    if (!gameOver || !result || recordedMatch.current === matchId) {
      return;
    }

    recordedMatch.current = matchId;
    setResignedResult(null);

    const audioOutcome =
      result.outcome === 'win'
        ? 'win'
        : result.outcome === 'loss'
          ? 'lose'
          : 'draw';

    if (playedResult.current !== matchId) {
      playedResult.current = matchId;

      if (!settings.muted) {
        playChessSound(audioOutcome);
      }
    }

    onGameEnd?.({
      matchId,
      mode,
      difficulty: isBotMode ? difficulty : null,
      playerColor: activePlayerColor,
      rated,
      timeControl,
      outcome: result.outcome,
      label: result.title,
      opponent: isBotMode ? opponentName : 'Local player',
      pgn: game.pgn(),
      moves: game.history().length,
    });
  }, [
    game,
    gameOver,
    result,
    matchId,
    onGameEnd,
    mode,
    isBotMode,
    difficulty,
    activePlayerColor,
    rated,
    opponentName,
    timeControl,
    settings.muted,
  ]);

  // ============================================
  // MOVE HANDLING
  // ============================================

  const commitMove = useCallback(
    (sourceSquare, targetSquare) => {
      if (
        !sourceSquare ||
        !targetSquare ||
        gameOver ||
        game.isGameOver() ||
        isBotThinking
      ) {
        return false;
      }

      if (isBotMode && game.turn() !== activePlayerColor) {
        return false;
      }

      const nextGame = new Chess(game.fen());

      try {
        const move = nextGame.move({
          from: sourceSquare,
          to: targetSquare,
          promotion: 'q',
        });

        if (!move) return false;

        setViewPly(null);
        setRightHighlights({});

        if (isBotMode && move.color === activePlayerColor) {
          setPrevPlayerFen(game.fen());
        }

        if (isCoachMode && move.color === activePlayerColor) {
          const opp = move.color === 'w' ? 'b' : 'w';
          const movedValue = PIECE_VALUES[move.piece] || 0;
          const capturedValue = move.captured ? PIECE_VALUES[move.captured] || 0 : 0;
          const attacked = nextGame.isAttacked(move.to, opp);
          const defended = nextGame.isAttacked(move.to, move.color);

          if (attacked && !defended && movedValue > capturedValue) {
            const candidate = findSafeCandidateMove(game, `${move.from}${move.to}`);
            setCoachGuidance({
              type: 'warning',
              text: `Watch out! ${move.san} leaves your ${PIECE_NAMES[move.piece]} on ${move.to} undefended.`,
              candidate,
            });
          } else if (nextGame.isCheck()) {
            setCoachGuidance({
              type: 'praise',
              text: `Sharp check with ${move.san}! Keep the initiative rolling.`,
              candidate: null,
            });
          } else if (nextGame.history().length <= 8) {
            setCoachGuidance({
              type: 'tip',
              text: `Good opening move (${move.san}). ${activeCoach.tips.opening}`,
              candidate: null,
            });
          } else {
            setCoachGuidance({
              type: 'tip',
              text: `${move.san} played. ${activeCoach.tips.middlegame}`,
              candidate: null,
            });
          }
        }

        setLastMove({
          from: move.from,
          to: move.to,
          color: move.color,
        });

        setGame(nextGame);

        if (!isBotMode) {
          setOrientation(nextGame.turn() === 'w' ? 'white' : 'black');
        }

        if (parsedClock.increment > 0) {
          if (move.color === 'w') setWhiteTime((t) => t + parsedClock.increment);
          else setBlackTime((t) => t + parsedClock.increment);
        }

        setStagedMove(null);

        if (!settings.muted) {
          playChessSound(move.captured ? 'capture' : 'move');
        }

        if (nextGame.isCheck() && !settings.muted) {
          playChessSound('check');
        }

        setSelectedSquare(null);

        return true;
      } catch {
        return false;
      }
    },
    [
      game,
      gameOver,
      isBotThinking,
      isBotMode,
      isCoachMode,
      activeCoach,
      activePlayerColor,
      parsedClock.increment,
      settings.muted,
    ]
  );

  const handleCoachUndo = useCallback(() => {
    if (!prevPlayerFen) return;
    try {
      const restored = new Chess(prevPlayerFen);
      setGame(restored);
      setLastMove(null);
      setViewPly(null);
      if (isCoachMode) {
        setCoachGuidance((prev) =>
          prev
            ? {
                ...prev,
                type: 'tip',
                text: prev.candidate
                  ? `Move undone! Try ${prev.candidate.san} (${prev.candidate.from}→${prev.candidate.to}) highlighted in green.`
                  : 'Move undone! Take your time and find a safer square.',
              }
            : null
        );
      }
      setPrevPlayerFen(null);
    } catch {
      // Ignore invalid restore
    }
  }, [prevPlayerFen, isCoachMode]);

  const attemptMove = useCallback(
    (sourceSquare, targetSquare) => {
      if (retryMode && analysisResults && reviewPly !== null) {
        const reviewedMove = analysisResults.moves[reviewPly];
        if (!reviewedMove) return false;
        const testGame = new Chess(reviewedMove.beforeFen);
        try {
          const tried = testGame.move({
            from: sourceSquare,
            to: targetSquare,
            promotion: 'q',
          });
          if (!tried) return false;
          const triedUci = `${tried.from}${tried.to}${tried.promotion || ''}`;
          if (reviewedMove.bestMove && triedUci.startsWith(reviewedMove.bestMove.slice(0, 4))) {
            setRetryFeedback({
              type: 'success',
              text: `🎯 Great find! ${tried.san} matches the engine's best move (${reviewedMove.bestMove}).`,
            });
            setRetryMode(false);
          } else {
            setRetryFeedback({
              type: 'hint',
              text: `${tried.san} is legal, but not the top move. Try again or toggle the best-move arrow (${reviewedMove.bestMove || 'N/A'}).`,
            });
          }
          return true;
        } catch {
          return false;
        }
      }

      if (settings.confirmMove && !isUnlimited && !gameOver && !isBotThinking) {
        const previewGame = new Chess(game.fen());
        try {
          const move = previewGame.move({
            from: sourceSquare,
            to: targetSquare,
            promotion: 'q',
          });
          if (!move) return false;
          setStagedMove({
            from: move.from,
            to: move.to,
            san: move.san,
            fen: previewGame.fen(),
          });
          setSelectedSquare(null);
          return true;
        } catch {
          return false;
        }
      }

      return commitMove(sourceSquare, targetSquare);
    },
    [
      retryMode,
      analysisResults,
      reviewPly,
      settings.confirmMove,
      isUnlimited,
      gameOver,
      isBotThinking,
      game,
      commitMove,
    ]
  );

  const onPieceDrop = useCallback(
    ({ sourceSquare, targetSquare }) => {
      if (retryMode) {
        return attemptMove(sourceSquare, targetSquare);
      }

      const isMyTurn = !isBotMode || game.turn() === activePlayerColor;

      if (!isMyTurn) {
        if (settings.enablePremoves !== false) {
          setPendingMove({
            from: sourceSquare,
            to: targetSquare,
          });
        }

        return false;
      }

      return attemptMove(sourceSquare, targetSquare);
    },
    [attemptMove, game, isBotMode, activePlayerColor, retryMode, settings.enablePremoves]
  );

  const onSquareRightClick = useCallback(({ square }) => {
    if (!square) return;
    setRightHighlights((prev) => {
      const curr = prev[square];
      const next = { ...prev };
      if (!curr) next[square] = 'yellow';
      else if (curr === 'yellow') next[square] = 'green';
      else if (curr === 'green') next[square] = 'red';
      else delete next[square];
      return next;
    });
  }, []);

  const onSquareClick = useCallback(
    ({ square }) => {
      if (!square) return;
      setRightHighlights({});

      if (retryMode && analysisResults && reviewPly !== null) {
        const reviewedMove = analysisResults.moves[reviewPly];
        if (!reviewedMove) return;
        const retryGame = new Chess(reviewedMove.beforeFen);
        if (selectedSquare && selectedSquare !== square) {
          const moved = attemptMove(selectedSquare, square);
          if (moved) {
            setSelectedSquare(null);
            return;
          }
        }
        const p = retryGame.get(square);
        if (p && p.color === retryGame.turn()) setSelectedSquare(square);
        else setSelectedSquare(null);
        return;
      }

      if (gameOver || viewPly !== null) return;

      const isMyTurn = !isBotMode || game.turn() === activePlayerColor;

      if (!isMyTurn) {
        if (settings.enablePremoves === false) return;
        if (selectedSquare && selectedSquare !== square) {
          setPendingMove({
            from: selectedSquare,
            to: square,
          });

          setSelectedSquare(null);
          return;
        }

        const piece = game.get(square);

        if (piece && piece.color === (isBotMode ? activePlayerColor : game.turn())) {
          setSelectedSquare(square);
        }

        return;
      }

      const piece = game.get(square);

      if (selectedSquare) {
        const moves = game.moves({
          square: selectedSquare,
          verbose: true,
        });

        const chosenMove = moves.find((move) => move.to === square);

        if (chosenMove) {
          attemptMove(selectedSquare, square);
          return;
        }
      }

      if (piece && piece.color === game.turn()) {
        setSelectedSquare(square);
      } else {
        setSelectedSquare(null);
      }
    },
    [
      game,
      gameOver,
      viewPly,
      isBotMode,
      activePlayerColor,
      selectedSquare,
      attemptMove,
      retryMode,
      analysisResults,
      reviewPly,
      settings.enablePremoves,
    ]
  );

  // ============================================
  // RESET / NEW GAME
  // ============================================

  const resetGame = (swapSides = false) => {
    const initialTime = parsedClock.initial;
    const fresh = new Chess();
    setStartFen(fresh.fen());
    const nextColor = swapSides ? (activePlayerColor === 'w' ? 'b' : 'w') : activePlayerColor;
    setActivePlayerColor(nextColor);

    setGame(fresh);
    setOrientation(nextColor === 'b' ? 'black' : 'white');
    setLastMove(null);
    setWhiteTime(initialTime);
    setBlackTime(initialTime);
    setTimeoutResult(null);
    setConfirmResign(false);
    setResignedResult(null);
    setStagedMove(null);
    setShareStatus('');
    setRightHighlights({});
    setViewPly(null);
    setLiveEvalCp(0);

    setMatchId(
      `${Date.now()}-${Math.random().toString(36).slice(2)}`
    );

    playedResult.current = '';

    setSelectedSquare(null);
    setPendingMove(null);

    setAnalysisLoading(false);
    setAnalysisError('');
    setShowAnalysis(false);
    setAnalysisResults(null);
    setReviewPly(null);
    setRetryMode(false);
    setRetryFeedback(null);
    setCoachGuidance(null);
    setPrevPlayerFen(null);
  };

  const handleShareResult = async () => {
    const accuracyText = analysisResults
      ? `White ${analysisResults.whiteAccuracy}% · Black ${analysisResults.blackAccuracy}%`
      : '';
    const openingLabel = currentOpening
      ? `${currentOpening.eco} · ${currentOpening.name}`
      : 'Standard Chess';

    // Generate & download crisp White & Yellow PNG result card
    try {
      const dataUrl = renderResultCardPng({
        title: displayResult?.title || 'Match Complete',
        detail: displayResult?.detail || '',
        playerName,
        opponentName,
        openingLabel,
        timeLabel: parsedClock.label,
        movesCount: game.history().length,
        accuracyText,
        boardMatrix: game.board(),
        darkSquare: activeBoardTheme.dark,
        lightSquare: activeBoardTheme.light,
      });
      if (dataUrl) {
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = `chess-master-result-${Date.now()}.png`;
        a.click();
        setShareStatus('✓ Saved PNG Card!');
      }
    } catch {
      const summary = `♟️ Chess Master — ${displayResult?.title || 'Match Complete'}\n${playerName} vs ${opponentName} (${parsedClock.label})\nOpening: ${openingLabel}\nMoves: ${game.history().length}`;
      navigator.clipboard?.writeText(summary).catch(() => {});
      setShareStatus('✓ Copied summary!');
    }
    window.setTimeout(() => setShareStatus(''), 2800);
  };

  const flipBoard = useCallback(() => {
    setOrientation((current) =>
      current === 'white' ? 'black' : 'white'
    );
  }, []);

  // Keyboard shortcuts: ArrowLeft/ArrowRight history step, F flip, Z undo
  useEffect(() => {
    const onKeyDown = (event) => {
      const tag = event.target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        event.target?.isContentEditable
      ) {
        return;
      }

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        if (positionSnapshots.length <= 1) return;
        setViewPly((curr) => {
          const base = curr === null ? positionSnapshots.length - 1 : curr;
          return Math.max(0, base - 1);
        });
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        if (viewPly === null) return;
        setViewPly((curr) => {
          if (curr === null) return null;
          const next = curr + 1;
          return next >= positionSnapshots.length - 1 ? null : next;
        });
      } else if (event.key === 'f' || event.key === 'F') {
        event.preventDefault();
        flipBoard();
      } else if ((event.key === 'z' || event.key === 'Z') && isBotMode && !gameOver) {
        event.preventDefault();
        handleCoachUndo();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [positionSnapshots.length, viewPly, flipBoard, isBotMode, gameOver, handleCoachUndo]);

  const handleNewGame = () => {
    if (!gameOver && game.history().length > 0) {
      if (settings.confirmResign === false) {
        confirmResignation();
      } else {
        setConfirmResign(true);
      }
    } else {
      resetGame();
    }
  };

  const confirmResignation = () => {
    if (recordedMatch.current === matchId) return;

    recordedMatch.current = matchId;

    const resignation = {
      outcome: 'loss',
      title: 'You Resigned',
      detail: 'You resigned this match. Your opponent wins.',
    };

    setResignedResult(resignation);
    setConfirmResign(false);

    if (!settings.muted) {
      playChessSound('lose');
    }

    onGameEnd?.({
      matchId,
      mode,
      difficulty: isBotMode ? difficulty : null,
      timeControl,
      outcome: 'loss',
      label: 'Resigned',
      opponent: opponentName,
      pgn: game.pgn(),
      moves: game.history().length,
    });
  };

  // ============================================
  // FREE PRO GAME REVIEW (STOCKFISH 19 LITE)
  // ============================================

  const handleAnalyzeGame = useCallback(async () => {
    setAnalysisLoading(true);
    setAnalysisError('');
    setShowAnalysis(true);
    setAnalysisResults(null);
    setReviewPly(null);
    setRetryMode(false);
    setRetryFeedback(null);

    try {
      const history = game.history({ verbose: true });

      if (!history.length) {
        setAnalysisResults({
          moves: [],
          counts: {},
          whiteAccuracy: 100,
          blackAccuracy: 100,
          blunders: 0,
          mistakes: 0,
          inaccuracies: 0,
          bestMove: null,
        });

        return;
      }

      const replayGame = new Chess(startFen);
      const fens = [replayGame.fen()];

      for (let index = 0; index < history.length; index++) {
        const move = history[index];
        const cleanMove = {
          from: move.from,
          to: move.to,
          promotion: move.promotion || 'q',
        };

        try {
          replayGame.move(cleanMove);
        } catch (error) {
          console.error('Failed to replay move:', move, error);
        }

        fens.push(replayGame.fen());
      }

      const evaluations = await analysePositionsWithStockfish(fens, 6);
      const reviewedMoves = [];
      const whiteAccList = [];
      const blackAccList = [];

      function whiteScore(score, fen) {
        const sideToMove = fen.split(' ')[1];
        return sideToMove === 'w' ? score : -score;
      }

      for (let index = 0; index < history.length; index++) {
        const move = history[index];
        const before = evaluations[index];
        const after = evaluations[index + 1];
        const beforeWhite = whiteScore(before.score, fens[index]);
        const afterWhite = whiteScore(after.score, fens[index + 1]);

        const mover = move.color;
        const moverBefore = mover === 'w' ? beforeWhite : -beforeWhite;
        const moverAfter = mover === 'w' ? afterWhite : -afterWhite;
        const drop = moverBefore - moverAfter;

        const winBefore = cpToWinPercent(moverBefore);
        const winAfter = cpToWinPercent(moverAfter);
        const acc = moveAccuracy(winBefore, winAfter);
        if (mover === 'w') whiteAccList.push(acc);
        else blackAccList.push(acc);

        const uci = `${move.from}${move.to}${move.promotion || ''}`;
        const classification = classifyMove({
          uci,
          bestMove: before.bestMove,
          drop,
          moverBefore,
          moverAfter,
          captured: Boolean(move.captured),
        });

        reviewedMoves.push({
          ply: index,
          moveNumber: Math.floor(index / 2) + 1,
          color: mover === 'w' ? 'White' : 'Black',
          san: move.san,
          from: move.from,
          to: move.to,
          beforeFen: fens[index],
          afterFen: fens[index + 1],
          whiteEval: afterWhite,
          bestMove: before.bestMove,
          evaluationDrop: Math.max(0, Math.round(drop)),
          classification,
        });
      }

      const counts = reviewedMoves.reduce((acc, item) => {
        acc[item.classification] = (acc[item.classification] || 0) + 1;
        return acc;
      }, {});

      const avg = (arr) =>
        arr.length ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : 100;

      setAnalysisResults({
        moves: reviewedMoves,
        counts,
        whiteAccuracy: avg(whiteAccList),
        blackAccuracy: avg(blackAccList),
        blunders: counts.Blunder || 0,
        mistakes: counts.Mistake || 0,
        inaccuracies: counts.Inaccuracy || 0,
        bestMove:
          reviewedMoves.find((move) => move.bestMove)?.bestMove || null,
      });
      setReviewPly(reviewedMoves.length - 1);
    } catch (error) {
      console.error('Game analysis failed:', error);
      setAnalysisError(
        'Unable to finish the analysis. Please try again.'
      );
    } finally {
      setAnalysisLoading(false);
    }
  }, [game, startFen]);

  useEffect(() => {
    if (reviewPgn && !reviewAutoTriggered.current) {
      reviewAutoTriggered.current = true;
      handleAnalyzeGame();
    }
  }, [reviewPgn, handleAnalyzeGame]);

  // ============================================
  // DISPLAY VALUES
  // ============================================

  const status = timeoutResult
    ? timeoutResult.detail
    : game.isGameOver()
      ? result?.detail
      : game.isCheck()
        ? `${game.turn() === 'w' ? 'White' : 'Black'} is in check!`
        : isBotThinking
          ? 'Stockfish is calculating…'
          : `${game.turn() === 'w' ? 'White' : 'Black'} to move`;

  const arrowStart = lastMove
    ? squareCenter(lastMove.from, orientation)
    : null;

  const arrowEnd = lastMove
    ? squareCenter(lastMove.to, orientation)
    : null;

  const arrowColor = lastMove?.color === 'b' ? '#3159a8' : '#e5b93f';

  const checkmatedKingSquare = game.isCheckmate()
    ? game
        .board()
        .flat()
        .find(
          (piece) => piece?.type === 'k' && piece.color === game.turn()
        )?.square
    : null;

  const checkmatedKingCenter = checkmatedKingSquare
    ? squareCenter(checkmatedKingSquare, orientation)
    : null;

  const timeLabel = parsedClock.label;

  const activeReviewMove =
    showAnalysis && analysisResults && reviewPly !== null
      ? analysisResults.moves[reviewPly] || null
      : null;

  const displayedFen = retryMode && activeReviewMove
    ? activeReviewMove.beforeFen
    : activeReviewMove
      ? activeReviewMove.afterFen
      : viewPly !== null && positionSnapshots[viewPly]
        ? positionSnapshots[viewPly]
        : stagedMove
          ? stagedMove.fen
          : game.fen();

  const checkedKingSquare = useMemo(() => {
    if (!game.isCheck() || viewPly !== null || activeReviewMove) return null;
    return (
      game
        .board()
        .flat()
        .find((piece) => piece?.type === 'k' && piece.color === game.turn())
        ?.square || null
    );
  }, [game, viewPly, activeReviewMove]);

  const effectiveEvalCp = activeReviewMove ? activeReviewMove.whiteEval : liveEvalCp;
  const evalWhitePercent = Math.max(
    5,
    Math.min(95, Math.round(cpToWinPercent(effectiveEvalCp)))
  );
  const evalLabel =
    Math.abs(effectiveEvalCp) >= 9000
      ? `M${Math.max(1, 10000 - Math.abs(effectiveEvalCp))}`
      : `${effectiveEvalCp >= 0 ? '+' : ''}${(effectiveEvalCp / 100).toFixed(1)}`;

  const combinedSquareStyles = useMemo(() => {
    const styles = {};
    // 1. Last move from/to highlights
    if (settings.highlightLastMove !== false && !activeReviewMove && viewPly === null && lastMove) {
      styles[lastMove.from] = { backgroundColor: 'rgba(234, 179, 8, 0.34)' };
      styles[lastMove.to] = { backgroundColor: 'rgba(234, 179, 8, 0.44)' };
    }
    // 2. Pulsing ring on checked king
    if (checkedKingSquare) {
      styles[checkedKingSquare] = {
        backgroundColor: 'rgba(220, 38, 38, 0.42)',
        boxShadow: 'inset 0 0 0 4px #dc2626, 0 0 14px rgba(220, 38, 38, 0.72)',
      };
    }
    // 3. Coach candidate suggestion highlight
    if (isCoachMode && coachGuidance?.candidate) {
      styles[coachGuidance.candidate.from] = { backgroundColor: 'rgba(34, 197, 94, 0.45)' };
      styles[coachGuidance.candidate.to] = {
        backgroundColor: 'rgba(34, 197, 94, 0.3)',
        boxShadow: 'inset 0 0 0 3px #16a34a',
      };
    }
    // 4. Right-click custom square highlights
    const colorMap = {
      yellow: 'rgba(234, 179, 8, 0.55)',
      green: 'rgba(34, 197, 94, 0.5)',
      red: 'rgba(239, 68, 68, 0.52)',
    };
    for (const [sq, col] of Object.entries(rightHighlights)) {
      styles[sq] = { backgroundColor: colorMap[col] };
    }
    return styles;
  }, [
    settings.highlightLastMove,
    activeReviewMove,
    viewPly,
    lastMove,
    checkedKingSquare,
    isCoachMode,
    coachGuidance,
    rightHighlights,
  ]);

  const bestMoveArrow =
    activeReviewMove && showBestArrow && activeReviewMove.bestMove && activeReviewMove.bestMove.length >= 4
      ? {
          start: squareCenter(activeReviewMove.bestMove.slice(0, 2), orientation),
          end: squareCenter(activeReviewMove.bestMove.slice(2, 4), orientation),
        }
      : null;

  const legalMoves = selectedSquare
    ? game.moves({ square: selectedSquare, verbose: true })
    : [];

  // ============================================
  // RENDER
  // ============================================

  return (
    <main
      className={`chess-page chess-clean theme-${theme}`}
      style={{
        minHeight: '100vh',
        background: 'var(--bg-app)',
        color: 'var(--text-primary)',
      }}
    >
      <AudioPlayer
        enabled={!settings.muted}
        volume={Math.max(
          0,
          Math.min(100, Number(settings.volume ?? 70))
        ) / 100}
      />

      <div className="chess-shell">
        <header className="chess-topbar clean-topbar">
          <a
            href="#menu"
            className="chess-brand clean-brand"
            onClick={(event) => {
              event.preventDefault();
              onBack?.();
            }}
          >
            <div className="brand-mark">♞</div>

            <div>
              <span className="brand-eyebrow">
                CHESS MASTER · LEVEL {Math.min(100, Math.max(1, level))}
              </span>

              <h1>The Chess Arena</h1>
            </div>
          </a>

          <div className="chess-topbar-controls">
            {currentOpening && (
              <span className="opening-header-badge" title={currentOpening.name}>
                📖 {currentOpening.eco} · {currentOpening.name}
              </span>
            )}

            <button
              type="button"
              className={`header-icon-btn ${showEvalBar ? 'is-active' : ''}`}
              onClick={() => setShowEvalBar((v) => !v)}
              title="Toggle Live Evaluation Bar"
            >
              📊 Eval
            </button>

            {onToggleMute && (
              <button
                type="button"
                className="header-icon-btn"
                onClick={onToggleMute}
                aria-label={settings.muted ? 'Unmute audio' : 'Mute audio'}
                title={settings.muted ? 'Unmute sound' : 'Mute sound'}
              >
                {settings.muted ? '🔇' : '🔊'}
              </button>
            )}

            <div className="game-mode-pill">
              <span className="mode-dot" />

              {isCoachMode
                ? `COACH ${activeCoach.name.toUpperCase()}`
                : isBotMode
                  ? `STOCKFISH ${difficulty.toUpperCase()}`
                  : 'PLAY WITH FRIEND'}{' '}
              · {timeLabel}
            </div>
          </div>
        </header>

        <section
          className={`clean-game-layout ${
            showResultPanel ? 'has-game-result' : ''
          }`}
        >
          {/* =====================================
              CHESSBOARD COLUMN
          ====================================== */}

          <section className="board-column">
            <div className="chess-arena-row">
              <aside className="side-clock side-clock-black">
                <Clock
                  name={isBotMode ? opponentName : 'Black'}
                  seconds={blackTime}
                  active={game.turn() === 'b' && !gameOver}
                  side="black"
                  unlimited={isUnlimited}
                />
              </aside>

              <div className="board-frame clean-board-frame">
                <div className="board-topline">
                  <span className="board-live-dot" />

                  {gameOver
                    ? 'MATCH COMPLETED'
                    : isBotThinking
                      ? 'STOCKFISH IS THINKING'
                      : 'LIVE MATCH'}

                  <span className="board-coordinates">
                    {currentOpening ? `${currentOpening.eco} · ${currentOpening.name}` : '8 × 8 BOARD'}
                  </span>
                </div>

                <div className="board-inner clean-board-inner board-with-eval">
                  {showEvalBar && (
                    <div
                      className="live-eval-bar"
                      title={`Evaluation: ${evalLabel}`}
                      aria-label={`Position evaluation ${evalLabel}`}
                    >
                      <div
                        className="live-eval-white"
                        style={{ height: `${evalWhitePercent}%` }}
                      />
                      <span className="live-eval-label">{evalLabel}</span>
                    </div>
                  )}

                  <div
                    className="chess-svg-board"
                    style={{
                      width: boardWidth,
                      maxWidth: '100%',
                      position: 'relative',
                    }}
                  >
                    <Chessboard
                      options={{
                        position: displayedFen,
                        onPieceDrop,
                        onSquareClick,
                        onSquareRightClick,
                        allowDrawingArrows: true,
                        clearArrowsOnClick: true,
                        boardOrientation: orientation,
                        boardStyle: {
                          width: boardWidth,
                          maxWidth: '100%',
                          borderRadius: '4px',
                        },
                        allowDragging: retryMode || (viewPly === null && !gameOver && !isBotThinking),
                        showNotation: settings.showCoordinates !== false,
                        animationDurationInMs:
                          settings.animationSpeed === 'instant'
                            ? 0
                            : settings.animationSpeed === 'smooth'
                              ? 320
                              : 180,

                        // Dynamic board theme colors
                        darkSquareStyle: {
                          backgroundColor: activeBoardTheme.dark,
                        },

                        lightSquareStyle: {
                          backgroundColor: activeBoardTheme.light,
                        },

                        squareStyles: combinedSquareStyles,

                        // Dynamic piece theme
                        pieces: customPieces,
                      }}
                    />

                    {/* Board overlays */}
                    <svg
                      className="chess-move-arrow-overlay"
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                      style={{
                        position: 'absolute',
                        inset: 0,
                        width: '100%',
                        height: '100%',
                        pointerEvents: 'none',
                        zIndex: 30,
                      }}
                    >
                      <defs>
                        <marker
                          id="last-move-arrowhead"
                          markerWidth="5"
                          markerHeight="5"
                          refX="4"
                          refY="2.5"
                          orient="auto"
                          markerUnits="userSpaceOnUse"
                        >
                          <path
                            d="M0,0 L5,2.5 L0,5 z"
                            fill={arrowColor}
                          />
                        </marker>

                        <marker
                          id="best-move-arrowhead"
                          markerWidth="5"
                          markerHeight="5"
                          refX="4"
                          refY="2.5"
                          orient="auto"
                          markerUnits="userSpaceOnUse"
                        >
                          <path d="M0,0 L5,2.5 L0,5 z" fill="#22c55e" />
                        </marker>

                        <filter
                          id="checkmated-king-glow"
                          x="-100%"
                          y="-100%"
                          width="300%"
                          height="300%"
                        >
                          <feGaussianBlur
                            stdDeviation="2.2"
                            result="blur"
                          />

                          <feMerge>
                            <feMergeNode in="blur" />
                            <feMergeNode in="SourceGraphic" />
                          </feMerge>
                        </filter>
                      </defs>

                      {/* Last move arrow */}
                      {settings.highlightLastMove !== false && !activeReviewMove && lastMove && arrowStart && arrowEnd && (
                        <line
                          x1={arrowStart.x}
                          y1={arrowStart.y}
                          x2={arrowEnd.x}
                          y2={arrowEnd.y}
                          stroke={arrowColor}
                          strokeWidth="1.3"
                          strokeLinecap="round"
                          strokeOpacity=".78"
                          markerEnd="url(#last-move-arrowhead)"
                        />
                      )}

                      {/* Best-move suggestion arrow during Pro Review */}
                      {bestMoveArrow && (
                        <line
                          x1={bestMoveArrow.start.x}
                          y1={bestMoveArrow.start.y}
                          x2={bestMoveArrow.end.x}
                          y2={bestMoveArrow.end.y}
                          stroke="#22c55e"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                          strokeOpacity=".88"
                          markerEnd="url(#best-move-arrowhead)"
                        />
                      )}

                      {/* Red checkmated king square */}
                      {checkmatedKingCenter && (
                        <>
                          <rect
                            x={checkmatedKingCenter.x - 6.25}
                            y={checkmatedKingCenter.y - 6.25}
                            width="12.5"
                            height="12.5"
                            rx="1.2"
                            fill="rgba(239, 35, 55, 0.58)"
                            stroke="#ff263f"
                            strokeWidth="1.5"
                            filter="url(#checkmated-king-glow)"
                          />

                          <circle
                            cx={checkmatedKingCenter.x}
                            cy={checkmatedKingCenter.y}
                            r="5.2"
                            fill="none"
                            stroke="#ff5361"
                            strokeWidth="1.1"
                            filter="url(#checkmated-king-glow)"
                          />
                        </>
                      )}

                      {/* Selected square */}
                      {selectedSquare && (
                        <rect
                          x={
                            squareCenter(selectedSquare, orientation).x -
                            6.25
                          }
                          y={
                            squareCenter(selectedSquare, orientation).y -
                            6.25
                          }
                          width="12.5"
                          height="12.5"
                          fill="rgba(244, 197, 66, 0.4)"
                        />
                      )}

                      {/* Legal move indicators */}
                      {settings.showLegalMoves !== false &&
                        legalMoves.map((move, index) => {
                          const center = squareCenter(
                            move.to,
                            orientation
                          );

                          const piece = game.get(move.to);

                          const isCapture =
                            piece !== null &&
                            piece.color !== game.turn();

                          if (isCapture) {
                            return (
                              <circle
                                key={`capture-${index}`}
                                cx={center.x}
                                cy={center.y}
                                r="4.5"
                                fill="none"
                                stroke="rgba(239, 68, 68, 0.9)"
                                strokeWidth="1.2"
                              />
                            );
                          }

                          return (
                            <circle
                              key={`move-${index}`}
                              cx={center.x}
                              cy={center.y}
                              r="1.6"
                              fill="rgba(34, 197, 94, 0.9)"
                            />
                          );
                        })}
                    </svg>
                  </div>
                </div>
              </div>

              <aside className="side-clock side-clock-white">
                <Clock
                  name={isBotMode ? playerName : 'White'}
                  seconds={whiteTime}
                  active={game.turn() === 'w' && !gameOver}
                  side="white"
                  unlimited={isUnlimited}
                />
              </aside>
            </div>

            {/* Guided Coach Mode Bar */}
            {isCoachMode && (
              <div
                className={`coach-mode-bar ${coachGuidance?.type === 'warning' ? 'is-warning' : ''}`}
                role="status"
                aria-live="polite"
              >
                <CoachPortrait coachId={activeCoach.id} size={36} />
                <div className="coach-mode-copy">
                  <strong>Coach {activeCoach.name}</strong>
                  <span>
                    {coachGuidance?.text ||
                      `${activeCoach.greeting} Make your first move and I’ll guide you live!`}
                  </span>
                </div>
                {prevPlayerFen && !gameOver && (
                  <button
                    type="button"
                    className="coach-undo-btn"
                    onClick={handleCoachUndo}
                  >
                    ↩ Undo &amp; Try Better
                  </button>
                )}
              </div>
            )}

            {/* Confirm Move Bar (optional setting for timed games) */}
            {stagedMove && (
              <div className="confirm-move-bar" role="region" aria-label="Confirm move">
                <span>Confirm move <strong>{stagedMove.san}</strong>?</span>
                <div className="confirm-move-actions">
                  <button
                    type="button"
                    className="confirm-move-yes"
                    onClick={() => commitMove(stagedMove.from, stagedMove.to)}
                  >
                    ✓ Confirm
                  </button>
                  <button
                    type="button"
                    className="confirm-move-no"
                    onClick={() => setStagedMove(null)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* Game status */}
            <div
              className={`game-status clean-status ${
                gameOver
                  ? 'status-finished'
                  : game.isCheck()
                    ? 'status-check'
                    : ''
              }`}
              role="status"
              aria-live="polite"
            >
              <div className="status-icon">
                {gameOver
                  ? '✦'
                  : game.isCheck()
                    ? '!'
                    : isBotThinking
                      ? '◌'
                      : '♟'}
              </div>

              <div className="status-copy">
                <span className="status-label">
                  {gameOver
                    ? 'FINAL RESULT'
                    : game.isCheck()
                      ? 'KING IN DANGER'
                      : 'CURRENT STATUS'}
                </span>

                <strong>{status}</strong>
              </div>

              {isBotThinking && <span className="thinking-pulse" />}
            </div>

            {/* Clickable Move History Navigation Strip */}
            {historyList.length > 0 && (
              <div className="move-history-strip" aria-label="Move history navigation">
                <button
                  type="button"
                  className={`move-hist-chip ${viewPly === 0 ? 'is-active' : ''}`}
                  onClick={() => setViewPly(0)}
                >
                  Start
                </button>
                {historyList.map((m, idx) => {
                  const ply = idx + 1;
                  const isCurrent =
                    viewPly === ply || (viewPly === null && ply === historyList.length);
                  return (
                    <button
                      key={`${ply}-${m.san}`}
                      type="button"
                      className={`move-hist-chip ${isCurrent ? 'is-active' : ''}`}
                      onClick={() =>
                        setViewPly(ply === historyList.length ? null : ply)
                      }
                    >
                      {idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ` : ''}
                      {m.san}
                    </button>
                  );
                })}
                {viewPly !== null && (
                  <button
                    type="button"
                    className="move-hist-live"
                    onClick={() => setViewPly(null)}
                  >
                    ● Live
                  </button>
                )}
              </div>
            )}

            {/* Board actions */}
            <div className="board-actions clean-actions">
              <button
                className="action-btn action-primary"
                type="button"
                onClick={handleNewGame}
              >
                <span>↻</span> New Game
              </button>

              <button
                className="action-btn action-secondary"
                type="button"
                onClick={flipBoard}
              >
                <span>⇅</span> Flip Board
              </button>
            </div>
          </section>

          {/* =====================================
              MATCH COMPLETE SIDE PANEL
              No full-screen game-over overlay.
          ====================================== */}

          {showResultPanel && displayResult && (
            <aside
              className={`game-result-panel result-${displayResult.outcome}`}
              aria-live="polite"
              aria-labelledby="game-result-title"
            >
              <div className="result-panel-topline">
                <span className="result-panel-icon">
                  {displayResult.outcome === 'win'
                    ? '♔'
                    : displayResult.outcome === 'loss'
                      ? '♚'
                      : '½'}
                </span>

                <span className="result-panel-status">
                  MATCH COMPLETE
                </span>

                <span
                  className={`result-outcome-badge ${displayResult.outcome}`}
                >
                  {displayResult.outcome.toUpperCase()}
                </span>
              </div>

              <p className="menu-eyebrow">THE CHESS ARENA</p>

              <h2 id="game-result-title">
                {displayResult.title}
              </h2>

              <p className="result-panel-detail">
                {displayResult.detail}
              </p>

              <div className="result-panel-stats">
                <div>
                  <span>Moves played</span>
                  <strong>{game.history().length}</strong>
                </div>

                <div>
                  <span>Opponent</span>
                  <strong>
                    {isBotMode
                      ? `Stockfish ${
                          difficulty[0].toUpperCase() +
                          difficulty.slice(1)
                        }`
                      : 'Local player'}
                  </strong>
                </div>

                <div>
                  <span>Time control</span>
                  <strong>{timeLabel}</strong>
                </div>
              </div>

              <div className="result-panel-actions">
                <button
                  className="analyze-game-button"
                  type="button"
                  onClick={handleAnalyzeGame}
                  disabled={analysisLoading}
                >
                  {analysisLoading
                    ? 'Reviewing…'
                    : '⚡ Free Pro Review'}
                </button>

                <button
                  className="action-btn action-secondary share-result-button"
                  type="button"
                  onClick={handleShareResult}
                >
                  {shareStatus || '🖼️ Share Result Card'}
                </button>

                <button
                  className="action-btn action-primary"
                  type="button"
                  onClick={() => resetGame(true)}
                >
                  ↻ Rematch (Swap Sides)
                </button>

                <button
                  className="action-btn action-secondary"
                  type="button"
                  onClick={onBack}
                >
                  Back to Menu
                </button>
              </div>

              {analysisLoading && (
                <p className="result-analysis-hint">
                  Stockfish is reviewing your moves…
                </p>
              )}
            </aside>
          )}
        </section>
      </div>

      {/* Resignation confirmation only.
          This is not the Game Over result modal. */}
      {confirmResign && (
        <div className="overlay-backdrop">
          <section
            className="game-result-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="resign-title"
          >
            <div className="result-emblem loss">♚</div>

            <p className="menu-eyebrow">START A FRESH MATCH</p>

            <h2 id="resign-title">Leave this game?</h2>

            <p>
              Starting a new game now will count this unfinished match
              as a resignation and record a loss.
            </p>

            <div className="result-actions">
              <button
                className="action-btn action-primary"
                onClick={confirmResignation}
              >
                Resign Match
              </button>

              <button
                className="action-btn action-secondary"
                onClick={() => setConfirmResign(false)}
              >
                Keep Playing
              </button>
            </div>
          </section>
        </div>
      )}

      {/* =====================================
          POST-GAME ANALYSIS PANEL
      ====================================== */}

      {showAnalysis && (
        <section className="game-analysis-panel">
          <header className="game-analysis-header">
            <div>
              <span className="analysis-eyebrow">
                POST-GAME REVIEW
              </span>

              <h2>♟️ Game Analysis</h2>
            </div>

            <button
              type="button"
              onClick={() => setShowAnalysis(false)}
              aria-label="Close game analysis"
            >
              ✕
            </button>
          </header>

          {analysisLoading && (
            <p className="analysis-status">
              Stockfish is reviewing your moves. This may take a while...
            </p>
          )}

          {analysisError && (
            <p className="analysis-error">{analysisError}</p>
          )}

          {analysisResults && (
            <>
              {/* ACCURACY % SCORE CARDS */}
              <div className="pro-accuracy-grid">
                <div className="pro-accuracy-card">
                  <span>WHITE ACCURACY</span>
                  <strong>{analysisResults.whiteAccuracy}%</strong>
                </div>
                <div className="pro-accuracy-card">
                  <span>BLACK ACCURACY</span>
                  <strong>{analysisResults.blackAccuracy}%</strong>
                </div>
              </div>

              {/* INTERACTIVE EVALUATION GRAPH */}
              {analysisResults.moves.length > 0 && (
                <div className="pro-eval-graph-wrap">
                  <div className="pro-eval-graph-head">
                    <span>EVALUATION GRAPH (CLICK ANY MOVE)</span>
                    <label className="pro-arrow-toggle">
                      <input
                        type="checkbox"
                        checked={showBestArrow}
                        onChange={(e) => setShowBestArrow(e.target.checked)}
                      />
                      <span>Best-move arrow</span>
                    </label>
                  </div>
                  <svg
                    className="pro-eval-svg"
                    viewBox={`0 0 ${Math.max(120, analysisResults.moves.length * 16)} 80`}
                    preserveAspectRatio="none"
                  >
                    <line x1="0" y1="40" x2={Math.max(120, analysisResults.moves.length * 16)} y2="40" stroke="rgba(255,255,255,0.18)" strokeDasharray="3 3" />
                    <polyline
                      fill="none"
                      stroke="#e5b93f"
                      strokeWidth="2"
                      points={analysisResults.moves
                        .map((m, idx) => {
                          const x = idx * 16 + 8;
                          const clamped = Math.max(-600, Math.min(600, m.whiteEval));
                          const y = 40 - (clamped / 600) * 34;
                          return `${x},${y}`;
                        })
                        .join(' ')}
                    />
                    {analysisResults.moves.map((m, idx) => {
                      const x = idx * 16 + 8;
                      const clamped = Math.max(-600, Math.min(600, m.whiteEval));
                      const y = 40 - (clamped / 600) * 34;
                      const isSelected = reviewPly === idx;
                      const meta = CLASS_META[m.classification] || CLASS_META.Good;
                      return (
                        <circle
                          key={`pt-${idx}`}
                          cx={x}
                          cy={y}
                          r={isSelected ? 5 : 3.2}
                          fill={meta.color}
                          stroke={isSelected ? '#ffffff' : 'none'}
                          strokeWidth={isSelected ? 1.5 : 0}
                          style={{ cursor: 'pointer' }}
                          onClick={() => {
                            setReviewPly(idx);
                            setRetryMode(false);
                            setRetryFeedback(null);
                          }}
                        />
                      );
                    })}
                  </svg>
                </div>
              )}

              {/* STEPPER & RETRY MISTAKE BAR */}
              {activeReviewMove && (
                <div className="pro-review-controls">
                  <div className="pro-review-nav">
                    <button
                      type="button"
                      onClick={() => {
                        setReviewPly((p) => Math.max(0, (p ?? 0) - 1));
                        setRetryMode(false);
                        setRetryFeedback(null);
                      }}
                      disabled={reviewPly <= 0}
                    >
                      ← Prev
                    </button>
                    <span>
                      Move {activeReviewMove.moveNumber} ({activeReviewMove.color}):{' '}
                      <strong>{activeReviewMove.san}</strong>{' '}
                      <em style={{ color: (CLASS_META[activeReviewMove.classification] || CLASS_META.Good).color }}>
                        {activeReviewMove.classification}
                      </em>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setReviewPly((p) =>
                          Math.min(analysisResults.moves.length - 1, (p ?? 0) + 1)
                        );
                        setRetryMode(false);
                        setRetryFeedback(null);
                      }}
                      disabled={reviewPly >= analysisResults.moves.length - 1}
                    >
                      Next →
                    </button>
                  </div>

                  {['Inaccuracy', 'Mistake', 'Miss', 'Blunder'].includes(activeReviewMove.classification) && (
                    <button
                      type="button"
                      className={`pro-retry-btn ${retryMode ? 'is-active' : ''}`}
                      onClick={() => {
                        setRetryMode((v) => !v);
                        setRetryFeedback(null);
                        setSelectedSquare(null);
                      }}
                    >
                      {retryMode ? 'Exit Retry Mode' : '🎯 Retry Mistake on Board'}
                    </button>
                  )}

                  {retryFeedback && (
                    <p className={`pro-retry-feedback feedback-${retryFeedback.type}`}>
                      {retryFeedback.text}
                    </p>
                  )}
                </div>
              )}

              {/* 9-CLASSIFICATION BADGE SUMMARY */}
              <div className="pro-class-summary">
                {Object.entries(CLASS_META).map(([label, meta]) => {
                  const count = analysisResults.counts?.[label] || 0;
                  if (!count) return null;
                  return (
                    <span
                      key={label}
                      className="pro-class-chip"
                      style={{ borderColor: meta.color, color: meta.color }}
                    >
                      <b>{meta.icon}</b> {label}: {count}
                    </span>
                  );
                })}
              </div>

              <div className="analysis-moves">
                {analysisResults.moves.map((move, index) => {
                  const meta = CLASS_META[move.classification] || CLASS_META.Good;
                  return (
                    <button
                      type="button"
                      key={`${move.moveNumber}-${move.color}-${index}`}
                      className={`analysis-move analysis-${move.classification.toLowerCase()} ${reviewPly === index ? 'is-selected' : ''}`}
                      onClick={() => {
                        setReviewPly(index);
                        setRetryMode(false);
                        setRetryFeedback(null);
                      }}
                    >
                      <span>
                        {move.moveNumber}. {move.color}
                      </span>

                      <strong>{move.san}</strong>

                      <span style={{ color: meta.color, fontWeight: 700 }}>
                        {meta.icon} {move.classification}
                      </span>

                      <small>Best: {move.bestMove || '—'}</small>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}
      <CoachDrawer
        coachId={coachId}
        context="game"
        movesCount={game.history().length}
        isCheck={game.isCheck()}
        gameOver={gameOver}
        openingName={currentOpening?.name || null}
      />
    </main>
  );
}
