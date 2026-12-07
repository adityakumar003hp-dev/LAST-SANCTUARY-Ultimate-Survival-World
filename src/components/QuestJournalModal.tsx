import React, { useState } from 'react';
import { X, BookOpen, CheckCircle2, Circle, Award, Calendar, Compass, Train, MapPin, Check, Sparkles, Shield } from 'lucide-react';
import { Quest } from '../types/game';
import {
  LAST_SANCTUARY_CAMPAIGN,
  CAMPAIGN_TITLE,
  CAMPAIGN_DAY_COUNT,
  CAMPAIGN_EVENTS_PER_DAY,
  CAMPAIGN_EVENT_COUNT,
  CAMPAIGN_ENDINGS,
} from '../data/lastSanctuaryCampaign';
import { RESEARCH_STORY_UNLOCKS, RESEARCH_FACILITY_INDEX } from '../data/researchComplex';
import type { ResearchStoryUnlock, ResearchFacilityDefinition } from '../data/researchComplex';

interface QuestJournalModalProps {
  isOpen: boolean;
  onClose: () => void;
  quests: Quest[];
  currentDay?: number;
  prologuePhase?: string | null;
  onSelectEnding?: (choice: 'local_rebuild' | 'united_survivors' | 'unknown_horizon') => void;
  onPlayDayScene?: (day: number) => void;
  onOpenEnding?: () => void;
}

