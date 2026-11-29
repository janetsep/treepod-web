'use client';

import { useEffect, useRef, useState } from 'react';

export default function HeroTour({ firstFrame, poster }: { firstFrame: string; poster: string }) {
  // The first frame arrives in the HTML. Keep it until its sharp version has decoded.
  const [image, setImage] = useState(firstFrame);
  const [playing, setPlaying] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  function playTour(video: HTMLVideoElement) {
    video.muted = true;
    void video.play().catch(() => { /* A tap can start playback if the browser blocks autoplay. */ });
  }

  useEffect(() => {
    const video = videoRef.current;
    if (!video || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    playTour(video);
  }, []);

  useEffect(() => {
    let active = true;
    const full = new Image();
    full.fetchPriority = 'high';
    full.src = poster;
    full.decode().then(() => {
      if (active) setImage(poster);
    }).catch(() => { /* Keep the inline frame. */ });
    return () => { active = false; };
  }, [poster]);

  return (
    <button type="button" className="block w-full cursor-pointer focus-visible:outline-2"
      aria-label={playing ? 'Pausar el recorrido por TreePod' : 'Reproducir el recorrido por TreePod'}
      onClick={() => {
        const video = videoRef.current;
        if (!video) return;
        if (video.paused) playTour(video);
        else video.pause();
      }}>
      <video ref={videoRef} loop muted playsInline preload="none" width={1080} height={916} poster={image}
        aria-hidden="true" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        className="pointer-events-none block aspect-[270/229] h-auto w-full [&::-webkit-media-controls-start-playback-button]:hidden">
        <source src="/videos/recorrido-treepod.mp4" type="video/mp4" />
      </video>
    </button>
  );
}
