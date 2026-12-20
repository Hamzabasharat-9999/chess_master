import { useCallback, useEffect, useRef } from 'react';
import { registerAudioPlayer } from './audioEngine';

const EMPTY_URLS = {};

const DEFAULT_SOUNDS = {
  move: '/sounds/move.mp3',
  capture: '/sounds/capture.mp3',
  check: '/sounds/check.mp3',
  win: '/sounds/win.mp3',
  lose: '/sounds/lose.mp3',
  draw: '/sounds/draw.mp3',
};

export function AudioPlayer({ enabled = true, volume = 1, urls = EMPTY_URLS }) {
  const audioRefs = useRef({});
  const play = useCallback((eventName) => {
    if (!enabled) return;
    const audio = audioRefs.current[eventName];
    const source = urls[eventName] || DEFAULT_SOUNDS[eventName];
    if (!audio || !source) return;
    if (audio.src !== new URL(source, window.location.href).href) audio.src = source;
    audio.volume = Math.max(0, Math.min(1, Number(volume) || 0));
    audio.currentTime = 0;
    audio.play().catch(() => {});
  }, [enabled, urls, volume]);

  useEffect(() => {
    registerAudioPlayer(play);
    return () => registerAudioPlayer(null);
  }, [play]);

  return (
    <>
      {Object.keys(DEFAULT_SOUNDS).map((name) => (
        <audio key={name} ref={(element) => { audioRefs.current[name] = element; }} preload="auto" />
      ))}
      <span className="sr-only" aria-live="off" data-audio-engine="ready" />
    </>
  );
}

export default AudioPlayer;