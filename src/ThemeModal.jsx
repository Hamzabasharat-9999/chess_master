import { useMemo, useState } from 'react';
import { Chessboard } from 'react-chessboard';
import { PIECE_THEMES, BOARD_THEMES, SITE_THEMES } from './themes';
import './ThemeModal.css';

const PREVIEW_FEN = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';

export default function ThemeModal({
  isOpen,
  onClose,
  currentSiteTheme = 'white-yellow',
  setSiteTheme,
  currentPieces,
  currentBoard,
  setPieces,
  setBoard,
  showCoordinates = true,
  onToggleCoordinates,
}) {
  const [activeTab, setActiveTab] = useState('site');
  const [previewCoords, setPreviewCoords] = useState(showCoordinates);

  const activePieceTheme = PIECE_THEMES[currentPieces] || PIECE_THEMES.Classic;
  const activeBoardTheme = BOARD_THEMES[currentBoard] || BOARD_THEMES.Sage;

  const previewPieces = useMemo(() => {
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

  if (!isOpen) return null;

  const handleCoordToggle = () => {
    const next = !previewCoords;
    setPreviewCoords(next);
    onToggleCoordinates?.(next);
  };

  return (
    <div
      className="theme-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="theme-modal theme-modal-pro"
        role="dialog"
        aria-modal="true"
        aria-labelledby="theme-modal-title"
      >
        <header className="theme-modal-header">
          <div>
            <p className="theme-kicker">PERSONALIZE YOUR ARENA</p>
            <h2 id="theme-modal-title">Themes &amp; Board Studio</h2>
            <p>Preview piece sets, board finishes, coordinates, and move highlights live.</p>
          </div>

          <button
            type="button"
            className="theme-close-btn"
            onClick={onClose}
            aria-label="Close themes"
          >
            ×
          </button>
        </header>

        <div className="theme-studio-layout">
          {/* LIVE MINI BOARD PREVIEW */}
          <aside className="theme-preview-column">
            <div className="theme-preview-frame">
              <Chessboard
                options={{
                  position: PREVIEW_FEN,
                  allowDragging: false,
                  showNotation: previewCoords,
                  darkSquareStyle: { backgroundColor: activeBoardTheme.dark },
                  lightSquareStyle: { backgroundColor: activeBoardTheme.light },
                  squareStyles: {
                    f1: { backgroundColor: activeBoardTheme.highlight },
                    c4: { backgroundColor: activeBoardTheme.highlight },
                  },
                  pieces: previewPieces,
                }}
              />
            </div>

            <div className="theme-preview-meta">
              <div>
                <span>Pieces</span>
                <strong>{activePieceTheme.name}</strong>
              </div>
              <div>
                <span>Board</span>
                <strong>{activeBoardTheme.name}</strong>
              </div>
            </div>

            <label className="theme-coord-toggle">
              <input
                type="checkbox"
                checked={previewCoords}
                onChange={handleCoordToggle}
              />
              <span>Show board coordinates (a–h / 1–8)</span>
            </label>
          </aside>

          {/* RIGHT SELECTOR TABS */}
          <div className="theme-selector-column">
            <div className="theme-tabs theme-tabs-3" role="tablist" aria-label="Theme category">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'site'}
                className={activeTab === 'site' ? 'active' : ''}
                onClick={() => setActiveTab('site')}
              >
                🎨 Site Theme ({Object.keys(SITE_THEMES).length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'pieces'}
                className={activeTab === 'pieces' ? 'active' : ''}
                onClick={() => setActiveTab('pieces')}
              >
                ♟ Pieces ({Object.keys(PIECE_THEMES).length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'boards'}
                className={activeTab === 'boards' ? 'active' : ''}
                onClick={() => setActiveTab('boards')}
              >
                ▦ Boards ({Object.keys(BOARD_THEMES).length})
              </button>
            </div>

            {activeTab === 'site' ? (
              <div className="site-theme-grid">
                {Object.values(SITE_THEMES).map((theme) => (
                  <button
                    type="button"
                    key={theme.id}
                    className={`site-theme-option ${currentSiteTheme === theme.id ? 'selected' : ''}`}
                    onClick={() => setSiteTheme?.(theme.id)}
                    aria-pressed={currentSiteTheme === theme.id}
                  >
                    <div className="site-theme-swatches">
                      <span style={{ background: theme.surface }} />
                      <span style={{ background: theme.accent }} />
                    </div>
                    <div className="site-theme-copy">
                      <strong>{theme.name}</strong>
                      <small>{theme.description}</small>
                    </div>
                    {currentSiteTheme === theme.id && <span className="theme-check">✓</span>}
                  </button>
                ))}
              </div>
            ) : activeTab === 'pieces' ? (
              <div className="piece-theme-grid piece-theme-grid-pro">
                {Object.entries(PIECE_THEMES).map(([key, theme]) => (
                  <button
                    type="button"
                    key={key}
                    className={`piece-theme-option ${currentPieces === key ? 'selected' : ''}`}
                    onClick={() => setPieces(key)}
                    aria-pressed={currentPieces === key}
                  >
                    <div className="piece-preview">
                      <img src={theme.pieces.wK} alt="White King" style={{ filter: theme.filter }} />
                      <img src={theme.pieces.wQ} alt="White Queen" style={{ filter: theme.filter }} />
                      <img src={theme.pieces.bK} alt="Black King" style={{ filter: theme.filter }} />
                    </div>
                    <strong>{theme.name}</strong>
                    <small>{theme.description}</small>
                    {currentPieces === key && <span className="theme-check">✓</span>}
                  </button>
                ))}
              </div>
            ) : (
              <div className="board-theme-grid board-theme-grid-pro">
                {Object.entries(BOARD_THEMES).map(([key, theme]) => (
                  <button
                    type="button"
                    key={key}
                    className={`board-theme-option ${currentBoard === key ? 'selected' : ''}`}
                    onClick={() => setBoard(key)}
                    aria-pressed={currentBoard === key}
                  >
                    <div
                      className="board-theme-preview"
                      style={{
                        background: `conic-gradient(
                          ${theme.light} 25%,
                          ${theme.dark} 0 50%,
                          ${theme.light} 0 75%,
                          ${theme.dark} 0
                        )`,
                        backgroundSize: '30px 30px',
                      }}
                    />
                    <div className="board-theme-info">
                      <span>{theme.name}</span>
                      <i
                        className="board-highlight-dot"
                        style={{ backgroundColor: theme.highlight }}
                        title="Move highlight color"
                      />
                    </div>
                    {currentBoard === key && <span className="theme-check">✓</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <footer className="theme-modal-footer">
          <span>✨ Applied instantly across Bot, Local, Online &amp; Puzzles.</span>
          <button type="button" className="theme-done-btn" onClick={onClose}>
            Done
          </button>
        </footer>
      </section>
    </div>
  );
}
