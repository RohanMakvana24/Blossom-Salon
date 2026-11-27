import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { Critter } from '@/components/ui/fuzzy-critter-footer';
import './salon-wordmark.css';
import LogoIcon from '@/assets/logo/logo-icon';

const FuzzyCritterFooter = lazy(() => import('@/components/ui/fuzzy-critter-footer'));
const critters: Critter[] = [
  { shape: 'dryer', colors: ['#c384a2', '#f6d5e5'], eyes: 'big', size: 1.332 },
  { shape: 'scissors', colors: ['#b84a7e', '#f7b8d5'], eyes: 'big', size: 1.332 },
  { shape: 'lotus', colors: ['#d40769', '#ff80bf'], eyes: 'big', size: 1.332 },
  { shape: 'brush', colors: ['#bb715e', '#f7c7ae'], eyes: 'big', size: 1.332 },
  { shape: 'polish', colors: ['#6d937a', '#d2e8be'], eyes: 'big', size: 1.332 },
  { shape: 'spray', colors: ['#a286bd', '#ebd7fb'], eyes: 'big', size: 1.332 },
];

export function SalonWordmark() {
  const root = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!root.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setVisible(true); observer.disconnect(); }
    }, { rootMargin: '350px' });
    observer.observe(root.current);
    return () => observer.disconnect();
  }, []);
  const waveAnimations = useRef<Animation[]>([]);
  const pointerFrame = useRef(0);
  useEffect(() => () => {
    cancelAnimationFrame(pointerFrame.current);
    waveAnimations.current.forEach(animation => animation.cancel());
  }, []);
  const glyphs = () => Array.from(root.current?.querySelectorAll<SVGGraphicsElement>('.blossom-logo-lettering > path, .blossom-logo-lotus') ?? []);
  const resetLetters = () => {
    cancelAnimationFrame(pointerFrame.current);
    glyphs().forEach(letter => { letter.style.transform = ''; });
  };
  const followPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const { clientX, clientY } = event;
    cancelAnimationFrame(pointerFrame.current);
    pointerFrame.current = requestAnimationFrame(() => {
      glyphs().forEach(letter => {
        const svg = letter.ownerSVGElement;
        if (!svg) return;
        const bounds = svg.getBoundingClientRect();
        const box = letter.getBBox();
        const scale = bounds.width / 920;
        const centerX = bounds.left + (box.x + box.width / 2) * scale;
        const centerY = bounds.top + (box.y + box.height / 2) * scale;
        const dx = clientX - centerX, dy = clientY - centerY;
        const influence = Math.max(0, 1 - Math.hypot(dx,dy) / Math.max(120,bounds.width * .23));
        letter.style.transform = 'translate(' + (dx * influence * .12 / scale) + 'px,' + (-influence * 16 / scale) + 'px) rotate(' + (dx / Math.max(120,bounds.width * .23) * influence * 16) + 'deg)';
      });
    });
  };
  const playWave = () => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    waveAnimations.current.forEach(animation => animation.cancel());
    const letters = glyphs().sort((a,b) => a.getBBox().x - b.getBBox().x);
    waveAnimations.current = letters.map((letter,index) => letter.animate([
      { transform: 'translateY(0) rotate(0deg)' },
      { transform: 'translateY(-28px) rotate(-7deg)', offset: .35 },
      { transform: 'translateY(7px) rotate(3deg)', offset: .7 },
      { transform: 'translateY(0) rotate(0deg)' }
    ], { duration: 700, delay: index * 65, easing: 'cubic-bezier(.22,1,.36,1)' }));
  };
  const fallback = <div className="blossom-wordmark-placeholder" aria-label="BLOSSOM"><LogoIcon variant="auto" /></div>;
  return <div ref={root} className="blossom-signoff" onPointerMove={followPointer} onPointerLeave={resetLetters} onPointerDown={playWave}>{visible ? <Suspense fallback={fallback}><FuzzyCritterFooter wordmark="BLOSSOM" wordmarkVisual={<LogoIcon variant="auto" />} critters={critters} sound={false} density={.65} curve idleHops wind={.7} className="blossom-wordmark" dropLabel="" /></Suspense> : fallback}</div>;
}
