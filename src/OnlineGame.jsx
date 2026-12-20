import { useState, useEffect, useCallback, useRef, useMemo } from 'react';

import {
  arrayUnion,
  doc,
  onSnapshot,
  updateDoc,
  runTransaction,
} from 'firebase/firestore';

import { db } from './firebase';
import { Chess } from 'chess.js';
import { Chessboard } from 'react-chessboard';
import AudioPlayer from './AudioPlayer';
import { playChessSound } from './audioEngine';
import { PIECE_THEMES, BOARD_THEMES } from './themes';
import './OnlineGame.css';

function generateRoomId(length = 8) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

export default function OnlineGame({
  roomId: roomIdProp = null,
  user,
  onBack,
  onGameEnd,
  onRoomCreated,
  selectedPieces = 'Classic',
  selectedBoard = 'Sage',
  settings = {},
}) {
  const [localRoomId, setLocalRoomId] = useState(
    () =>
      roomIdProp ||
      new URLSearchParams(window.location.search).get('room')
  );

  const roomId = roomIdProp || localRoomId;

  // Selected chess appearance
  const activePieceTheme =
    PIECE_THEMES[selectedPieces] || PIECE_THEMES.Classic;

  const activeBoardTheme =
    BOARD_THEMES[selectedBoard] || BOARD_THEMES.Sage;

  // Custom chess piece images
  const customPieces = useMemo(() => {
    return Object.fromEntries(
      Object.entries(activePieceTheme.pieces).map(([piece, image]) => [
        piece,
        () => (
          <img
            src={image}
            alt={piece}
            draggable={false}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              pointerEvents: 'none',
              userSelect: 'none',
            }}
          />
        ),
      ])
    );
  }, [activePieceTheme]);

  const [gameData, setGameData] = useState(null);
  const [game, setGame] = useState(() => new Chess());
  const [lastMove, setLastMove] = useState(null);
  
  const [boardWidth, setBoardWidth] = useState(320);
  const [busy, setBusy] = useState(false);
  const [movePending, setMovePending] = useState(false);
  const [message, setMessage] = useState('');

  const [chatText, setChatText] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const [chatError, setChatError] = useState('');

  const chatEndRef = useRef(null);
  const pendingRef = useRef(false);
  const completedMatchRef = useRef('');

  useEffect(() => {
    const resize = () => {
      setBoardWidth(
        Math.max(
          220,
          Math.min(480, window.innerWidth - 50, window.innerHeight - 300)
        )
      );
    };

    resize();
    window.addEventListener('resize', resize);

    return () => window.removeEventListener('resize', resize);
  }, []);

  const createRoom = async () => {
    if (!user?.uid || busy) return;

    setBusy(true);
    setMessage('');

    try {
      let newRoomId = '';

      for (let attempt = 0; attempt < 5; attempt += 1) {
        const candidate = generateRoomId(8);

        const created = await runTransaction(db, async (transaction) => {
          const roomRef = doc(db, 'games', candidate);
          const snapshot = await transaction.get(roomRef);

          if (snapshot.exists()) return false;

          transaction.set(roomRef, {
            fen: new Chess().fen(),
            history: [],
            status: 'waiting',
            chat: [],
            players: {
              [user.uid]: {
                color: 'w',
                name: user.name || 'White Player',
              },
            },
            createdAt: new Date(),
          });

          return true;
        });

        if (created) {
          newRoomId = candidate;
          break;
        }
      }

      if (!newRoomId) {
        throw new Error('Could not generate a unique room ID. Please try again.');
      }

      const url = new URL(window.location.href);
      url.searchParams.set('room', newRoomId);

      window.history.replaceState({}, '', url);

      setLocalRoomId(newRoomId);
      onRoomCreated?.(newRoomId);
    } catch (error) {
      console.error('Unable to create the online room:', error);
      setMessage(
        error.message ||
          'The room could not be created. Check your connection and Firestore permissions, then try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!roomId || !user?.uid) return undefined;

    let cancelled = false;
    const roomRef = doc(db, 'games', roomId);

    runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(roomRef);

      if (!snapshot.exists()) {
        throw new Error(
          'This room does not exist. Check the invitation link.'
        );
      }

      const data = snapshot.data();
      const players = data.players || {};

      if (players[user.uid]) return;

      if (data.status !== 'waiting' || Object.keys(players).length >= 2) {
        throw new Error(
          'This room has already started or is full. Ask your friend to create a new room.'
        );
      }

      transaction.update(roomRef, {
        players: {
          ...players,
          [user.uid]: {
            color: 'b',
            name: user.name || 'Black Player',
          },
        },
        status: 'active',
      });
    }).catch((error) => {
      if (!cancelled) {
        console.error('Unable to join the online room:', error);
        setMessage(
          error.message ||
            'Unable to join this room. Check your connection and Firestore permissions.'
        );
      }
    });

    return () => {
      cancelled = true;
    };
  }, [roomId, user]);

  useEffect(() => {
    if (!roomId) return undefined;

    const unsubscribe = onSnapshot(
      doc(db, 'games', roomId),
      (snapshot) => {
        if (!snapshot.exists()) {
          setMessage('This room no longer exists. Go back and create a new match.');
          setGameData(null);
          return;
        }

        const data = snapshot.data();
        setGameData(data);

        let syncedGame;
        try {
          if (typeof data.fen !== "string" || !data.fen.trim()) {
            throw new Error("Missing FEN in Firestore game document.");
          }
          syncedGame = new Chess(data.fen);
        } catch (error) {
          console.error("Invalid FEN received from Firestore:", error);
          return;
        }

        setGame(syncedGame);

        const moveHistory = Array.isArray(data.history) ? data.history : [];
        const lastHistoryEntry = moveHistory[moveHistory.length - 1];

        let syncedLastMove = null;
        if (
          lastHistoryEntry &&
          typeof lastHistoryEntry === "object" &&
          typeof lastHistoryEntry.from === "string" &&
          typeof lastHistoryEntry.to === "string"
        ) {
          syncedLastMove = {
            from: lastHistoryEntry.from,
            to: lastHistoryEntry.to,
            color: lastHistoryEntry.color || (moveHistory.length % 2 !== 0 ? 'w' : 'b')
          };
        }
        setLastMove(syncedLastMove);
      },
      (error) => {
        console.error('Online room listener failed:', error);
        setMessage('Could not sync the match. Check your Firestore rules and internet connection.');
      }
    );

    return () => unsubscribe();
  }, [roomId]);

  const myColor = gameData?.players?.[user?.uid]?.color;
  const players = gameData?.players || {};

  const opponent =
    Object.entries(players).find(([uid]) => uid !== user?.uid)?.[1] || null;

  const isMyTurn = Boolean(
    myColor &&
      game.turn() === myColor &&
      gameData?.status === 'active'
  );

  // In a checkmate position, game.turn() is the side whose king is trapped.
  const checkmatedKingSquare = useMemo(() => {
    if (!game.isCheckmate()) return null;

    const board = game.board();
    for (let row = 0; row < board.length; row += 1) {
      for (let file = 0; file < board[row].length; file += 1) {
        const piece = board[row][file];
        if (piece?.type === 'k' && piece.color === game.turn()) {
          return `${String.fromCharCode(97 + file)}${8 - row}`;
        }
      }
    }
    return null;
  }, [game]);

  const handleRematch = async () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    window.history.replaceState({}, '', url);
    setLocalRoomId(null);
    setGame(new Chess());
    setLastMove(null);
    setGameData(null);
    completedMatchRef.current = '';
    setMessage('Creating a fresh room for your rematch…');
    await createRoom();
  };

  const moveHistory = useMemo(
    () => (Array.isArray(gameData?.history) ? gameData.history : []),
    [gameData]
  );
  const movesPlayed = moveHistory.length;

  useEffect(() => {
    if (
      !roomId ||
      !myColor ||
      !game.isGameOver() ||
      completedMatchRef.current === `${roomId}-${movesPlayed}`
    ) {
      return;
    }

    const matchId = `online-${roomId}-${movesPlayed}`;

    updateDoc(doc(db, 'games', roomId), {
      status: 'completed',
      chat: [],
      endedAt: Date.now(),
    }).catch((error) => {
      console.error('Unable to finalize room and clear chat:', error);
    });

    if (!settings.muted) {
      playChessSound(
        game.isCheckmate()
          ? game.turn() === myColor
            ? 'lose'
            : 'win'
          : 'draw'
      );
    }

    completedMatchRef.current = `${roomId}-${movesPlayed}`;

    const draw = !game.isCheckmate();

    const winnerColor = game.isCheckmate()
      ? game.turn() === 'w'
        ? 'b'
        : 'w'
      : null;

    const outcome = draw
      ? 'draw'
      : winnerColor === myColor
        ? 'win'
        : 'loss';

    const pgn = moveHistory
      .map((entry, idx) => {
        const san = typeof entry === 'string' ? entry : entry?.san || '';
        return idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ${san}` : san;
      })
      .filter(Boolean)
      .join(' ');

    onGameEnd?.({
      matchId,
      mode: 'online',
      outcome,
      label: draw
        ? 'Draw'
        : outcome === 'win'
          ? 'You Win!'
          : 'Opponent Wins',
      opponent: opponent?.name || 'Online opponent',
      pgn,
      moves: movesPlayed,
    });
  }, [roomId, myColor, game, onGameEnd, opponent, moveHistory, movesPlayed, settings.muted]);

  const onPieceDrop = useCallback(
    ({ sourceSquare, targetSquare }) => {
      if (
        !sourceSquare ||
        !targetSquare ||
        !roomId ||
        !gameData ||
        !isMyTurn ||
        pendingRef.current
      ) {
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

        if (!settings.muted) {
          playChessSound(move.captured ? 'capture' : 'move');
          if (nextGame.isCheck()) {
            playChessSound('check');
          }
        }

        const existingHistory = Array.isArray(gameData.history)
          ? gameData.history
          : [];
        const nextHistory = [
          ...existingHistory,
          {
            from: move.from,
            to: move.to,
            color: move.color,
            san: move.san,
          },
        ];

        pendingRef.current = true;
        setMovePending(true);
        setMessage('');

        updateDoc(doc(db, 'games', roomId), {
          fen: nextGame.fen(),
          history: nextHistory,
        })
          .catch((error) => {
            console.error('Unable to save the move:', error);
            setMessage('Your move could not be synced. Please try again.');
          })
          .finally(() => {
            pendingRef.current = false;
            setMovePending(false);
          });

        return true;
      } catch {
        return false;
      }
    },
    [roomId, gameData, game, isMyTurn, settings.muted]
  );

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'end',
    });
  }, [gameData?.chat?.length]);

  const sendChatMessage = async (event) => {
    event.preventDefault();

    const text = chatText.trim();

    if (!text || !roomId || !user?.uid || chatSending) return;

    if (gameData?.status !== 'active') {
      setChatError('Chat is available while the game is active.');
      return;
    }

    if (text.length > 500) {
      setChatError('Messages must be 500 characters or fewer.');
      return;
    }

    setChatSending(true);
    setChatError('');

    try {
      await updateDoc(doc(db, 'games', roomId), {
        chat: arrayUnion({
          sender: user.name || 'Player',
          senderId: user.uid,
          text,
          timestamp: Date.now(),
        }),
      });

      setChatText('');
    } catch (error) {
      console.error('Unable to send chat message:', error);
      setChatError(
        'Message could not be sent. Check your connection and Firestore rules.'
      );
    } finally {
      setChatSending(false);
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setMessage('Invite link copied. Send it to your friend!');
      window.alert('✅ Invite link copied!');
    } catch (error) {
      console.error('Clipboard copy failed:', error);
      setMessage(
        `Copy this invite link manually: ${window.location.href}`
      );
      window.alert(
        'Clipboard access was blocked. Please copy the invite link manually.'
      );
    }
  };

  const handleBack = () => {
    if (roomId && gameData?.status === 'active') {
      updateDoc(doc(db, 'games', roomId), {
        status: 'completed',
        chat: [],
        result: `${user?.name || 'A player'} left the game`,
        endedAt: Date.now(),
      }).catch((error) => {
        console.error('Unable to close room:', error);
      });
    }

    const url = new URL(window.location.href);
    url.searchParams.delete('room');

    window.history.replaceState({}, '', url);
    onBack?.();
  };

  return (
    <main className="online-page">
      <AudioPlayer
        enabled={!settings.muted}
        volume={Math.max(0, Math.min(100, Number(settings.volume ?? 70))) / 100}
      />

      <div className="online-shell">
        <header className="online-topbar">
          <button
            type="button"
            className="online-back"
            onClick={handleBack}
          >
            ← Back to Menu
          </button>

          <div className="online-brand">
            <span>♞</span>
            <div>
              <small>CHESS MASTER</small>
              <h1>Play a Friend</h1>
            </div>
          </div>

          <span className="online-mode">
            <i /> ONLINE MATCH
          </span>
        </header>

        {!roomId ? (
          <section className="online-create-card">
            <div className="online-hero-icon">♜</div>
            <span className="online-kicker">
              CHALLENGE SOMEONE ANYWHERE
            </span>

            <h2>
              Your next great match
              <br />
              <em>starts here.</em>
            </h2>

            <p>
              Create a private room, share its invite link, and play chess
              in real time with a friend.
            </p>

            <button
              type="button"
              className="online-primary"
              onClick={createRoom}
              disabled={busy}
            >
              {busy ? 'Creating room…' : '＋ Create Online Room'}
            </button>

            {message && (
              <p className="online-message" role="alert">
                {message}
              </p>
            )}

            <div className="online-security-note">
              ♙ &nbsp; You play White. Your friend joins as Black.
            </div>
          </section>
        ) : (
          <section className="online-match-layout">
            <div className="online-board-column">
              <div className="online-match-heading">
                <div>
                  <span className="online-kicker">
                    ROOM CODE · {roomId}
                  </span>
                  <h2>The Online Arena</h2>
                </div>

                <button
                  type="button"
                  className="online-copy"
                  onClick={copyLink}
                >
                  ↗ Copy invite link
                </button>
              </div>

              <div className="online-player-strip">
                <div>
                  <span className="online-player-piece black-piece">♚</span>
                  <span>
                    <small>OPPONENT</small>
                    <strong>{opponent?.name || 'Waiting for friend…'}</strong>
                  </span>
                </div>

                <div>
                  <span className="online-player-piece white-piece">♔</span>
                  <span>
                    <small>
                      YOU ·{' '}
                      {myColor === 'w'
                        ? 'WHITE'
                        : myColor === 'b'
                          ? 'BLACK'
                          : 'JOINING'}
                    </small>
                    <strong>{user?.name || 'Chess Player'}</strong>
                  </span>
                </div>
              </div>

              <div className="online-board-frame">
                <div className="online-board-inner">
                  <div
                    className="online-svg-board"
                    style={{ width: boardWidth, maxWidth: '100%' }}
                  >
                    <Chessboard
                      options={{
                        position: game.fen(),
                        onPieceDrop,
                        boardOrientation: myColor === 'b' ? 'black' : 'white',
                        boardStyle: {
                          width: boardWidth,
                          height: boardWidth,
                          maxWidth: '100%',
                        },
                        allowDragging:
                          isMyTurn &&
                          !movePending &&
                          !game.isGameOver(),
                        darkSquareStyle: {
                          backgroundColor: activeBoardTheme.dark,
                        },
                        lightSquareStyle: {
                          backgroundColor: activeBoardTheme.light,
                        },
                        squareStyles: checkmatedKingSquare
                          ? {
                              [checkmatedKingSquare]: {
                                background: 'rgba(239, 45, 65, 0.58)',
                                boxShadow: 'inset 0 0 0 4px #ff344f, inset 0 0 24px 8px rgba(255, 20, 45, 0.9), 0 0 18px rgba(255, 35, 55, 0.95)',
                              },
                            }
                          : {},
                        pieces: customPieces,
                      }}
                    />

                    {lastMove && (
                      <svg
                        className="online-move-arrow-overlay"
                        viewBox="0 0 100 100"
                        preserveAspectRatio="none"
                        aria-hidden="true"
                      >
                        <defs>
                          <marker
                            id="online-last-move-arrowhead"
                            markerWidth="5"
                            markerHeight="5"
                            refX="4"
                            refY="2.5"
                            orient="auto"
                            markerUnits="userSpaceOnUse"
                          >
                            <path
                              d="M0,0 L5,2.5 L0,5 z"
                              fill={
                                lastMove.color === 'b'
                                  ? '#3159a8'
                                  : '#e5b93f'
                              }
                            />
                          </marker>
                        </defs>

                        <line
                          x1={(
                            (myColor === 'b'
                              ? 7 - (lastMove.from.charCodeAt(0) - 97)
                              : lastMove.from.charCodeAt(0) - 97) +
                            0.5
                          ) * 12.5}
                          y1={(
                            (myColor === 'b'
                              ? Number(lastMove.from[1]) - 1
                              : 8 - Number(lastMove.from[1])) +
                            0.5
                          ) * 12.5}
                          x2={(
                            (myColor === 'b'
                              ? 7 - (lastMove.to.charCodeAt(0) - 97)
                              : lastMove.to.charCodeAt(0) - 97) +
                            0.5
                          ) * 12.5}
                          y2={(
                            (myColor === 'b'
                              ? Number(lastMove.to[1]) - 1
                              : 8 - Number(lastMove.to[1])) +
                            0.5
                          ) * 12.5}
                          stroke={
                            lastMove.color === 'b' ? '#3159a8' : '#e5b93f'
                          }
                          strokeWidth="1.3"
                          strokeLinecap="round"
                          strokeOpacity=".78"
                          markerEnd="url(#online-last-move-arrowhead)"
                        />
                      </svg>
                    )}
                  </div>
                </div>
              </div>

              <div
                className={`online-status ${
                  game.isCheck() ? 'online-check' : ''
                }`}
                role="status"
                aria-live="polite"
              >
                <span>
                  {game.isGameOver()
                    ? '✦'
                    : game.isCheck()
                      ? '!'
                      : '♟'}
                </span>

                <strong>
                  {game.isGameOver()
                    ? game.isCheckmate()
                      ? `Checkmate — ${
                          game.turn() === 'w' ? 'Black' : 'White'
                        } wins`
                      : 'Game drawn'
                    : !opponent
                      ? 'Waiting for your friend to join'
                      : movePending
                        ? 'Syncing your move…'
                        : game.isCheck()
                          ? `${
                              game.turn() === 'w' ? 'White' : 'Black'
                            } is in check`
                          : isMyTurn
                            ? 'Your turn — make a move'
                            : 'Opponent’s turn'}
                </strong>
              </div>

              {message && (
                <p className="online-message" role="status">
                  {message}
                </p>
              )}
            </div>

            <aside className="online-info-card">
              {game.isGameOver() && (
                <section className={`online-result-card ${game.isCheckmate() ? 'is-checkmate' : 'is-draw'}`} aria-live="polite">
                  <div className="online-result-emblem">{game.isCheckmate() ? '♔' : '½'}</div>
                  <span className="online-kicker">ONLINE MATCH COMPLETE</span>
                  <h2>
                    {game.isCheckmate()
                      ? game.turn() === myColor
                        ? 'Opponent Wins'
                        : 'You Win!'
                      : 'Game Drawn'}
                  </h2>
                  <p className="online-result-description">
                    {game.isCheckmate()
                      ? `Checkmate. ${game.turn() === 'w' ? 'Black' : 'White'} won the match.`
                      : 'The match ended in a draw.'}
                  </p>
                  <div className="online-result-stats">
                    <div><span>Result</span><strong>{game.isCheckmate() ? (game.turn() === myColor ? 'Loss' : 'Win') : 'Draw'}</strong></div>
                    <div><span>Opponent</span><strong>{opponent?.name || 'Online opponent'}</strong></div>
                    <div><span>Moves played</span><strong>{movesPlayed}</strong></div>
                    <div><span>Room</span><strong>{roomId}</strong></div>
                  </div>
                  <div className="online-result-actions">
                    <button type="button" className="online-result-primary" onClick={handleRematch} disabled={busy}>
                      {busy ? 'Creating room…' : '↻ Play Again'}
                    </button>
                    <button type="button" className="online-result-secondary" onClick={handleBack}>
                      Back to Menu
                    </button>
                  </div>
                </section>
              )}

              <span className="online-kicker">MATCH DETAILS</span>
              <h3>Play together.</h3>

              <div className="online-info-row">
                <span>Room</span>
                <strong>{roomId}</strong>
              </div>

              <div className="online-info-row">
                <span>Your side</span>
                <strong>
                  {myColor === 'w'
                    ? 'White'
                    : myColor === 'b'
                      ? 'Black'
                      : 'Not assigned'}
                </strong>
              </div>

              <div className="online-info-row">
                <span>Players</span>
                <strong>{Object.keys(players).length} / 2</strong>
              </div>

              <div className="online-info-row">
                <span>Moves played</span>
                <strong>{movesPlayed}</strong>
              </div>

              <div className="online-tip">
                <span>✧</span>
                <p>
                  Share the invite link with one friend. Once they join, the
                  live board will sync each legal move.
                </p>
              </div>

              <button
                type="button"
                className="online-secondary"
                onClick={copyLink}
              >
                Copy invite link
              </button>

              <section
                className="online-chat-card"
                style={{
                  marginTop: 18,
                  padding: 14,
                  borderRadius: 12,
                  background: 'var(--bg-app)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <h3 style={{ marginTop: 0 }}>💬 Match Chat</h3>

                <div
                  style={{
                    maxHeight: 230,
                    overflowY: 'auto',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    marginBottom: 12,
                  }}
                >
                  {!(gameData?.chat || []).length && (
                    <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
                      No messages yet. Say hello to your opponent!
                    </p>
                  )}

                  {(gameData?.chat || []).map((item, index) => (
                    <div
                      key={`${item.timestamp}-${index}`}
                      style={{
                        padding: 9,
                        borderRadius: 9,
                        background:
                          item.senderId === user?.uid
                            ? 'var(--accent-soft)'
                            : 'var(--bg-surface)',
                        border: '1px solid var(--border-subtle)',
                        overflowWrap: 'anywhere',
                      }}
                    >
                      <strong
                        style={{
                          display: 'block',
                          color: 'var(--accent-hover)',
                          fontSize: 12,
                        }}
                      >
                        {item.senderId === user?.uid
                          ? 'You'
                          : item.sender || 'Player'}
                      </strong>

                      <span>{item.text}</span>

                      <small
                        style={{
                          display: 'block',
                          textAlign: 'right',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        {item.timestamp
                          ? new Date(item.timestamp).toLocaleTimeString(
                              [],
                              {
                                hour: '2-digit',
                                minute: '2-digit',
                              }
                            )
                          : ''}
                      </small>
                    </div>
                  ))}

                  <div ref={chatEndRef} />
                </div>

                <form
                  className="online-chat-form"
                  onSubmit={sendChatMessage}
                  style={{ display: 'flex', gap: 8, alignItems: 'center' }}
                >
                  <input
                    className="online-chat-input"
                    type="text"
                    value={chatText}
                    onChange={(event) => {
                      setChatText(event.target.value);
                      setChatError('');
                    }}
                    placeholder={gameData?.status === 'active' ? 'Type a message...' : 'Chat closed'}
                    aria-label="Type a chat message"
                    autoComplete="off"
                    disabled={gameData?.status !== 'active' || chatSending}
                    style={{ flex: 1, minWidth: '100px' }}
                  />

                  <button
                    className="online-chat-send"
                    type="submit"
                    aria-label="Send message"
                    title="Send message"
                    disabled={!chatText.trim() || chatSending || gameData?.status !== 'active'}
                  >
                    {chatSending ? '...' : '➤'}
                  </button>
                </form>

                {chatError && (
                  <p
                    role="alert"
                    style={{ color: '#ff9b9b', fontSize: 12 }}
                  >
                    {chatError}
                  </p>
                )}
              </section>
            </aside>
          </section>
        )}

        <footer className="online-footer">
          <span>© {new Date().getFullYear()} CHESS MASTER</span>
          <span>THINK AHEAD. PLAY WITH PURPOSE.</span>
        </footer>
      </div>
    </main>
  );
}


