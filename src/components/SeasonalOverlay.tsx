import { useMemo } from 'react';
import type { SeasonTheme } from '../types/store';

interface SeasonalOverlayProps {
  theme?: SeasonTheme;
}

interface ParticleConfig {
  id: number;
  leftClass: string;
  sizeClass: string;
  animClass: string;
  durationClass: string;
  delayClass: string;
  glyph: string;
}

const LEFT_CLASSES = [
  'left-[3%]',
  'left-[9%]',
  'left-[16%]',
  'left-[23%]',
  'left-[31%]',
  'left-[39%]',
  'left-[46%]',
  'left-[54%]',
  'left-[62%]',
  'left-[69%]',
  'left-[76%]',
  'left-[83%]',
  'left-[90%]',
  'left-[95%]',
];

const DURATION_CLASSES = [
  '[animation-duration:24s]',
  '[animation-duration:28s]',
  '[animation-duration:32s]',
  '[animation-duration:36s]',
  '[animation-duration:30s]',
  '[animation-duration:26s]',
];

const DELAY_CLASSES = [
  '[animation-delay:0s]',
  '[animation-delay:-5s]',
  '[animation-delay:-10s]',
  '[animation-delay:-15s]',
  '[animation-delay:-20s]',
  '[animation-delay:-25s]',
];

const THEME_CONFIG: Record<
  Exclude<SeasonTheme, 'default'>,
  {
    tintClass: string;
    topBarClass: string;
    glyphs: string[];
    textColor: string;
    sizeClasses: string[];
    label: string;
  }
> = {
  winter: {
    tintClass:
      'bg-gradient-to-b from-sky-200/20 via-transparent to-cyan-100/15',
    topBarClass: 'bg-gradient-to-r from-sky-300/60 via-white/80 to-cyan-300/60',
    glyphs: ['❄', '❅', '✻', '•'],
    textColor: 'text-sky-400/80 drop-shadow-[0_1px_2px_rgba(255,255,255,0.9)]',
    sizeClasses: ['text-sm', 'text-lg', 'text-xl', 'text-base'],
    label: 'Mùa đông',
  },
  spring: {
    tintClass:
      'bg-gradient-to-b from-pink-200/20 via-transparent to-emerald-100/15',
    topBarClass: 'bg-gradient-to-r from-pink-300/60 via-rose-200/70 to-emerald-300/60',
    glyphs: ['🌸', '✿', '❀', '🌷'],
    textColor: 'text-pink-400/85 drop-shadow-[0_1px_2px_rgba(255,255,255,0.7)]',
    sizeClasses: ['text-sm', 'text-base', 'text-lg', 'text-xs'],
    label: 'Mùa xuân',
  },
  summer: {
    tintClass:
      'bg-gradient-to-b from-amber-200/25 via-transparent to-sky-100/15',
    topBarClass: 'bg-gradient-to-r from-amber-300/70 via-yellow-200/75 to-sky-300/60',
    glyphs: ['✦', '☀', '✨', '🌼'],
    textColor: 'text-amber-400/75 drop-shadow-[0_0_6px_rgba(251,191,36,0.5)]',
    sizeClasses: ['text-sm', 'text-base', 'text-lg', 'text-xs'],
    label: 'Mùa hạ',
  },
  autumn: {
    tintClass:
      'bg-gradient-to-b from-orange-200/20 via-transparent to-amber-100/20',
    topBarClass: 'bg-gradient-to-r from-orange-400/65 via-amber-300/70 to-red-300/60',
    glyphs: ['🍁', '🍂', '🍃', '✿'],
    textColor: 'text-orange-500/80 drop-shadow-[0_1px_2px_rgba(255,255,255,0.5)]',
    sizeClasses: ['text-sm', 'text-base', 'text-lg', 'text-base'],
    label: 'Mùa thu',
  },
};

export function SeasonalOverlay({ theme = 'default' }: SeasonalOverlayProps) {
  const particles = useMemo<ParticleConfig[]>(() => {
    if (theme === 'default') return [];
    const cfg = THEME_CONFIG[theme];
    return LEFT_CLASSES.map((leftClass, i) => ({
      id: i,
      leftClass,
      sizeClass: cfg.sizeClasses[i % cfg.sizeClasses.length],
      animClass: i % 2 === 0 ? 'seasonal-particle-fall' : 'seasonal-particle-drift',
      durationClass: DURATION_CLASSES[i % DURATION_CLASSES.length],
      delayClass: DELAY_CLASSES[i % DELAY_CLASSES.length],
      glyph: cfg.glyphs[i % cfg.glyphs.length],
    }));
  }, [theme]);

  if (theme === 'default') return null;
  const cfg = THEME_CONFIG[theme];

  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 overflow-hidden select-none"
      aria-hidden="true"
    >
      <div className={`absolute inset-0 ${cfg.tintClass}`} />
      <div className={`absolute inset-x-0 top-0 h-1 ${cfg.topBarClass}`} />
      {theme === 'summer' && (
        <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-amber-300/25 blur-3xl" />
      )}
      {theme === 'winter' && (
        <>
          <div className="absolute -left-20 -top-20 h-64 w-64 rounded-full bg-sky-200/30 blur-3xl" />
          <div className="absolute -bottom-24 -right-20 h-64 w-64 rounded-full bg-cyan-200/25 blur-3xl" />
        </>
      )}
      {particles.map((p) => (
        <span
          key={`${theme}-${p.id}`}
          className={`absolute -top-8 ${p.leftClass} ${p.sizeClass} ${p.animClass} ${p.durationClass} ${p.delayClass} ${cfg.textColor}`}
        >
          {p.glyph}
        </span>
      ))}
    </div>
  );
}
