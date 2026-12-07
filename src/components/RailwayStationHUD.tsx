import React, { useState, useEffect } from 'react';
import { soundEngine } from '../utils/audio';
import { stationAnnouncementSystem, StationAnnouncement } from '../engine/world/MultilingualAnnouncementSystem';

interface RailwayStationHUDProps {
  isVisible: boolean;
  activeTrainInfo?: {
    trainNumber: string;
    trainName: string;
    route: string;
    status: string;
    platform: number;
    countdownSeconds?: number;
  } | null;
  currentFloor: number; // 0, 1, 2, 3, 4
  onSelectFloor: (floor: 0 | 1 | 2 | 3 | 4) => void;
  onNavigateToFacility: (facilityType: 'restaurant' | 'shops' | 'medical' | 'police' | 'toilets' | 'lifts' | 'escalators') => void;
  onOpenTickets: () => void;
  onOpenOperations: () => void;
  onOpenDispatch?: () => void;
  onOpenMap: () => void;
  onOpenJourney: () => void;
  onOpenPause?: () => void;
  activeFacilityWaypoint?: { label: string; distanceMeters: number } | null;
}

export const RailwayStationHUD: React.FC<RailwayStationHUDProps> = ({
  isVisible,
  activeTrainInfo,
  currentFloor,
  onSelectFloor,
  onNavigateToFacility,
  onOpenTickets,
  onOpenOperations,
  onOpenDispatch,
  onOpenMap,
  onOpenJourney,
  onOpenPause,
  activeFacilityWaypoint,
}) => {
  const [announcement, setAnnouncement] = useState<StationAnnouncement | null>(null);
  const [isLanguageHindi, setIsLanguageHindi] = useState(false);

  useEffect(() => {
    const unsubscribe = stationAnnouncementSystem.subscribe((anno) => {
      setAnnouncement(anno);
    });
    return unsubscribe;
  }, []);

  // Alternate announcement language between Hindi and English every 4 seconds
  useEffect(() => {
    if (!announcement) return;
    const timer = setInterval(() => {
      setIsLanguageHindi((prev) => !prev);
    }, 4000);
    return () => clearInterval(timer);
  }, [announcement]);

  if (!isVisible) return null;

  const floorCards = [
    {
      level: 4,
      title: 'Level 4',
      sub: 'Helipad & Solar',
      elevation: '14.50m',
      icon: (
        <svg className="w-6 h-6 text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 3v3m0 12v3m9-9h-3M6 12H3m15.364 6.364l-2.121-2.121M8.757 8.757L6.636 6.636m12.728 0l-2.121 2.121M8.757 15.243l-2.121 2.121M12 8a4 4 0 100 8 4 4 0 000-8z" />
        </svg>
      ),
      bgGradient: 'from-violet-950/70 to-slate-900/80',
    },
    {
      level: 3,
      title: 'Level 3',
      sub: 'Skywalks & Bridge',
      elevation: '9.80m',
      icon: (
        <svg className="w-6 h-6 text-sky-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 10h18M3 14h18m-9-4v8m-6-4h12" />
        </svg>
      ),
      bgGradient: 'from-sky-950/70 to-slate-900/80',
    },
    {
      level: 2,
      title: 'Level 2',
      sub: 'Lounge Area',
      elevation: '4.70m',
      icon: (
        <svg className="w-6 h-6 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" />
        </svg>
      ),
      bgGradient: 'from-amber-950/70 to-slate-900/80',
    },
    {
      level: 1,
      title: 'Level 1',
      sub: 'Waiting Hall',
      elevation: '4.70m',
      icon: (
        <svg className="w-6 h-6 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
        </svg>
      ),
      bgGradient: 'from-emerald-950/70 to-slate-900/80',
    },
    {
      level: 0,
      title: 'Level 0',
      sub: 'Main Entrance',
      elevation: '0.27m',
      icon: (
        <svg className="w-6 h-6 text-rose-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M8 14v3m4-3v3m4-3v3M3 21h18M3 10h18M3 7l9-4 9 4M4 10h16v11H4V10z" />
        </svg>
      ),
      bgGradient: 'from-rose-950/70 to-slate-900/80',
    },
  ] as const;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2 sm:p-3 select-none overflow-hidden">
      {/* 1. TOP HEADER: Safe Center Band Clear of HUD Top-Left Vitals & Top-Right Clock */}
      <div className="flex flex-col items-center gap-1.5 pt-[calc(max(0.5rem,var(--sat))+7.8rem)] [@media(orientation:landscape)]:pt-[max(0.25rem,var(--sat))] [@media(orientation:landscape)]:px-36 md:pt-2 md:px-60">
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 sm:gap-3 lsr-hud-surface-gold lsr-corner-accent rounded-xl px-3 py-1.5 sm:px-4 sm:py-2 shadow-2xl max-w-full">
          <div className="flex items-center gap-2">
            <h1 className="text-[#f5f3ef] text-[11px] sm:text-xs font-display font-bold tracking-[0.14em] uppercase">
              Mega Railway Station
            </h1>
          </div>
          <span className="hidden md:inline text-[10px] text-[#949ba8] font-mono">
            4 Levels · 8 Platforms
          </span>
          <div className="flex items-center gap-2.5 text-[10px] sm:text-xs font-mono font-bold tabular-nums">
            <span className="text-[#e6be70]">
              🪙 12,580
            </span>
            <span className="text-sky-300">
              💎 250
            </span>
            <span className="text-[#949ba8]">
              Lv.42
            </span>
            {onOpenPause && (
              <button
                onClick={() => {
                  soundEngine.playUIClick();
                  onOpenPause();
                }}
                className="h-6 w-6 sm:h-7 sm:w-7 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[#f5f3ef] flex items-center justify-center border border-white/15 hover:border-[#d4a353]/50 transition-all active:scale-95 cursor-pointer"
                title="Pause"
              >
                ⏸
              </button>
            )}
          </div>
        </div>

        {/* Multilingual Station Announcement Ticker */}
        {announcement && (
          <div className="pointer-events-auto max-w-[92vw] [@media(orientation:landscape)]:max-w-md md:max-w-xl lsr-hud-surface-gold rounded-xl px-3 py-1.5 sm:px-3.5 sm:py-2 shadow-2xl flex items-center gap-2.5 sm:gap-3 animate-fade-in">
            <div className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg bg-[#d4a353]/15 border border-[#d4a353]/40 text-[#e6be70]">
              <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
              </svg>
            </div>
            <div className="flex-1 min-w-0 overflow-hidden">
              <div className="flex items-center gap-2 text-[9px] sm:text-[10px] font-mono uppercase tracking-wider">
                <span className="text-[#e6be70] font-bold">
                  {isLanguageHindi ? 'सार्वजनिक घोषणा' : 'Station Announcement'}
                </span>
                {announcement.platformNumber && (
                  <span className="text-sky-300 tabular-nums">
                    · Platform {announcement.platformNumber}
                  </span>
                )}
              </div>
              <p className="text-[11px] sm:text-xs font-medium text-[#f5f3ef] tracking-wide mt-0.5 truncate">
                {isLanguageHindi ? announcement.hindiText : announcement.englishText}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* 2. MIDDLE ROW: Left Stacked Level Cards & Right Action Bar */}
      <div className="flex items-center justify-between flex-1 my-auto pointer-events-none gap-2 min-h-0">
        {/* Left Side: Floating Level Selector Stack */}
        <div className="pointer-events-auto flex flex-col gap-1 sm:gap-1.5 max-h-[38dvh] [@media(orientation:landscape)]:max-h-[48dvh] md:max-h-none overflow-y-auto pr-1">
          {floorCards.map((fl) => {
            const isActive = currentFloor === fl.level;
            return (
              <button
                key={fl.level}
                onClick={() => {
                  soundEngine.playUIClick();
                  onSelectFloor(fl.level as 0 | 1 | 2 | 3 | 4);
                }}
                className={`relative flex items-center gap-2 sm:gap-3 w-32 sm:w-44 md:w-48 p-1.5 sm:p-2 rounded-xl transition-all active:scale-95 text-left border shrink-0 cursor-pointer ${
                  isActive
                    ? 'lsr-hud-surface-gold border-[#e6be70]/75 text-[#f5f3ef] shadow-[0_0_20px_rgba(212,163,83,0.28)]'
                    : 'lsr-hud-surface text-[#949ba8] hover:text-[#f5f3ef] hover:border-[#d4a353]/40'
                }`}
              >
                {/* Thumbnail Icon Preview */}
                <div
                  className={`h-8 w-8 sm:h-10 sm:w-10 md:h-11 md:w-11 rounded-lg flex items-center justify-center border shrink-0 bg-gradient-to-br ${fl.bgGradient} ${
                    isActive ? 'border-[#e6be70] shadow-md' : 'border-white/10'
                  }`}
                >
                  {fl.icon}
                </div>

                {/* Card Text */}
                <div className="flex-1 overflow-hidden">
                  <div className="flex items-center justify-between">
                    <span className={`text-[10px] sm:text-xs font-display font-bold tracking-wider ${isActive ? 'text-[#e6be70]' : 'text-[#f5f3ef]'}`}>
                      {fl.title}
                    </span>
                    <span className="text-[9px] font-mono tabular-nums text-[#949ba8]">{fl.elevation}</span>
                  </div>
                  <div className="text-[9px] sm:text-[11px] text-[#949ba8] font-medium truncate">
                    {fl.sub}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Right Side: Station Action Rail */}
        <div className="pointer-events-auto flex flex-col max-h-[42dvh] [@media(orientation:landscape)]:max-h-[48dvh] md:max-h-none overflow-y-auto">
          <div className="lsr-hud-surface rounded-2xl p-1.5 sm:p-2 flex flex-col gap-1.5 sm:gap-2 shadow-2xl">
            <button
              onClick={() => { soundEngine.playUIClick(); onOpenJourney(); }}
              className="flex flex-col items-center justify-center w-11 h-11 sm:w-13 sm:h-13 md:w-14 md:h-14 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] text-[#f5f3ef] border border-white/10 hover:border-[#d4a353]/60 transition-all active:scale-95 shrink-0 cursor-pointer"
            >
              <span className="text-sm sm:text-lg">🏭</span>
              <span className="text-[8px] sm:text-[10px] font-mono font-bold tracking-wide">Journey</span>
            </button>

            <button
              onClick={() => { soundEngine.playUIClick(); onOpenMap(); }}
              className="flex flex-col items-center justify-center w-11 h-11 sm:w-13 sm:h-13 md:w-14 md:h-14 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] text-[#f5f3ef] border border-white/10 hover:border-sky-400/60 transition-all active:scale-95 shrink-0 cursor-pointer"
            >
              <span className="text-sm sm:text-lg">🗺️</span>
              <span className="text-[8px] sm:text-[10px] font-mono font-bold tracking-wide">Map</span>
            </button>

            <button
              onClick={() => { soundEngine.playUIClick(); onOpenTickets(); }}
              className="flex flex-col items-center justify-center w-11 h-11 sm:w-13 sm:h-13 md:w-14 md:h-14 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] text-[#f5f3ef] border border-white/10 hover:border-[#d4a353]/60 transition-all active:scale-95 shrink-0 cursor-pointer"
            >
              <span className="text-sm sm:text-lg">🎫</span>
              <span className="text-[8px] sm:text-[10px] font-mono font-bold tracking-wide">Tickets</span>
            </button>

            <button
              onClick={() => { soundEngine.playUIClick(); onOpenOperations(); }}
              className="flex flex-col items-center justify-center w-11 h-11 sm:w-13 sm:h-13 md:w-14 md:h-14 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] text-[#f5f3ef] border border-white/10 hover:border-emerald-400/60 transition-all active:scale-95 shrink-0 cursor-pointer"
            >
              <span className="text-sm sm:text-lg">🛡️</span>
              <span className="text-[8px] sm:text-[10px] font-mono font-bold tracking-wide">Security</span>
            </button>

            <button
              onClick={() => { soundEngine.playUIClick(); onOpenOperations(); }}
              className="flex flex-col items-center justify-center w-11 h-11 sm:w-13 sm:h-13 md:w-14 md:h-14 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] text-[#f5f3ef] border border-white/10 hover:border-violet-400/60 transition-all active:scale-95 shrink-0 cursor-pointer"
            >
              <span className="text-sm sm:text-lg">⚙️</span>
              <span className="text-[8px] sm:text-[10px] font-mono font-bold tracking-wide">Facilities</span>
            </button>

            {onOpenDispatch && (
              <button
                onClick={() => { soundEngine.playUIClick(); onOpenDispatch(); }}
                className="flex flex-col items-center justify-center w-11 h-11 sm:w-13 sm:h-13 md:w-14 md:h-14 rounded-xl bg-[#d4a353]/15 hover:bg-[#d4a353]/25 text-[#e6be70] border border-[#d4a353]/50 hover:border-[#f5d896] transition-all active:scale-95 shrink-0 cursor-pointer"
                title="Central Train Control Dispatch [T]"
              >
                <span className="text-sm sm:text-lg">🚆</span>
                <span className="text-[8px] sm:text-[10px] font-mono font-bold tracking-wide">Dispatch</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 3. WAYPOINT BEACON INDICATOR (if active) */}
      {activeFacilityWaypoint && (
        <div className="self-center pointer-events-auto lsr-hud-surface-gold rounded-xl px-3.5 sm:px-4 py-1.5 shadow-2xl flex items-center gap-2 text-[11px] sm:text-xs font-semibold text-[#e6be70] mb-1.5">
          <span>📍</span>
          <span className="truncate max-w-[180px] sm:max-w-xs font-display tracking-wide">Target: {activeFacilityWaypoint.label}</span>
          <span className="text-[#f5f3ef] font-mono tabular-nums">({Math.round(activeFacilityWaypoint.distanceMeters)}m)</span>
        </div>
      )}

      {/* 4. BOTTOM BAR: Clears HUD Hotbar & Mobile Controls across orientations */}
      <div className="flex flex-col lg:flex-row items-center justify-between gap-2 pointer-events-auto mb-36 [@media(orientation:landscape)]:mb-14 lg:mb-0 [@media(max-height:460px)]:hidden">
        {/* Bottom Left: Live Train Status Bar */}
        <div className="lsr-hud-surface-gold rounded-xl px-3 sm:px-4 py-1.5 sm:py-2 flex items-center gap-2 sm:gap-3 shadow-2xl max-w-[92vw]">
          <div className="flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-lg bg-[#d4a353]/15 border border-[#d4a353]/35 text-[#e6be70] text-sm sm:text-base shrink-0">
            🚆
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-xs truncate">
            <span className="font-display font-bold text-[#f5f3ef] tracking-wide truncate">
              {activeTrainInfo?.trainName || 'Vande Bharat Express'}
            </span>
            <span className="text-[#949ba8] hidden sm:inline">·</span>
            <span className="text-[#949ba8] font-sans hidden sm:inline truncate">
              {activeTrainInfo?.route || 'Delhi ➔ Mumbai'}
            </span>
            <span className="text-[#949ba8]">·</span>
            <span className="text-emerald-300 text-[9px] sm:text-[10px] font-mono font-bold uppercase tracking-wider shrink-0">
              {activeTrainInfo?.status ? (activeTrainInfo.status.includes('Doors Open') ? 'Doors Open' : 'On Time') : 'On Time'}
            </span>
          </div>
        </div>

        {/* Bottom Right: Quick Facility Navigation Bar */}
        <div className="lsr-hud-surface rounded-xl px-2 py-1 sm:px-2.5 sm:py-1.5 flex items-center gap-1 sm:gap-1.5 shadow-2xl overflow-x-auto max-w-[92vw] [@media(orientation:landscape)]:max-w-[calc(100vw-20rem)] lg:max-w-full">
          {[
            { id: 'restaurant', label: 'Restaurant', icon: '🍽️' },
            { id: 'shops', label: 'Shops', icon: '🛍️' },
            { id: 'medical', label: 'Medical', icon: '➕' },
            { id: 'police', label: 'Police', icon: '👮' },
            { id: 'toilets', label: 'Toilets', icon: '🚻' },
            { id: 'lifts', label: 'Lifts', icon: '🛗' },
            { id: 'escalators', label: 'Escalators', icon: '🪜' },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => {
                soundEngine.playUIClick();
                onNavigateToFacility(item.id as any);
              }}
              className="flex items-center gap-1 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-[#f5f3ef] text-xs border border-white/10 hover:border-[#d4a353]/45 transition-all active:scale-95 whitespace-nowrap cursor-pointer"
            >
              <span>{item.icon}</span>
              <span className="font-semibold text-[10px] sm:text-[11px]">{item.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
