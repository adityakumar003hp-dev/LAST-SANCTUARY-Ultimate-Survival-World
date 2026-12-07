import React from 'react';
import { FastForward, Shield } from 'lucide-react';
import { PrologueSubtitle, ProloguePhase } from '../../types/prologue';

interface CinematicOverlayProps {
  phase: ProloguePhase;
  subtitle: PrologueSubtitle | null;
  titleBanner: { title: string; subtitle: string; day: string } | null;
  objective: string | null;
  onSkipScene: () => void;
  onSkipPrologue: () => void;
}

export const CinematicOverlay: React.FC<CinematicOverlayProps> = ({
  phase,
  subtitle,
  titleBanner,
  objective,
  onSkipScene,
  onSkipPrologue,
}) => {
  const isCinematicMode =
    phase === 'intro_cinematic' ||
    phase === 'ch7_the_meteorite' ||
    phase === 'ch13_the_world_awaits' ||
    phase === 'day2_meteorite_cinematic' ||
    phase === 'day2_impact_aftermath' ||
    phase === 'day2_final_cinematic' || Boolean(titleBanner?.day?.includes('CINEMATIC'));

  if (phase === 'completed' && !subtitle && !objective && !titleBanner) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-[var(--z-cinematic,55)] flex flex-col justify-between overflow-hidden select-none font-sans">
      {/* Top Letterbox Bar */}
      <div
        className={`w-full bg-black/95 transition-all duration-700 ease-in-out shrink-0 ${
          isCinematicMode ? 'h-10 sm:h-14 md:h-18' : 'h-0'
        }`}
      />

      {/* Top Navigation & Controls Container with Safe Areas */}
      <div className="relative w-full flex items-start justify-between px-3 sm:px-6 pt-[max(0.5rem,var(--sat))] pointer-events-none">
        {/* Objective Toast (Left/Center slot, non-colliding) */}
        {objective && phase !== 'completed' && (
          <div className="pointer-events-none flex items-center gap-2.5 rounded-xl lsr-hud-surface-gold lsr-corner-accent px-3.5 py-2 text-xs text-[#f5f3ef] shadow-2xl max-w-[calc(100vw-120px)] sm:max-w-md animate-in fade-in slide-in-from-top-2">
            <div className="flex flex-col min-w-0">
              <span className="font-mono font-bold text-[#e6be70] uppercase tracking-[0.16em] text-[9px] sm:text-[10px]">
                {titleBanner?.day?.split('•')[0]?.trim() || 'STORY OBJECTIVE'}
              </span>
              <span className="text-[#f5f3ef] text-xs font-medium truncate">{objective}</span>
            </div>
          </div>
        )}

        {/* Dedicated Skip Options Slot (Compact, never touches objective) */}
        {phase !== 'completed' && (
          <div className="pointer-events-auto ml-auto flex items-center gap-2 shrink-0 pl-2">
            {isCinematicMode && (
              <button
                onClick={onSkipScene}
                className="flex items-center gap-1.5 rounded-xl lsr-btn-obsidian px-3 py-1.5 text-[11px] sm:text-xs font-semibold transition-all cursor-pointer shadow-lg active:scale-95 whitespace-nowrap"
                title="Skip Current Cutscene"
              >
                <FastForward className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-[#e6be70]" />
                <span className="hidden xs:inline">Skip Scene</span>
              </button>
            )}
            <button
              onClick={onSkipPrologue}
              className="flex items-center gap-1.5 rounded-xl border border-[#d4a353]/50 bg-[#d4a353]/15 hover:bg-[#d4a353]/25 px-3 py-1.5 text-[11px] sm:text-xs font-display font-bold text-[#f5d896] transition-all cursor-pointer shadow-lg active:scale-95 whitespace-nowrap"
              title="Jump straight to underground shelter and open-world survival"
            >
              <Shield className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
              <span>Skip Prologue</span>
            </button>
          </div>
        )}
      </div>

      {/* Center Grand Title Banner (Cinematic Chapter Card) */}
      {titleBanner && (
        <div className="my-auto flex flex-col items-center justify-center text-center px-6 py-6 max-w-[92vw] sm:max-w-2xl mx-auto rounded-2xl lsr-obsidian-glass lsr-corner-accent shadow-2xl animate-in fade-in zoom-in-95 duration-500">
          <div className="text-[10px] sm:text-xs font-mono font-bold tracking-[0.26em] text-[#e6be70] uppercase mb-2">
            {titleBanner.day}
          </div>
          <div className="lsr-gold-rule w-24 mb-3" />
          <h1 className="text-2xl sm:text-4xl md:text-5xl font-display font-bold tracking-[0.06em] text-[#f5f3ef] drop-shadow-2xl leading-tight">
            {titleBanner.title}
          </h1>
          <h2 className="text-xs sm:text-base md:text-lg font-display font-semibold tracking-[0.2em] text-rose-400 uppercase mt-2">
            {titleBanner.subtitle}
          </h2>
        </div>
      )}

      {/* Subtitle / Dialogue Card (Placed safely ABOVE bottom controls) */}
      <div className="relative w-full flex flex-col items-center justify-end px-3 sm:px-6 pb-[calc(max(0.5rem,var(--sab))+5.5rem)] sm:pb-[calc(max(0.5rem,var(--sab))+4.5rem)] pointer-events-none">
        {subtitle && (
          <div className="pointer-events-none w-full max-w-lg rounded-2xl lsr-hud-surface-gold p-3.5 sm:p-4 shadow-2xl transition-all animate-in fade-in slide-in-from-bottom-2">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[11px] sm:text-xs font-display font-bold uppercase tracking-[0.16em] text-[#e6be70]">
                {subtitle.speaker}
              </span>
              {subtitle.role && (
                <span className="text-[10px] font-mono text-[#949ba8]">
                  · {subtitle.role}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm font-normal text-[#f5f3ef] leading-snug sm:leading-relaxed">
              &ldquo;{subtitle.text}&rdquo;
            </p>
          </div>
        )}
      </div>

      {/* Bottom Letterbox Bar */}
      <div
        className={`w-full bg-black/95 transition-all duration-700 ease-in-out shrink-0 ${
          isCinematicMode ? 'h-10 sm:h-14 md:h-18' : 'h-0'
        }`}
      />
    </div>
  );
};
