import React, { useEffect, useState } from 'react';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import emblemSanctuaryCrest from '../assets/images/emblem_sanctuary_crest_1796663180269.jpg';
import heroSanctuaryBackdrop from '../assets/images/hero_sanctuary_backdrop_1796663178830.jpg';

interface StartupSplashScreenProps {
  bootstrapReady: boolean;
  statusLabel: string;
  onComplete: () => void;
}

const EMBER_NODES = [
  { left: '14%', delay: '0s', duration: '9s', size: 3 },
  { left: '28%', delay: '1.6s', duration: '11s', size: 2 },
  { left: '44%', delay: '0.8s', duration: '10s', size: 3 },
  { left: '61%', delay: '2.2s', duration: '12s', size: 2 },
  { left: '76%', delay: '0.4s', duration: '9.5s', size: 3 },
  { left: '88%', delay: '1.9s', duration: '10.5s', size: 2 },
];

export const StartupSplashScreen: React.FC<StartupSplashScreenProps> = ({
  bootstrapReady,
  statusLabel,
  onComplete,
}) => {
  const [progress, setProgress] = useState(14);
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    const start = performance.now();
    const minDurationMs = 1550;
    const rafState = { id: 0, finished: false };

    const tick = (now: number) => {
      const elapsed = now - start;
      const ratio = Math.min(1, elapsed / minDurationMs);
      const target = bootstrapReady ? Math.round(18 + ratio * 82) : Math.min(86, Math.round(18 + ratio * 68));
      setProgress((prev) => Math.max(prev, target));

      if (bootstrapReady && ratio >= 1 && !rafState.finished) {
        rafState.finished = true;
        setProgress(100);
        setFadingOut(true);
        window.setTimeout(onComplete, 320);
        return;
      }
      rafState.id = window.requestAnimationFrame(tick);
    };

    rafState.id = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafState.id);
  }, [bootstrapReady, onComplete]);

  const handleSkip = () => {
    if (!bootstrapReady) return;
    setFadingOut(true);
    window.setTimeout(onComplete, 180);
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#04060a] text-slate-100 select-none overflow-hidden transition-opacity duration-300 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Atmospheric Post-Apocalyptic Environment (GPU lightweight layer) */}
      <img
        src={heroSanctuaryBackdrop}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35 animate-lsr-hero-drift"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_38%,rgba(229,185,99,0.16)_0%,rgba(6,9,15,0.86)_48%,#04060a_100%)]"
      />

      {/* Subtle Low-Heat Particle Embers */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {EMBER_NODES.map((ember, idx) => (
          <span
            key={idx}
            className="animate-hud-spore absolute bottom-[-10px] rounded-full bg-[#f4d58d]/60"
            style={{
              left: ember.left,
              width: `${ember.size}px`,
              height: `${ember.size}px`,
              animationDelay: ember.delay,
              animationDuration: ember.duration,
            }}
          />
        ))}
      </div>

      {/* Central Animated Crest & Logo */}
      <div className="relative z-10 flex w-full max-w-md flex-col items-center px-6 text-center">
        <div className="relative mb-6 flex h-24 w-24 items-center justify-center">
          <div className="absolute inset-0 rounded-full border border-[#e5b963]/30 animate-spin" style={{ animationDuration: '12s' }} />
          <div className="absolute inset-1.5 rounded-full border-2 border-transparent border-t-[#f4d58d] animate-spin" style={{ animationDuration: '2.4s' }} />
          <img
            src={emblemSanctuaryCrest}
            alt="Last Sanctuary Crest"
            referrerPolicy="no-referrer"
            className="h-[74px] w-[74px] rounded-full border border-[#e5b963]/55 object-cover shadow-[0_0_32px_rgba(229,185,99,0.3)]"
          />
        </div>

        <div className="text-[11px] font-mono tracking-[0.26em] text-[#e5b963] uppercase">
          Sanctuary Network Initialization
        </div>

        <h1 className="mt-2 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
          LAST SANCTUARY
        </h1>
        <div className="mt-1 font-display text-sm sm:text-base font-bold tracking-[0.34em] text-[#f4d58d]">
          ULTIMATE SURVIVAL WORLD
        </div>

        {/* Real Progress Meter */}
        <div className="mt-8 w-full">
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-300 mb-2 tabular-nums">
            <span className="inline-flex items-center gap-1.5 truncate">
              <ShieldCheck className="h-3.5 w-3.5 text-[#e5b963] shrink-0" />
              <span className="truncate">{statusLabel}</span>
            </span>
            <span className="text-[#f4d58d] font-semibold shrink-0">{progress}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10 border border-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#c78d2f] via-[#e5b963] to-[#f6dca0] transition-[width] duration-150 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          disabled={!bootstrapReady}
          onClick={handleSkip}
          className="mt-6 inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-mono text-slate-300 hover:border-[#e5b963]/50 hover:text-[#f4d58d] disabled:opacity-40 cursor-pointer transition-colors"
        >
          <span>{bootstrapReady ? 'Skip Animation' : 'Verifying Security...'}</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
