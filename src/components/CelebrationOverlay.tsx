import React, { useEffect, useRef } from 'react';
import { Trophy } from 'lucide-react';

export interface CelebrationEvent {
  id: number;
  title: string;
  subtitle?: string;
  xpDelta?: number;
  intensity?: 'mini' | 'big';
}

interface CelebrationOverlayProps {
  event: CelebrationEvent | null;
  onDone: () => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rot: number;
  vrot: number;
  life: number;
}

const COLORS = ['#10b981', '#0ea5e9', '#f59e0b', '#f43f5e', '#8b5cf6', '#eab308'];

export const CelebrationOverlay: React.FC<CelebrationOverlayProps> = ({ event, onDone }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!event) return;

    // Gentle haptic feedback on supported mobile devices
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(event.intensity === 'big' ? [25, 40, 30] : 18);
      }
    } catch {
      // Ignore unsupported environments
    }

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    let rafId = 0;

    if (canvas && ctx) {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.scale(dpr, dpr);

      const count = event.intensity === 'big' ? 75 : 32;
      const particles: Particle[] = Array.from({ length: count }, () => {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.4;
        const speed = (event.intensity === 'big' ? 7 : 5) + Math.random() * 6;
        return {
          x: w / 2 + (Math.random() - 0.5) * 120,
          y: h * 0.28 + (Math.random() - 0.5) * 30,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.5,
          size: 5 + Math.random() * 5,
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.25,
          life: 1
        };
      });

      const tick = () => {
        ctx.clearRect(0, 0, w, h);
        let alive = false;
        for (const p of particles) {
          if (p.life <= 0) continue;
          alive = true;
          p.x += p.vx;
          p.y += p.vy;
          p.vy += 0.28; // gravity
          p.vx *= 0.985;
          p.rot += p.vrot;
          p.life -= 0.015;

          ctx.save();
          ctx.globalAlpha = Math.max(0, p.life);
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
          ctx.restore();
        }
        if (alive) {
          rafId = requestAnimationFrame(tick);
        }
      };
      rafId = requestAnimationFrame(tick);
    }

    const timer = window.setTimeout(onDone, event.intensity === 'big' ? 2800 : 1900);
    return () => {
      window.clearTimeout(timer);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [event, onDone]);

  if (!event) return null;

  return (
    <div className="fixed inset-0 z-50 pointer-events-none flex items-start justify-center pt-16 sm:pt-20 px-4">
      <canvas ref={canvasRef} className="fixed inset-0 w-full h-full pointer-events-none" />
      <div className="card-reveal relative max-w-sm w-full px-4 py-3 rounded-2xl bg-[var(--fg)] text-[var(--bg)] shadow-2xl border border-white/15 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-amber-400/20 text-amber-400 flex items-center justify-center shrink-0">
          <Trophy className="w-5 h-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold leading-snug">{event.title}</div>
          {event.subtitle && (
            <div className="text-xs opacity-85 mt-0.5 leading-snug">{event.subtitle}</div>
          )}
        </div>
        {event.xpDelta && event.xpDelta > 0 && (
          <span className="shrink-0 px-2.5 py-1 rounded-full bg-emerald-500 text-white text-xs font-extrabold tabular-nums">
            +{event.xpDelta} XP
          </span>
        )}
      </div>
    </div>
  );
};
