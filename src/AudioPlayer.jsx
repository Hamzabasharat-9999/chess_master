import { useCallback, useEffect, useRef } from 'react';
import { playSynthesizedChessSound, registerAudioPlayer } from './audioEngine';

const EMPTY_URLS = {};

export function AudioPlayer({ enabled = true, volume = 1, urls = EMPTY_URLS }) {
  const audioRefs = useRef({});

  const play = useCallback(
    (eventName) => {
      if (!enabled) return;
      const customSource = urls[eventName];
      const clampedVol = Math.max(0, Math.min(1, Number(volume) || 0));
      if (clampedVol <= 0) return;

      // Only attempt HTML <audio> if a custom URL was explicitly provided;
      // otherwise synthesize clean Web Audio tones with zero 404 console errors.
      if (customSource) {
        const audio = audioRefs.current[eventName];
        if (audio) {
          if (audio.src !== new URL(customSource, window.location.href).href) {
            audio.src = customSource;
          }
          audio.volume = clampedVol;
          audio.currentTime = 0;
          audio.play().catch(() => {
            playSynthesizedChessSound(eventName, clampedVol);
          });
          return;
        }
      }

      playSynthesizedChessSound(eventName, clampedVol);
    },
    [enabled, urls, volume]
  );

  useEffect(() => {
    registerAudioPlayer(play);
    return () => registerAudioPlayer(null);
  }, [play]);

  const customKeys = Object.keys(urls);

  return (
    <>
      {customKeys.map((name) => (
        <audio
          key={name}
          ref={(element) => {
            audioRefs.current[name] = element;
          }}
          preload="none"
        />
      ))}
      <span className="sr-only" aria-live="off" data-audio-engine="ready" />
    </>
  );
}

export default AudioPlayer;
