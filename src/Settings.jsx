import { useState } from 'react';

export default function Settings({
  onBack,
  settings,
  onSettingsChange,
  onResetDefaults,
  onClearPuzzleProgress,
  onEditOnboarding,
  onSignOut,
}) {
  const [confirmAction, setConfirmAction] = useState(null);
  const [notice, setNotice] = useState('');

  const update = (key, value) => onSettingsChange({ ...settings, [key]: value });

  const runConfirmedAction = () => {
    if (confirmAction === 'puzzles') {
      onClearPuzzleProgress?.();
      setNotice('Local puzzle progress cleared.');
    } else if (confirmAction === 'reset') {
      onResetDefaults?.();
      setNotice('Sound & gameplay preferences reset (your Site Theme stays managed in Themes).');
    }
    setConfirmAction(null);
    window.setTimeout(() => setNotice(''), 3500);
  };

  return (
    <div className="settings-page-shell">
      <header className="settings-page-header">
        <button type="button" className="settings-back-button" onClick={onBack}>
          ← Back
        </button>
        <div>
          <p className="dashboard-eyebrow">PERSONALIZE YOUR ARENA</p>
          <h1>Settings</h1>
          <p>Manage sound, gameplay safeguards, and account data. Visual themes live in Themes.</p>
        </div>
      </header>

      {notice && (
        <div className="settings-toast" role="status">
          ✓ {notice}
        </div>
      )}

      <div className="settings-sections">
        {/* SOUND & FEEDBACK */}
        <section className="settings-card">
          <div className="settings-card-heading">
            <span>🔊</span>
            <div>
              <h2>Sound &amp; Feedback</h2>
              <p>Control how Chess Master responds during matches.</p>
            </div>
          </div>

          <div className="settings-control-row">
            <div>
              <strong>Sound effects</strong>
              <small>Move, capture, check, and game-over audio cues</small>
            </div>
            <label className="settings-switch">
              <input
                type="checkbox"
                checked={!settings.muted}
                onChange={(e) => update('muted', !e.target.checked)}
              />
              <span />
            </label>
          </div>

          <div className="settings-volume-row">
            <label htmlFor="settings-volume">Master Volume</label>
            <strong>{settings.volume ?? 70}%</strong>
            <input
              id="settings-volume"
              type="range"
              min="0"
              max="100"
              value={settings.volume ?? 70}
              onChange={(e) => update('volume', Number(e.target.value))}
            />
          </div>

          <div className="settings-select-row">
            <label htmlFor="settings-sound-pack">Sound pack</label>
            <select
              id="settings-sound-pack"
              value={settings.soundPack || 'classic-wood'}
              onChange={(e) => update('soundPack', e.target.value)}
            >
              <option value="classic-wood">Classic Wood</option>
              <option value="crisp-digital">Crisp Digital</option>
            </select>
          </div>

          <div className="settings-control-row">
            <div>
              <strong>Vibration feedback</strong>
              <small>Haptic taps on supported mobile devices</small>
            </div>
            <label className="settings-switch">
              <input
                type="checkbox"
                checked={Boolean(settings.vibration)}
                onChange={(e) => update('vibration', e.target.checked)}
              />
              <span />
            </label>
          </div>
        </section>

        {/* GAMEPLAY */}
        <section className="settings-card">
          <div className="settings-card-heading">
            <span>♟</span>
            <div>
              <h2>Gameplay</h2>
              <p>Customize move assistance and match safeguards.</p>
            </div>
          </div>

          {[
            ['showLegalMoves', 'Show legal moves', 'Highlight valid target squares when selecting a piece'],
            ['highlightLastMove', 'Highlight last move', 'Display last-move arrow and markers on the board'],
            ['showCoordinates', 'Show coordinates (a–h / 1–8)', 'Display rank and file labels on board edges'],
            ['autoPromoteQueen', 'Auto-promote to Queen', 'Instantly promote pawns to a Queen without a prompt'],
            ['confirmMove', 'Confirm move (timed games)', 'Require confirmation before committing timed moves'],
            ['confirmResign', 'Confirm before resigning', 'Show a safeguard dialog before resigning'],
            ['enablePremoves', 'Enable premoves', 'Queue your next move while the opponent is thinking'],
          ].map(([key, title, description]) => (
            <div className="settings-control-row" key={key}>
              <div>
                <strong>{title}</strong>
                <small>{description}</small>
              </div>
              <label className="settings-switch">
                <input
                  type="checkbox"
                  checked={settings[key] !== false && Boolean(settings[key])}
                  onChange={(e) => update(key, e.target.checked)}
                />
                <span />
              </label>
            </div>
          ))}
        </section>

        {/* ACCOUNT & DATA */}
        <section className="settings-card">
          <div className="settings-card-heading">
            <span>🛡️</span>
            <div>
              <h2>Account &amp; Data</h2>
              <p>Manage local progress, coach profile, and your active session.</p>
            </div>
          </div>

          {confirmAction ? (
            <div className="settings-confirm-box" role="alert">
              <p>
                {confirmAction === 'puzzles'
                  ? 'Clear all locally saved puzzle stars and level unlocks?'
                  : 'Reset audio and gameplay preferences to defaults? (Your active Site Theme will be kept.)'}
              </p>
              <div className="settings-confirm-actions">
                <button type="button" className="settings-danger-btn" onClick={runConfirmedAction}>
                  Yes, proceed
                </button>
                <button type="button" className="settings-neutral-btn" onClick={() => setConfirmAction(null)}>
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="settings-data-actions">
              {onEditOnboarding && (
                <button
                  type="button"
                  className="settings-neutral-btn"
                  onClick={onEditOnboarding}
                >
                  🎓 Edit Onboarding / Coach
                </button>
              )}
              <button
                type="button"
                className="settings-neutral-btn"
                onClick={() => setConfirmAction('puzzles')}
              >
                ↺ Clear Local Puzzle Progress
              </button>
              <button
                type="button"
                className="settings-neutral-btn"
                onClick={() => setConfirmAction('reset')}
              >
                ⚙ Reset Preferences to Defaults
              </button>
              {onSignOut && (
                <button
                  type="button"
                  className="settings-danger-btn"
                  onClick={onSignOut}
                >
                  ↪ Sign Out
                </button>
              )}
            </div>
          )}
        </section>
      </div>

      <p className="settings-save-note">
        ✓ Preferences save automatically to this device and sync to your Firebase account.
      </p>
    </div>
  );
}
