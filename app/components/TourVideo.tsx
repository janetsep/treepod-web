'use client';

import { useEffect, useRef, useState } from 'react';

type TourVideoProps = {
  src: string;
  poster: string;
  label: string;
  firstFrame?: string;
  startWhenVisible?: boolean;
  width?: number;
  height?: number;
};

export default function TourVideo({ src, poster, label, firstFrame, startWhenVisible = false, width = 1080, height = 916 }: TourVideoProps) {
  // The first frame arrives in the HTML. Keep it until its sharp version has decoded.
  const [image, setImage] = useState(firstFrame ?? poster);
  const [playing, setPlaying] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  function playTour(video: HTMLVideoElement) {
    video.muted = true;
    void video.play().catch(() => { /* A tap can start playback if the browser blocks autoplay. */ });
  }

  useEffect(() => {
    const video = videoRef.current;
    if (!video || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (startWhenVisible && 'IntersectionObserver' in window) {
      const observer = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        playTour(video);
      }, { threshold: 0.25 });
      observer.observe(video);
      return () => observer.disconnect();
    }
    playTour(video);
  }, [startWhenVisible]);

  useEffect(() => {
    if (!firstFrame) return;
    let active = true;
    const full = new Image();
    full.fetchPriority = 'high';
    full.src = poster;
    full.decode().then(() => {
      if (active) setImage(poster);
    }).catch(() => { /* Keep the inline frame. */ });
    return () => { active = false; };
  }, [firstFrame, poster]);

  return (
    <button type="button" className="block w-full cursor-pointer focus-visible:outline-2"
      aria-label={`${playing ? 'Pausar' : 'Reproducir'} ${label}`}
      onClick={() => {
        const video = videoRef.current;
        if (!video) return;
        if (video.paused) playTour(video);
        else video.pause();
      }}>
      <video ref={videoRef} loop muted playsInline preload="none" width={width} height={height} style={{ aspectRatio: `${width} / ${height}` }} poster={image}
        aria-hidden="true" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        className="pointer-events-none block h-auto w-full object-cover [&::-webkit-media-controls-start-playback-button]:hidden">
        <source src={src} type="video/mp4" />
      </video>
    </button>
  );
}
