'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';

export function HomepageMotion() {
  useEffect(() => {
    const sections = document.querySelectorAll<HTMLElement>('[data-motion-section]');
    const observer = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        const section = target as HTMLElement;
        section.dataset.motionVisible = String(isIntersecting);
        if (isIntersecting) section.dataset.motionEntered = 'true';
      }
    });
    sections.forEach(section => observer.observe(section));

    const buttons = document.querySelectorAll<HTMLElement>('.motion-magnetic');
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const move = (event: PointerEvent) => {
      if (motion.matches || event.pointerType !== 'mouse') return;
      const button = event.currentTarget as HTMLElement;
      const bounds = button.getBoundingClientRect();
      button.style.setProperty('--magnet-x', `${(event.clientX - bounds.left - bounds.width / 2) * .12}px`);
      button.style.setProperty('--magnet-y', `${(event.clientY - bounds.top - bounds.height / 2) * .22}px`);
    };
    const reset = (event: PointerEvent) => {
      const button = event.currentTarget as HTMLElement;
      button.style.removeProperty('--magnet-x');
      button.style.removeProperty('--magnet-y');
    };
    buttons.forEach(button => {
      button.addEventListener('pointermove', move);
      button.addEventListener('pointerleave', reset);
    });
    return () => {
      observer.disconnect();
      buttons.forEach(button => {
        button.removeEventListener('pointermove', move);
        button.removeEventListener('pointerleave', reset);
      });
    };
  }, []);
  return null;
}

export function useInView<T extends Element>() {
  const ref = useRef<T>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return [ref, visible] as const;
}

export function NumberTicker({ value, digits = 0, suffix = '' }: { value: number; digits?: number; suffix?: string }) {
  const [ref, visible] = useInView<HTMLSpanElement>();
  const output = useRef<HTMLSpanElement>(null);
  const previous = useRef(0);

  useEffect(() => {
    const node = output.current;
    if (!visible || !node) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      node.textContent = value.toFixed(digits) + suffix;
      previous.current = value;
      return;
    }
    const from = previous.current;
    let frame: number;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 700);
      previous.current = from + (value - from) * (1 - (1 - t) ** 3);
      node.textContent = previous.current.toFixed(digits) + suffix;
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [visible, value, digits, suffix]);

  const label = value.toFixed(digits) + suffix;
  return <span ref={ref} className="motion-number">
    <span className="sr-only">{label}</span>
    <span aria-hidden="true" className="motion-number-size">{label}</span>
    <span aria-hidden="true" ref={output}>{label}</span>
  </span>;
}

export function delay(ms: number): CSSProperties {
  return { '--motion-delay': `${ms}ms` } as CSSProperties;
}

export function TextGenerateEffect({ text }: { text: string }) {
  return <span><span className="sr-only">{text}</span>{text.split(' ').map((word, index) => (
    <span key={index} aria-hidden="true"><span className="motion-word" style={delay(index * 23)}>{word}</span>{' '}</span>
  ))}</span>;
}

export function AnimatedBeam({ active }: { active: boolean }) {
  return <svg className="motion-beam" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M0 12H24" stroke="#c7d2fe" />
    {active && <path className="motion-beam-pulse" d="M0 12H24" stroke="#7c3aed" pathLength="24" />}
  </svg>;
}

export function HeroAtmosphere() {
  const [ref, visible] = useInView<HTMLDivElement>();
  useEffect(() => {
    const layer = ref.current;
    if (!layer || !visible) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const move = (event: PointerEvent) => {
      if (motion.matches || event.pointerType !== 'mouse') return;
      layer.style.setProperty('--hero-x', `${(event.clientX / innerWidth - .5) * 38}px`);
      layer.style.setProperty('--hero-y', `${(event.clientY / innerHeight - .5) * 28}px`);
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => window.removeEventListener('pointermove', move);
  }, [ref, visible]);

  return <div ref={ref} className="hero-atmosphere" data-visible={visible} aria-hidden="true">
    <div className="hero-aurora" />
    <div className="hero-silk" />
    <div className="hero-silk hero-silk-secondary" />
    {Array.from({ length: 14 }, (_, index) => (
      <i key={index} style={{ left: `${(index * 37 + 9) % 100}%`, top: `${(index * 23 + 12) % 75}%`, ...delay(index * -410) }} />
    ))}
  </div>;
}
