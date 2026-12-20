const DEFAULT_SETTINGS = {
  volume: 0.7,
  muted: false,
  soundEffects: true,
  vibration: true,
};

let activePlayer = null;
let settings = { ...DEFAULT_SETTINGS };
let audioCtx = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(ctx, freq, startOffset, duration, type = 'sine', gainPeak = 0.16) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainPeak), now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playSynthesizedChessSound(name, vol = settings.volume) {
  const ctx = getAudioContext();
  if (!ctx) return;
  const scale = Math.max(0.05, Math.min(1, Number(vol) || 0.7)) * 0.22;

  switch (name) {
    case 'move':
      playTone(ctx, 260, 0, 0.065, 'triangle', scale);
      playTone(ctx, 180, 0.015, 0.05, 'sine', scale * 0.7);
      break;
    case 'capture':
      playTone(ctx, 190, 0, 0.09, 'sawtooth', scale * 0.85);
      playTone(ctx, 115, 0.02, 0.08, 'triangle', scale);
      break;
    case 'check':
      playTone(ctx, 640, 0, 0.09, 'sine', scale);
      playTone(ctx, 880, 0.075, 0.12, 'sine', scale * 0.9);
      break;
    case 'win':
      playTone(ctx, 523.25, 0, 0.14, 'triangle', scale);
      playTone(ctx, 659.25, 0.1, 0.14, 'triangle', scale);
      playTone(ctx, 783.99, 0.2, 0.24, 'triangle', scale * 1.1);
      break;
    case 'lose':
      playTone(ctx, 349.23, 0, 0.16, 'triangle', scale);
      playTone(ctx, 293.66, 0.14, 0.24, 'triangle', scale * 0.9);
      break;
    case 'draw':
      playTone(ctx, 440, 0, 0.14, 'sine', scale * 0.85);
      playTone(ctx, 440, 0.14, 0.18, 'sine', scale * 0.7);
      break;
    default:
      playTone(ctx, 300, 0, 0.06, 'sine', scale * 0.7);
  }
}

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
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('chessmaster-audio-settings', { detail: { ...settings } }));
  }
}

export function playChessSound(name) {
  if (settings.muted || !settings.soundEffects || settings.volume <= 0) return;

  if (activePlayer) {
    activePlayer(name, { ...settings });
  } else {
    playSynthesizedChessSound(name, settings.volume);
  }

  if (settings.vibration && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    const patterns = { move: 12, capture: 22, check: [18, 35, 18], win: [25, 45, 25], lose: [45, 30, 45], draw: 18 };
    navigator.vibrate(patterns[name] || 10);
  }
}
