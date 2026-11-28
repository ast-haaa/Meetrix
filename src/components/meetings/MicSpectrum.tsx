'use client';

import { useEffect, useRef } from 'react';
import { useInView } from '@/components/ui/Motion';

export function MicSpectrum({ stream }: { stream: MediaStream | null }) {
  const [ref, visible] = useInView<HTMLDivElement>();
  const bars = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(() => {
    if (!stream || !visible || !window.AudioContext) return;
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = .78;
    const source = context.createMediaStreamSource(stream);
    source.connect(analyser);
    void context.resume().catch(() => {});
    const samples = new Uint8Array(analyser.frequencyBinCount);
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let frame: number;
    let last = 0;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (document.hidden || now - last < (motion.matches ? 250 : 33)) return;
      last = now;
      analyser.getByteFrequencyData(samples);
      for (let i = 0; i < bars.current.length; i++) {
        const bin = 2 + Math.floor(i ** 1.55);
        const level = Math.max(samples[bin], samples[bin + 1], samples[bin + 2]) / 255;
        bars.current[i]?.style.setProperty('--mic-level', String(.09 + level * .91));
      }
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      source.disconnect();
      void context.close().catch(() => {});
    };
  }, [stream, visible]);

  return <div ref={ref} aria-hidden="true" className="flex items-center gap-1.5 h-10 flex-1 justify-center px-4">
    {Array.from({ length: 15 }, (_, index) => <span
      key={index}
      ref={element => { bars.current[index] = element; }}
      className="motion-mic-bar w-2 h-full rounded-full bg-gradient-to-t from-[#4F46E5] to-rose-500"
    />)}
  </div>;
}
