const DEFAULT_SETTINGS = {
  volume: 0.7,
  muted: false,
  soundEffects: true,
  vibration: true,
};

let activePlayer = null;
let settings = { ...DEFAULT_SETTINGS };

export function registerAudioPlayer(player) {
  activePlayer = typeof player === 'function' ? player : null;
}

export function getAudioSettings() {
  return { ...settings, volume: Math.round(settings.volume * 100) };
}

export function setAudioSettings(next = {}) {
  const supplied = { ...next };
  if (typeof supplied.volume === 'number') {
    supplied.volume = Math.max(0, Math.min(1, supplied.volume > 1 ? supplied.volume / 100 : supplied.volume));
  }
  settings = { ...settings, ...supplied };
  window.dispatchEvent(new CustomEvent('chessmaster-audio-settings', { detail: { ...settings } }));
}

export function playChessSound(name) {
  if (settings.muted || !settings.soundEffects || settings.volume <= 0) return;
  activePlayer?.(name, { ...settings });
  if (settings.vibration && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    const patterns = { move: 12, capture: 22, check: [18, 35, 18], win: [25, 45, 25], lose: [45, 30, 45], draw: 18 };
    navigator.vibrate(patterns[name] || 10);
  }
}