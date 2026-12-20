import './Clock.css';

function formatClock(seconds) {
  const safe = Math.max(0, Math.floor(seconds || 0));
  const minutes = Math.floor(safe / 60);
  const remainder = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
}

export default function Clock({ name, seconds, active, side = 'white', unlimited = false }) {
  const low = !unlimited && seconds <= 20;
  return (
    <div className={`chess-clock chess-clock-${side} ${active ? 'clock-active' : ''} ${low ? 'clock-low' : ''}`} aria-label={`${name}: ${unlimited ? 'unlimited time' : formatClock(seconds)}`}>
      <span className="clock-indicator" />
      <span className="clock-player">{name}</span>
      <strong className="clock-time">{unlimited ? '∞' : formatClock(seconds)}</strong>
    </div>
  );
}
