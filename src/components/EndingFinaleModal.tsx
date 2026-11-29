import React from 'react';
import { X, Sparkles, Shield, Train, Globe, CheckCircle2, Compass } from 'lucide-react';
import { CAMPAIGN_ENDINGS } from '../data/lastSanctuaryCampaign';

interface EndingFinaleModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentMissionNumber: number;
  endingChoice?: 'local_rebuild' | 'united_survivors' | 'unknown_horizon';
  completedCount: number;
  onSelectEnding: (choice: 'local_rebuild' | 'united_survivors' | 'unknown_horizon') => void;
  onReplayFinaleScene?: () => void;
}

export const EndingFinaleModal: React.FC<EndingFinaleModalProps> = ({
  isOpen,
  onClose,
  currentMissionNumber,
  endingChoice,
  completedCount,
  onSelectEnding,
  onReplayFinaleScene,
}) => {
  if (!isOpen) return null;

  const activeEnding = CAMPAIGN_ENDINGS.find((e) => e.id === endingChoice) || CAMPAIGN_ENDINGS[0];
  const isCompletedFinale = currentMissionNumber >= 200 || completedCount >= 200;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-3 sm:p-6">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-amber-500/40 bg-neutral-950 text-neutral-100 shadow-2xl">
        {/* Top Banner */}
        <div className="relative flex items-center justify-between border-b border-neutral-800 bg-gradient-to-r from-amber-950/50 via-neutral-950 to-cyan-950/40 px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-500/40 bg-amber-500/15 text-amber-300">
              <Sparkles className="h-6 w-6" />
            </div>
            <div>
              <p className="text-[10px] font-mono font-bold uppercase tracking-[0.22em] text-amber-400">
                {isCompletedFinale ? 'Day 20 Finale · Reborn Free Exploration Active' : 'Day 20 · Mission 198 Rebirth Directive'}
              </p>
              <h2 className="text-lg sm:text-xl font-black tracking-wide text-neutral-50">
                LAST SANCTUARY: REBIRTH
              </h2>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-neutral-400 hover:bg-neutral-800 hover:text-white cursor-pointer"
            aria-label="Close ending panel"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Coalition Systems Summary */}
          <div className="grid gap-3 sm:grid-cols-3 text-xs">
            <div className="rounded-xl border border-cyan-800/50 bg-cyan-950/20 p-3.5">
              <div className="flex items-center gap-1.5 font-bold text-cyan-300">
                <Sparkles className="h-4 w-4" />
                <span>Crystal 6 · Aurelion</span>
              </div>
              <p className="mt-1 text-[11px] text-neutral-300">
                Anchored permanently at ground level inside Aurelion and harmonized with Chambers 1–5.
              </p>
            </div>
            <div className="rounded-xl border border-indigo-800/50 bg-indigo-950/20 p-3.5">
              <div className="flex items-center gap-1.5 font-bold text-indigo-300">
                <Shield className="h-4 w-4" />
                <span>ORION-9 &amp; Outpost 7</span>
              </div>
              <p className="mt-1 text-[11px] text-neutral-300">
                Commander Vance, Teams Alpha–Gamma &amp; Crystal Chambers 1–5 unified under survival protocol.
              </p>
            </div>
            <div className="rounded-xl border border-emerald-800/50 bg-emerald-950/20 p-3.5">
              <div className="flex items-center gap-1.5 font-bold text-emerald-300">
                <Train className="h-4 w-4" />
                <span>Railways &amp; Settlement</span>
              </div>
              <p className="mt-1 text-[11px] text-neutral-300">
                Restoration Yard energized, Track F1 expresses running &amp; Lost Settlement connected.
              </p>
            </div>
          </div>

          {!isCompletedFinale ? (
            <div className="space-y-3">
              <div>
                <h3 className="text-sm font-bold text-amber-200">Select Humanity’s Rebirth Directive</h3>
                <p className="mt-1 text-xs text-neutral-400">
                  Confirming a path advances Mission 198 to ignite the Crystal 6 Rebirth Pulse inside Aurelion without ever resetting completed missions or reverting the world.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                {CAMPAIGN_ENDINGS.map((ending) => (
                  <button
                    key={ending.id}
                    onClick={() => {
                      onSelectEnding(ending.id as 'local_rebuild' | 'united_survivors' | 'unknown_horizon');
                      onClose();
                    }}
                    className="flex flex-col justify-between rounded-xl border border-amber-600/40 bg-neutral-900/90 p-4 text-left hover:border-amber-400 hover:bg-amber-950/30 transition-all cursor-pointer"
                  >
                    <div>
                      <span className="text-xs font-bold text-amber-300">{ending.title}</span>
                      <p className="mt-2 text-[11px] text-neutral-300 leading-relaxed">{ending.description}</p>
                    </div>
                    <span className="mt-4 inline-flex items-center gap-1 text-[11px] font-bold text-amber-400">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Confirm Directive
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-emerald-700/50 bg-gradient-to-br from-emerald-950/30 to-neutral-900 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-emerald-400">
                    Chosen Rebirth Path
                  </span>
                  <h3 className="text-lg font-black text-neutral-50">{activeEnding.title}</h3>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-600/50 bg-emerald-950/70 px-3 py-1 text-xs font-bold text-emerald-300">
                  <Globe className="h-3.5 w-3.5" />
                  {Math.max(completedCount, 200)} / 200 Missions Preserved
                </span>
              </div>
              <p className="text-xs text-neutral-200 leading-relaxed">{activeEnding.description}</p>
              <div className="pt-2 flex flex-wrap items-center gap-3">
                <button
                  onClick={onClose}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 px-4 py-2 text-xs font-bold text-neutral-950 cursor-pointer transition-all"
                >
                  <Compass className="h-4 w-4" />
                  Continue Reborn Free Exploration
                </button>
                {onReplayFinaleScene && (
                  <button
                    onClick={() => {
                      onClose();
                      onReplayFinaleScene();
                    }}
                    className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 hover:bg-neutral-800 px-4 py-2 text-xs font-semibold text-neutral-200 cursor-pointer transition-all"
                  >
                    <Sparkles className="h-4 w-4 text-cyan-400" />
                    Watch Rebirth Finale Scene
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