export const QuestJournalModal: React.FC<QuestJournalModalProps> = ({
  isOpen,
  onClose,
  quests,
  currentDay = 1,
  onSelectEnding,
  onPlayDayScene,
  onOpenEnding,
}) => {
  const [activeTab, setActiveTab] = useState<'directives' | 'campaign'>('directives');
  const [selectedDay, setSelectedDay] = useState<number>(Math.max(1, Math.min(CAMPAIGN_DAY_COUNT, currentDay)));

  if (!isOpen) return null;

  const dayEvents = LAST_SANCTUARY_CAMPAIGN.filter((e) => e.day === selectedDay);
  const currentDayTitle = dayEvents[0]?.dayTitle || `DAY ${selectedDay}`;
  const dayStartMission = (selectedDay - 1) * CAMPAIGN_EVENTS_PER_DAY + 1;
  const dayEndMission = selectedDay * CAMPAIGN_EVENTS_PER_DAY;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#04060a]/82 backdrop-blur-md p-3 sm:p-4">
      <div className="flex h-[88vh] w-full max-w-4xl flex-col rounded-2xl lsr-obsidian-glass lsr-corner-accent shadow-2xl text-[#f5f3ef] overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-[#d4a353]/15 border border-[#d4a353]/35 p-2 text-[#e6be70]">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[10px] font-mono font-bold uppercase tracking-[0.2em] text-[#e6be70] tabular-nums">
                Operations Chronicle · Day {currentDay} of {CAMPAIGN_DAY_COUNT}
              </p>
              <h2 className="text-base sm:text-lg font-display font-bold tracking-[0.04em]">Survivor Chronicle &amp; Mission Log</h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-xl bg-white/[0.04] border border-white/10 p-1 text-xs font-semibold">
              <button
                onClick={() => setActiveTab('directives')}
                className={`rounded-lg px-3 py-1.5 transition-all cursor-pointer font-display ${
                  activeTab === 'directives'
                    ? 'lsr-cta-gold text-neutral-950 font-bold shadow-sm'
                    : 'text-[#949ba8] hover:text-[#f5f3ef]'
                }`}
              >
                Directives ({quests.length})
              </button>
              <button
                onClick={() => setActiveTab('campaign')}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-all cursor-pointer font-display ${
                  activeTab === 'campaign'
                    ? 'lsr-cta-gold text-neutral-950 font-bold shadow-sm'
                    : 'text-[#949ba8] hover:text-[#f5f3ef]'
                }`}
              >
                <Calendar className="h-3.5 w-3.5" />
                <span>20-Day Campaign (200)</span>
              </button>
            </div>

            <button
              onClick={onClose}
              className="rounded-xl p-2 bg-white/[0.04] border border-white/10 hover:border-[#d4a353]/50 transition-colors text-[#949ba8] hover:text-[#f5f3ef] cursor-pointer"
              aria-label="Close chronicle"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        {activeTab === 'directives' ? (
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 flex flex-col gap-5">
            {quests.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-center py-12 text-[#949ba8]">
                <Compass className="h-10 w-10 mb-3 opacity-50 text-[#e6be70]" />
                <p className="text-sm font-display font-semibold text-[#f5f3ef]">No active field directives at this time.</p>
                <p className="text-xs text-[#949ba8] mt-1">Check the 20-Day Campaign tab or explore the world to receive new orders.</p>
              </div>
            ) : (
              quests.map((quest) => (
                <div
                  key={quest.id}
                  className={`rounded-2xl border p-5 transition-all ${
                    quest.completed
                      ? 'border-emerald-700/45 bg-emerald-950/20'
                      : 'border-white/10 bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-[#e6be70] block mb-1">
                        Day {quest.chapter} Mission
                      </span>
                      <h3 className="text-base font-display font-bold text-[#f5f3ef]">{quest.title}</h3>
                      <p className="mt-1 text-xs text-[#949ba8] leading-relaxed max-w-xl">
                        {quest.description}
                      </p>
                    </div>
                    {quest.completed && (
                      <span className="flex items-center gap-1 text-xs font-mono font-bold text-emerald-400 shrink-0">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Completed</span>
                      </span>
                    )}
                  </div>

                  <div className="mt-4 pt-4 border-t border-white/10 flex flex-col gap-2.5">
                    <span className="text-[11px] font-mono font-semibold text-[#949ba8] uppercase tracking-wider">
                      Directives
                    </span>
                    {quest.objectives.map((obj) => (
                      <div key={obj.id} className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          {obj.completed ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                          ) : (
                            <Circle className="h-4 w-4 text-white/25 shrink-0" />
                          )}
                          <span className={obj.completed ? 'text-[#949ba8] line-through' : 'text-[#f5f3ef]'}>
                            {obj.description}
                          </span>
                        </div>
                        <span className="font-mono text-[#e6be70] font-bold tabular-nums">
                          {obj.current} / {obj.target}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 pt-3 border-t border-white/10 flex items-center gap-2 text-xs text-[#e6be70]">
                    <Award className="h-4 w-4 text-[#e6be70]" />
                    <span className="font-semibold">Rewards:</span>
                    <span className="font-mono text-[#f5f3ef] tabular-nums">+{quest.rewards.xp} XP</span>
                    {quest.rewards.items && (
                      <span className="text-[#949ba8] font-mono tabular-nums">
                        · {quest.rewards.items.length} Supply Bundles
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          /* 20-Day Campaign Container */
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Day Selector Ribbon */}
            <div className="flex items-center gap-1.5 px-5 py-3 border-b border-white/10 bg-white/[0.02] overflow-x-auto">
              <span className="text-[11px] font-mono text-[#949ba8] uppercase font-semibold mr-1 shrink-0">
                Days 1–20:
              </span>
              {Array.from({ length: CAMPAIGN_DAY_COUNT }, (_, i) => i + 1).map((day) => {
                const isSelected = selectedDay === day;
                const isPast = day < currentDay;
                const isCurrent = day === currentDay;
                return (
                  <button
                    key={day}
                    onClick={() => setSelectedDay(day)}
                    className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-mono font-semibold whitespace-nowrap transition-all cursor-pointer tabular-nums ${
                      isSelected
                        ? 'lsr-cta-gold text-neutral-950 font-bold shadow-md'
                        : isCurrent
                        ? 'bg-[#d4a353]/18 text-[#f5d896] border border-[#e6be70]/60 hover:bg-[#d4a353]/28'
                        : isPast
                        ? 'bg-white/[0.05] text-[#f5f3ef] border border-white/10 hover:border-[#d4a353]/40'
                        : 'bg-white/[0.02] text-[#949ba8] border border-white/5 hover:text-[#f5f3ef]'
                    }`}
                  >
                    <span>D{day}</span>
                    {isPast && <Check className="h-3 w-3 text-emerald-400" />}
                    {isCurrent && !isSelected && <span className="text-[9px] text-[#e6be70]">·</span>}
                  </button>
                );
              })}
            </div>

            {/* Selected Day Banner */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 bg-white/[0.03] border-b border-white/10">
              <div>
                <span className="text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-[#e6be70] tabular-nums">
                  {CAMPAIGN_TITLE} · Day {selectedDay} of {CAMPAIGN_DAY_COUNT}
                </span>
                <h3 className="text-sm sm:text-base font-display font-bold text-[#f5f3ef]">{currentDayTitle}</h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {onPlayDayScene && (
                  <button
                    onClick={() => {
                      onPlayDayScene(selectedDay);
                      onClose();
                    }}
                    className="rounded-lg border border-[#d4a353]/45 bg-[#d4a353]/15 hover:bg-[#d4a353]/25 px-3 py-1.5 text-[11px] font-display font-bold text-[#f5d896] cursor-pointer transition-all"
                  >
                    Watch Day {selectedDay} Scene
                  </button>
                )}
                {selectedDay === 20 && onOpenEnding && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenEnding();
                    }}
                    className="rounded-lg border border-emerald-500/50 bg-emerald-950/60 hover:bg-emerald-900/70 px-3 py-1.5 text-[11px] font-display font-bold text-emerald-200 cursor-pointer transition-all"
                  >
                    Open Rebirth Finale
                  </button>
                )}
                <span className="text-xs font-mono text-[#949ba8] tabular-nums">
                  10 Missions ({dayStartMission}–{dayEndMission} of {CAMPAIGN_EVENT_COUNT})
                </span>
              </div>
            </div>

            {/* Crystal / Network Continuity Strip */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-2.5 bg-white/[0.015] border-b border-white/10 text-[11px] font-mono">
              <span className="inline-flex items-center gap-1.5 text-cyan-300">
                <Sparkles className="h-3 w-3" /> Crystal 6 Anchored @ Aurelion Courtyard
              </span>
              <span className="inline-flex items-center gap-1.5 text-indigo-300">
                <Shield className="h-3 w-3" /> Crystals 1–5 Chambers @ Outpost 7 Facility
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#e6be70]">
                <Train className="h-3 w-3" /> Railway Restoration @ X=340 · ORION-9 @ (220,-90)
              </span>
            </div>

            {/* Events Scroll Area */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 grid gap-4">
              {selectedDay === 20 && quests.some((q) => q.id === 'ls_campaign_m198') && (
                <div className="rounded-xl border border-[#d4a353]/45 bg-[#d4a353]/10 p-4">
                  <h4 className="text-sm font-display font-bold text-[#f5d896]">Choose Humanity’s Rebirth Directive</h4>
                  <p className="mt-1 text-xs text-[#949ba8]">This choice shapes the Day 20 Rebirth finale without erasing any existing world locations or progress.</p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-3">
                    {CAMPAIGN_ENDINGS.map((ending) => (
                      <button
                        key={ending.id}
                        onClick={() => onSelectEnding?.(ending.id as 'local_rebuild' | 'united_survivors' | 'unknown_horizon')}
                        className="rounded-xl lsr-btn-obsidian px-3 py-2.5 text-left cursor-pointer"
                      >
                        <span className="block text-xs font-display font-bold text-[#e6be70]">{ending.title}</span>
                        <span className="mt-1 block text-[11px] text-[#949ba8]">{ending.description}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {(() => {
                const campaignQuest = quests.find((q) => q.id.startsWith('ls_campaign_m'));
                const activeMissionNumber = campaignQuest
                  ? parseInt(campaignQuest.id.replace('ls_campaign_m', ''), 10) || dayStartMission
                  : dayStartMission;

                return dayEvents.map((evt) => {
                  const isMissionDone = evt.mission < activeMissionNumber || (evt.mission === activeMissionNumber && campaignQuest?.completed);
                  const isMissionActive = evt.mission === activeMissionNumber && !campaignQuest?.completed;
                  const researchUnlock = RESEARCH_STORY_UNLOCKS.find((entry: ResearchStoryUnlock) => entry.mission === evt.mission);
                  const researchFacility = researchUnlock
                    ? RESEARCH_FACILITY_INDEX.find((facility: ResearchFacilityDefinition) => facility.id === researchUnlock.facilityId)
                    : undefined;

                  const displayObjectives =
                    isMissionActive && campaignQuest
                      ? campaignQuest.objectives.map((o) => ({ desc: o.description, done: o.completed, current: o.current, target: o.target }))
                      : evt.objectives.map((desc) => ({ desc, done: isMissionDone, current: isMissionDone ? 1 : 0, target: 1 }));

                  return (
                    <div
                      key={evt.id}
                      className={`rounded-xl border p-4 transition-all ${
                        isMissionDone
                          ? 'border-emerald-700/35 bg-emerald-950/15'
                          : isMissionActive
                          ? 'border-[#e6be70]/75 bg-[#d4a353]/10 shadow-md shadow-[#d4a353]/10'
                          : 'border-white/10 bg-white/[0.02] opacity-85'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`text-xs font-mono font-bold px-2 py-0.5 rounded tabular-nums ${
                              isMissionActive
                                ? 'lsr-cta-gold text-neutral-950 font-extrabold'
                                : 'text-[#e6be70] bg-[#d4a353]/15 border border-[#d4a353]/35'
                            }`}
                          >
                            M{evt.mission.toString().padStart(3, '0')}
                          </span>
                          <h4 className="text-sm font-display font-bold text-[#f5f3ef]">{evt.title}</h4>
                        </div>

                        <div className="flex items-center gap-2.5 flex-wrap text-[11px] font-mono">
                          <span className="text-violet-300">{evt.friendFocus}</span>
                          {evt.cinematic && (
                            <span className="text-rose-300">
                              · Cinematic: {evt.cinematic.title}
                            </span>
                          )}
                          <span className="flex items-center gap-1 text-[#949ba8]">
                            · <MapPin className="h-3 w-3 text-cyan-400" />
                            <span className="capitalize">{evt.location.replace(/_/g, ' ')}</span>
                          </span>

                          {evt.railwayControl && (
                            <span className="flex items-center gap-1 text-sky-300">
                              · <Train className="h-3 w-3 text-sky-400" />
                              <span>{evt.railwayControl}</span>
                            </span>
                          )}

                          {isMissionDone ? (
                            <span className="flex items-center gap-1 text-emerald-400 font-bold">
                              · <CheckCircle2 className="h-3 w-3" />
                              <span>Completed</span>
                            </span>
                          ) : isMissionActive ? (
                            <span className="text-[#e6be70] font-bold uppercase tracking-wider">
                              · Active Checkpoint
                            </span>
                          ) : (
                            <span className="text-[#949ba8]/70">
                              · Upcoming
                            </span>
                          )}
                        </div>
                      </div>

                      <p className="mt-2 text-xs text-[#949ba8] leading-relaxed">{evt.summary}</p>
                      {researchFacility && researchUnlock && (
                        <div className="mt-3 rounded-lg border border-cyan-800/45 bg-cyan-950/20 p-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-cyan-300">
                              Research Facility · {researchFacility.classification}
                            </span>
                            <span className="text-[10px] font-mono text-cyan-400">CLASSIFIED INTEL</span>
                          </div>
                          <p className="mt-1 text-xs font-display font-semibold text-cyan-100">{researchFacility.name}</p>
                          <p className="mt-1 text-[11px] text-[#949ba8]">{researchFacility.purpose}</p>
                          <p className="mt-2 text-[11px] text-[#f5d896]">Classified discovery: {researchUnlock.clue}</p>
                        </div>
                      )}

                      <div className="mt-3 pt-3 border-t border-white/10 flex flex-col gap-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono font-semibold text-[#949ba8] uppercase tracking-wider">
                            Directives
                          </span>
                          {isMissionActive && (
                            <span className="text-[10px] font-mono text-[#e6be70] tabular-nums">
                              {displayObjectives.filter((o) => o.done).length} / {displayObjectives.length} Completed
                            </span>
                          )}
                        </div>
                        {displayObjectives.map((obj, idx) => (
                          <div key={idx} className="flex items-center justify-between gap-2 text-xs text-[#949ba8]">
                            <div className="flex items-center gap-2">
                              {obj.done ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                              ) : (
                                <Circle className="h-3.5 w-3.5 text-white/25 shrink-0" />
                              )}
                              <span className={obj.done ? 'text-[#949ba8] line-through' : 'text-[#f5f3ef]'}>
                                {obj.desc}
                              </span>
                            </div>
                            {isMissionActive && obj.target > 1 && (
                              <span className="text-[11px] font-mono text-[#e6be70] tabular-nums">
                                {obj.current} / {obj.target}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                });
              })()}
            </div>

            {selectedDay === 20 && (
              <div className="mx-5 mb-4 rounded-xl border border-emerald-700/45 bg-emerald-950/25 p-4">
                <div className="flex items-center gap-2 text-emerald-300 font-display font-bold text-sm">
                  <Compass className="h-4 w-4" /> Mission 200 unlocks permanent Reborn Free Exploration
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#949ba8]">
                  Completed missions never reset and the reborn Day 20 world never reverts. Keep Aurelion, Crystal 6, ORION-9, the Crystal Research Facility, the restored Railway Network, all vehicles, and the unified settlements forever.
                </p>
              </div>
            )}
          </div>
        )}

        <footer className="border-t border-white/10 px-5 py-3 text-xs text-[#949ba8] flex items-center justify-between bg-white/[0.02]">
          <span>{CAMPAIGN_TITLE} · 20 Days × 10 Missions = 200 Story Missions · Free Exploration after Mission 200</span>
          <span className="font-mono text-[#e6be70]">Press [J] or [Esc] to exit</span>
        </footer>
      </div>
    </div>
  );
};
