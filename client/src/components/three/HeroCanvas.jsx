import { useEffect, useRef, useState } from 'react';

// Mounts the Three.js venue scene behind the hero. The 3D code is loaded as a separate chunk,
// pauses when off screen or in a background tab, and respects "reduce motion".
export default function HeroCanvas({ className = '' }) {
  const ref = useRef(null);
  const [state, setState] = useState('loading'); // loading | ready | unsupported

  useEffect(() => {
    let scene;
    let observer;
    let cancelled = false;
    const onVisibility = () => (document.hidden ? scene?.stop() : scene?.start());

    (async () => {
      const { VenueScene, webglAvailable } = await import('./VenueScene.js');
      if (cancelled || !ref.current) return;
      if (!webglAvailable()) { setState('unsupported'); return; }
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const lowPower = window.innerWidth < 700 || (navigator.hardwareConcurrency || 8) <= 4;
      try {
        scene = new VenueScene(ref.current, { reducedMotion, quality: lowPower ? 'low' : 'high' });
      } catch {
        setState('unsupported');
        return;
      }
      setState('ready');
      observer = new IntersectionObserver(([entry]) => (entry.isIntersecting ? scene.start() : scene.stop()), { threshold: 0.01 });
      observer.observe(ref.current);
      document.addEventListener('visibilitychange', onVisibility);
    })();

    return () => {
      cancelled = true;
      observer?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      scene?.dispose();
    };
  }, []);

  return <div ref={ref} className={`hero-canvas ${className} is-${state}`} aria-hidden="true" />;
}
