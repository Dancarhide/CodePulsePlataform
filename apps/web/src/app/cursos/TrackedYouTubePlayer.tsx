'use client';

import React, { useEffect, useRef } from 'react';

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<void> | null = null;

function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT && window.YT.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<void>((resolve) => {
    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevCallback?.();
      resolve();
    };
    const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    if (!existing) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      document.head.appendChild(tag);
    } else if (window.YT && window.YT.Player) {
      resolve();
    }
  });
  return ytApiPromise;
}

export function extractYouTubeVideoId(embedSrc: string): string | null {
  const m = String(embedSrc || '').match(/youtube(?:-nocookie)?\.com\/embed\/([a-zA-Z0-9_-]{6,})/);
  return m ? m[1] : null;
}

export default function TrackedYouTubePlayer({
  videoId,
  initialSeconds = 0,
  seekToSeconds,
  alreadyWatched,
  allowSkip,
  onProgress,
  onSkipBlocked,
  onComplete,
}: {
  videoId: string;
  initialSeconds?: number;
  seekToSeconds?: number | null;
  alreadyWatched: boolean;
  allowSkip: boolean;
  onProgress: (percent: number, currentSec: number) => void;
  onSkipBlocked: () => void;
  onComplete: () => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<any>(null);
  const maxWatchedRef = useRef<number>(Math.max(0, initialSeconds));
  const completedRef = useRef<boolean>(alreadyWatched);

  const onProgressRef = useRef(onProgress);
  const onSkipBlockedRef = useRef(onSkipBlocked);
  const onCompleteRef = useRef(onComplete);
  onProgressRef.current = onProgress;
  onSkipBlockedRef.current = onSkipBlocked;
  onCompleteRef.current = onComplete;

  useEffect(() => {
    completedRef.current = alreadyWatched;
  }, [alreadyWatched]);

  useEffect(() => {
    maxWatchedRef.current = Math.max(0, initialSeconds);
  }, [videoId, initialSeconds]);

  useEffect(() => {
    if (seekToSeconds === null || seekToSeconds === undefined) return;
    const p = playerRef.current;
    if (!p || typeof p.seekTo !== 'function') return;
    if (!allowSkip && !completedRef.current && seekToSeconds > maxWatchedRef.current + 3) {
      onSkipBlockedRef.current();
      return;
    }
    p.seekTo(seekToSeconds, true);
    if (typeof p.playVideo === 'function') p.playVideo();
  }, [seekToSeconds, allowSkip]);

  useEffect(() => {
    let destroyed = false;
    let pollTimer: ReturnType<typeof setInterval> | null = null;

    loadYouTubeIframeApi().then(() => {
      if (destroyed || !containerRef.current || !window.YT?.Player) return;
      const mountEl = document.createElement('div');
      containerRef.current.innerHTML = '';
      containerRef.current.appendChild(mountEl);

      playerRef.current = new window.YT.Player(mountEl, {
        videoId,
        width: '100%',
        height: '100%',
        playerVars: {
          rel: 0,
          modestbranding: 1,
          start: Math.floor(initialSeconds || 0),
        },
        events: {
          onReady: () => {
            pollTimer = setInterval(() => {
              const p = playerRef.current;
              if (!p || typeof p.getCurrentTime !== 'function' || typeof p.getDuration !== 'function') {
                return;
              }
              const duration = Number(p.getDuration() || 0);
              const current = Number(p.getCurrentTime() || 0);
              if (duration <= 0) return;

              if (!allowSkip && !completedRef.current && current > maxWatchedRef.current + 4.5) {
                p.seekTo(maxWatchedRef.current, true);
                onSkipBlockedRef.current();
                return;
              }

              if (current > maxWatchedRef.current) {
                maxWatchedRef.current = current;
              }

              const pct = Math.min(100, Math.round((maxWatchedRef.current / duration) * 100));
              onProgressRef.current(pct, Math.floor(current));

              if (!completedRef.current && pct >= 92) {
                completedRef.current = true;
                onCompleteRef.current();
              }
            }, 1000);
          },
          onStateChange: (ev: any) => {
            // YT.PlayerState.ENDED === 0
            if (ev?.data === 0 && !completedRef.current) {
              completedRef.current = true;
              onProgressRef.current(100, Math.floor(maxWatchedRef.current));
              onCompleteRef.current();
            }
          },
        },
      });
    });

    return () => {
      destroyed = true;
      if (pollTimer) clearInterval(pollTimer);
      try {
        playerRef.current?.destroy?.();
      } catch {
        // ignore
      }
      playerRef.current = null;
    };
  }, [videoId, allowSkip, initialSeconds]);

  return (
    <div
      ref={containerRef}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
      }}
    />
  );
}
