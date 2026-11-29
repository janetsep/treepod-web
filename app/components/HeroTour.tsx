'use client';

import { useEffect, useRef, useState } from 'react';

export default function HeroTour({ firstFrame, poster }: { firstFrame: string; poster: string }) {
  // The first frame arrives in the HTML. Keep it until its sharp version has decoded.
  const [image, setImage] = useState(firstFrame);
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = videoRef.current;
    if (!video || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    video.muted = true;
    void video.play().catch(() => { /* The native play button is available if autoplay is blocked. */ });
  }, []);

  useEffect(() => {
    let active = true;
    const full = new Image();
    full.fetchPriority = 'high';
    full.src = poster;
    full.decode().then(() => {
      if (active) setImage(poster);
    }).catch(() => { /* The inline frame and video controls remain usable. */ });
    return () => { active = false; };
  }, [poster]);

  return <video ref={videoRef} controls muted playsInline preload="none" width={1080} height={916} poster={image}
    aria-label="Recorrido por el domo, la pasarela, la sala de estar y el invernadero" className="block aspect-[270/229] h-auto w-full">
    <source src="/videos/recorrido-treepod.mp4" type="video/mp4" />
  </video>;
}
