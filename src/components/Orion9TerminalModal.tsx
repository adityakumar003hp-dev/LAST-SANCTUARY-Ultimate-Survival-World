import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Building2,
  ShieldCheck,
  Radio,
  Truck,
  FileText,
  Lock,
  Unlock,
  CheckCircle2,
  Circle,
  Compass,
  Activity,
  BatteryCharging,
  KeyRound,
} from 'lucide-react';
import { ORION9_BUILDINGS } from '../engine/world/Orion9Data';
import type {
  Orion9BuildingId,
  Orion9FloorId,
  Orion9TerminalSnapshot,
  Orion9TerminalTab,
} from '../engine/world/Orion9Types';

interface Orion9TerminalModalProps {
  snapshot: Orion9TerminalSnapshot | null;
  onExecuteAction: (actionId: string, payload?: string) => void;
  onClose: () => void;
}

const CRYSTAL_LABELS = [
  { key: 'c1' as const, label: 'Crystal 01', sector: 'Sector 4 Crater', freq: '418.4 MHz', truck: 'Recovery Truck 01 (Alpha)' },
  { key: 'c2' as const, label: 'Crystal 02', sector: 'Highway Trench', freq: '426.1 MHz', truck: 'Containment Truck 02 (Beta)' },
  { key: 'c3' as const, label: 'Crystal 03', sector: 'Submerged Quarry', freq: '433.8 MHz', truck: 'Containment Truck 02 (Beta)' },
  { key: 'c4' as const, label: 'Crystal 04', sector: 'Pine Watchtower', freq: '441.2 MHz', truck: 'Containment Truck 02 (Beta)' },
  { key: 'c5' as const, label: 'Crystal 05', sector: 'Toxic Swamp', freq: '449.7 MHz', truck: 'Containment Truck 02 (Beta)' },
];

export const Orion9TerminalModal: React.FC<Orion9TerminalModalProps> = ({
  snapshot,
  onExecuteAction,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<Orion9TerminalTab>('map');
  const [selectedBuildingId, setSelectedBuildingId] = useState<Orion9BuildingId>('orion9_briefing');
  const [selectedFloor, setSelectedFloor] = useState<Orion9FloorId>('F1');
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);

  useEffect(() => {
    if (snapshot) {
      setActiveTab(snapshot.activeTab);
      setSelectedBuildingId(snapshot.activeBuildingId);
      setSelectedFloor(snapshot.playerFloor);
    }
  }, [snapshot?.activeBuildingId, snapshot?.activeStationId, snapshot?.activeTab]);

  const currentBuilding = useMemo(
    () => ORION9_BUILDINGS.find((b) => b.id === selectedBuildingId) ?? ORION9_BUILDINGS[0],
    [selectedBuildingId]
  );

  const visibleRooms = useMemo(() => {
    if (!snapshot) return [];
    return snapshot.rooms.filter(
      (r) => r.buildingId === selectedBuildingId && r.floor === selectedFloor
    );
  }, [snapshot, selectedBuildingId, selectedFloor]);

  const buildingDoors = useMemo(() => {
    if (!snapshot) return [];
    return snapshot.doors.filter((d) => d.buildingId === selectedBuildingId);
  }, [snapshot, selectedBuildingId]);

  if (!snapshot) return null;

  const discoveredCount = snapshot.rooms.filter((r) => r.discovered).length;
  const completedObjCount = snapshot.objectives.filter((o) => o.completed).length;
  const securedCrystalsCount = [
    snapshot.crystalFlags.c1,
    snapshot.crystalFlags.c2,
    snapshot.crystalFlags.c3,
    snapshot.crystalFlags.c4,
    snapshot.crystalFlags.c5,
  ].filter(Boolean).length;

  const activeDoc =
    snapshot.documents.find((d) => d.id === selectedDocId) ??
    snapshot.documents.find((d) => d.discovered) ??
    snapshot.documents[0];

  const tabs: Array<{ id: Orion9TerminalTab; label: string; icon: React.ReactNode }> = [
    { id: 'map', label: 'Floor Plan & Doors', icon: <Building2 className="h-3.5 w-3.5" /> },
    { id: 'briefing', label: 'Briefing & Objectives', icon: <Compass className="h-3.5 w-3.5" /> },
    { id: 'decon', label: 'Decon & Medical', icon: <ShieldCheck className="h-3.5 w-3.5" /> },
    { id: 'telemetry', label: 'Crystal Telemetry', icon: <Radio className="h-3.5 w-3.5" /> },
    { id: 'vehicles', label: 'Vehicle Service', icon: <Truck className="h-3.5 w-3.5" /> },
    { id: 'archive', label: 'Archive & Records', icon: <FileText className="h-3.5 w-3.5" /> },
  ];

  const hw = currentBuilding.width * 0.5;
  const hd = currentBuilding.depth * 0.5;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5 select-none">
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#07090E] text-slate-100 shadow-2xl">
        {/* Top Precision Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 bg-[#0B0E17] px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold tracking-tight text-slate-100 truncate">
              ORION-9 Expedition Complex
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span>World (220, -90)</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Day {snapshot.currentCampaignDay} · Mission {snapshot.currentMissionNumber}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {discoveredCount}/{snapshot.rooms.length} rooms discovered
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {completedObjCount}/{snapshot.objectives.length} objectives
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-cyan-400">
                Expedition: {snapshot.expeditionState}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close ORION-9 Terminal"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-800 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-800 bg-[#0B0E17] px-5 py-2.5">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${
                  isActive
                    ? 'bg-cyan-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Workspace Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {activeTab === 'map' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Left 7 Cols: Architectural Building Blueprint */}
              <div className="lg:col-span-7 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {ORION9_BUILDINGS.map((b, idx) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setSelectedBuildingId(b.id)}
                        className={`min-h-[36px] whitespace-nowrap rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          selectedBuildingId === b.id
                            ? 'border-cyan-500 bg-cyan-500/15 text-cyan-300'
                            : 'border-slate-800 bg-[#111827] text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        0{idx + 1}. {b.name}
                      </button>
                    ))}
                  </div>

                  <div className="flex gap-1 rounded-md border border-slate-800 bg-[#111827] p-1">
                    {(['F1', 'F2'] as const).map((fl) => (
                      <button
                        key={fl}
                        type="button"
                        onClick={() => setSelectedFloor(fl)}
                        className={`min-h-[32px] whitespace-nowrap rounded px-3 py-1 text-xs font-mono font-semibold transition-colors cursor-pointer ${
                          selectedFloor === fl
                            ? 'bg-cyan-500 text-slate-950'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {fl}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800 bg-[#0B0E17] p-4">
                  <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
                    <span className="font-medium text-slate-200">{currentBuilding.name} · {selectedFloor} Floor Layout</span>
                    <span className="font-mono tabular-nums">{currentBuilding.width.toFixed(1)}m × {currentBuilding.depth.toFixed(1)}m</span>
                  </div>

                  <svg
                    viewBox={`${-hw - 1.2} ${-hd - 1.2} ${currentBuilding.width + 2.4} ${currentBuilding.depth + 2.4}`}
                    className="h-[320px] w-full rounded border border-slate-800/80 bg-[#06090f]"
                  >
                    <rect
                      x={-hw}
                      y={-hd}
                      width={currentBuilding.width}
                      height={currentBuilding.depth}
                      fill="#0f172a"
                      stroke="#334155"
                      strokeWidth="0.12"
                    />
                    {visibleRooms.map((rm) => {
                      const isHere = snapshot.playerRoomId === rm.id;
                      return (
                        <g key={rm.id}>
                          <rect
                            x={rm.xMin}
                            y={rm.zMin}
                            width={rm.xMax - rm.xMin}
                            height={rm.zMax - rm.zMin}
                            fill={isHere ? '#0891b233' : rm.discovered ? '#1e293b' : '#0f172a'}
                            stroke={isHere ? '#22d3ee' : rm.discovered ? '#475569' : '#1e293b'}
                            strokeWidth={isHere ? '0.1' : '0.06'}
                          />
                          <text
                            x={(rm.xMin + rm.xMax) * 0.5}
                            y={(rm.zMin + rm.zMax) * 0.5}
                            textAnchor="middle"
                            dominantBaseline="middle"
                            fill={rm.discovered ? '#e2e8f0' : '#64748b'}
                            fontSize="0.34"
                            fontFamily="sans-serif"
                          >
                            {rm.name}
                          </text>
                        </g>
                      );
                    })}
                    {/* Stairwell Zone Marker */}
                    <rect
                      x={currentBuilding.stairwell.xMin}
                      y={currentBuilding.stairwell.zEnd}
                      width={currentBuilding.stairwell.xMax - currentBuilding.stairwell.xMin}
                      height={currentBuilding.stairwell.zStart - currentBuilding.stairwell.zEnd}
                      fill="#f59e0b18"
                      stroke="#f59e0b"
                      strokeDasharray="0.18 0.14"
                      strokeWidth="0.06"
                    />
                    <text
                      x={(currentBuilding.stairwell.xMin + currentBuilding.stairwell.xMax) * 0.5}
                      y={(currentBuilding.stairwell.zStart + currentBuilding.stairwell.zEnd) * 0.5}
                      textAnchor="middle"
                      fill="#fbbf24"
                      fontSize="0.28"
                    >
                      Stairs
                    </text>
                  </svg>

                  {/* Discovered Rooms List on Selected Floor */}
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {visibleRooms.map((rm) => (
                      <div key={rm.id} className="rounded-md border border-slate-800 bg-[#111827] px-3 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-slate-100 truncate">{rm.name}</span>
                          <span className={`text-[11px] font-mono ${rm.discovered ? 'text-emerald-400' : 'text-slate-500'}`}>
                            {rm.discovered ? 'Explored' : 'Unvisited'}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-400 line-clamp-2">{rm.description}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right 5 Cols: Doors, Security Locks & Crew Directory */}
              <div className="lg:col-span-5 flex flex-col gap-4">
                <div className="rounded-lg border border-slate-800 bg-[#0B0E17] p-4">
                  <h3 className="text-sm font-semibold text-slate-100">Access Doors & Shutters</h3>
                  <p className="mt-0.5 text-xs text-slate-400">Real physical colliders toggle immediately upon action.</p>
                  <div className="mt-3 space-y-2">
                    {buildingDoors.map((d) => {
                      const hasCard = !d.requiredKeycard || snapshot.keycards.includes(d.requiredKeycard);
                      return (
                        <div key={d.id} className="flex items-center justify-between gap-2 rounded-md border border-slate-800 bg-[#111827] px-3 py-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-100 truncate">
                              {d.isLocked ? <Lock className="h-3.5 w-3.5 text-rose-400 shrink-0" /> : <Unlock className="h-3.5 w-3.5 text-emerald-400 shrink-0" />}
                              <span className="truncate">{d.label}</span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-400 font-mono">
                              {d.floor} · {d.isLocked ? 'Locked' : d.isOpen ? 'Open' : 'Closed'}
                            </div>
                          </div>
                          {d.isLocked ? (
                            <button
                              type="button"
                              onClick={() => onExecuteAction(hasCard ? 'toggle_door' : 'unlock_door_bypass', d.id)}
                              className="min-h-[34px] whitespace-nowrap rounded bg-amber-500 px-3 py-1 text-xs font-semibold text-slate-950 hover:bg-amber-400 cursor-pointer"
                            >
                              {hasCard ? 'Unlock' : 'Override'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onExecuteAction('toggle_door', d.id)}
                              className="min-h-[34px] whitespace-nowrap rounded border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-medium text-slate-100 hover:bg-slate-700 cursor-pointer"
                            >
                              {d.isOpen ? 'Close' : 'Open'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800 bg-[#0B0E17] p-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-100">ORION-9 Personnel Roster</h3>
                    <span className="text-xs font-mono text-slate-400 tabular-nums">{snapshot.personnel.length} active</span>
                  </div>
                  <div className="mt-3 max-h-[240px] space-y-1.5 overflow-y-auto pr-1">
                    {snapshot.personnel.map((p) => (
                      <div key={p.id} className="flex items-center justify-between gap-2 rounded border border-slate-800/80 bg-[#111827] px-2.5 py-1.5 text-xs">
                        <div className="min-w-0">
                          <div className={`font-medium truncate ${p.isBoss ? 'text-amber-300' : 'text-slate-100'}`}>
                            {p.name}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {p.team} · {p.role}
                          </div>
                        </div>
                        <span className="shrink-0 text-[11px] text-cyan-300 truncate max-w-[140px]">
                          {p.roomName}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'briefing' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="lg:col-span-6 space-y-4">
                <div className="rounded-lg border border-slate-800 bg-[#0B0E17] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-slate-100">Campaign & Expedition Directives</h3>
                    <button
                      type="button"
                      onClick={() => onExecuteAction('review_briefing')}
                      className="min-h-[34px] whitespace-nowrap rounded bg-cyan-500 px-3 py-1 text-xs font-semibold text-slate-950 hover:bg-cyan-400 cursor-pointer"
                    >
                      Acknowledge Brief
                    </button>
                  </div>
                  <div className="mt-2 text-xs text-cyan-300 font-mono">
                    Active Campaign Objective: Day {snapshot.currentCampaignDay} · M{snapshot.currentMissionNumber} — {snapshot.currentMissionTitle}
                  </div>
                  <div className="mt-3 space-y-3 text-xs leading-relaxed text-slate-300">
                    <p>
                      <strong className="text-slate-100">Meteorite & Five Fragments:</strong> Following the bolide airburst over Oakridge Valley, five unstable meteorite crystal shards embedded at Crater, Highway Trench, Submerged Quarry, Pine Watchtower, and Toxic Swamp. Teams Alpha, Beta, and Gamma operate from ORION-9 with Trucks 01–03 to recover C1–C5 and transport them into Outpost 7 Crystal Research Facility Chambers 1–5.
                    </p>
                    <p>
                      <strong className="text-slate-100">Aurelion Crystal 6 Protection Rule:</strong> Commander Kaelen Vance’s standing order forbids extracting Crystal 6 from Aurelion. Crystal 6 acts as the living harmonic stabilizer anchored at Aurelion; only remote resonance frequency telemetry from Building 3 links Aurelion to Outpost 7.
                    </p>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800 bg-[#0B0E17] p-4">
                  <h4 className="text-sm font-semibold text-slate-100">Facility Clearance Keycards</h4>
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {[
                      { id: 'orion9_security', label: 'Security Badge', loc: 'Bldg 1 F1 Reception' },
                      { id: 'orion9_command', label: 'Command Keycard', loc: "Bldg 1 F2 Vance's Office" },
                      { id: 'orion9_server', label: 'Server Vault Key', loc: 'Bldg 3 F1 Emergency' },
                    ].map((k) => {
                      const held = snapshot.keycards.includes(k.id);
                      return (
                        <div key={k.id} className="rounded border border-slate-800 bg-[#111827] p-2.5 text-xs">
                          <div className="flex items-center gap-1.5 font-medium text-slate-100">
                            <KeyRound className={`h-3.5 w-3.5 ${held ? 'text-emerald-400' : 'text-slate-500'}`} />
                            <span>{k.label}</span>
                          </div>
                          <div className={`mt-1 text-[11px] font-mono ${held ? 'text-emerald-400' : 'text-slate-400'}`}>
                            {held ? 'Acquired' : k.loc}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6 rounded-lg border border-slate-800 bg-[#0B0E17] p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-slate-100">ORION-9 Exploration Objectives</h3>
                  <span className="text-xs font-mono tabular-nums text-cyan-400">
                    {completedObjCount} / {snapshot.objectives.length} complete
                  </span>
                </div>
                <div className="mt-3 space-y-2.5">
                  {snapshot.objectives.map((obj) => (
                    <div key={obj.id} className="rounded-md border border-slate-800 bg-[#111827] p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2">
                          {obj.completed ? (
                            <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-400 shrink-0" />
                          ) : (
                            <Circle className="mt-0.5 h-4 w-4 text-slate-500 shrink-0" />
                          )}
                          <div>
                            <div className="text-xs font-semibold text-slate-100">{obj.title}</div>
                            <div className="mt-0.5 text-[11px] text-slate-400">{obj.description}</div>
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-xs tabular-nums text-amber-400">
                          +{obj.rewardXp} XP
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'decon' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="lg:col-span-5 rounded-lg border border-slate-800 bg-[#0B0E17] p-4 space-y-4">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-cyan-400" />
                  <h3 className="text-base font-semibold text-slate-100">Live Suit & Bio-Telemetry</h3>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded border border-slate-800 bg-[#111827] p-3">
                    <div className="text-[11px] text-slate-400">Vital Health</div>
                    <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-slate-100">
                      {snapshot.playerStatsSummary.health}
                      <span className="ml-1 text-xs text-slate-400">/ {snapshot.playerStatsSummary.maxHealth}</span>
                    </div>
                  </div>
                  <div className="rounded border border-slate-800 bg-[#111827] p-3">
                    <div className="text-[11px] text-slate-400">Oxygen Supply</div>
                    <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-cyan-300">
                      {snapshot.playerStatsSummary.oxygen}%
                    </div>
                  </div>
                  <div className="rounded border border-slate-800 bg-[#111827] p-3">
                    <div className="text-[11px] text-slate-400">Radiation Exposure</div>
                    <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-amber-300">
                      {snapshot.playerStatsSummary.radiation}%
                    </div>
                  </div>
                  <div className="rounded border border-slate-800 bg-[#111827] p-3">
                    <div className="text-[11px] text-slate-400">Pathogen Infection</div>
                    <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-rose-300">
                      {snapshot.playerStatsSummary.infection}%
                    </div>
                  </div>
                </div>
                <div className="rounded border border-slate-800 bg-[#111827] p-3 text-xs text-slate-300">
                  <span className="text-slate-400">Scanner Readout: </span>
                  {snapshot.lastScanStatus}
                </div>
              </div>

              <div className="lg:col-span-7 rounded-lg border border-slate-800 bg-[#0B0E17] p-4 space-y-3">
                <h3 className="text-base font-semibold text-slate-100">Building 2 Containment & Medical Actions</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {[
                    { id: 'cycle_airlock', title: 'Cycle Positive-Pressure Airlock', desc: 'Energizes UV/Mist Arch and opens outer & inner airlock seals (-35% Radiation).' },
                    { id: 'run_decon_shower', title: 'Activate Decontamination Showers', desc: 'Purges radiation to 0%, reduces infection by 35%, and heals +25 HP.' },
                    { id: 'run_bio_scan', title: 'Run Bio-Contamination Scan', desc: 'Updates Building 2 diagnostic pathogen and spore contamination logs.' },
                    { id: 'calibrate_respirator', title: 'Calibrate Respirator Filters', desc: 'Restores HEPA-carbon filter integrity (+40 Oxygen, -15% Infection).' },
                    { id: 'refill_oxygen', title: 'Refill Oxygen Pack Manifold', desc: 'Pressurizes O2 reserve to 100% and restores +40 Stamina.' },
                    { id: 'medical_stabilize', title: 'Administer Medical Bay Stabilization', desc: 'Applies antiviral treatment (+35 HP, -25% Infection).' },
                  ].map((act) => {
                    const done =
                      (act.id === 'cycle_airlock' && snapshot.activatedSystems.includes('decon_airlock_cycled')) ||
                      (act.id === 'run_decon_shower' && snapshot.activatedSystems.includes('decon_showers_used')) ||
                      (act.id === 'run_bio_scan' && snapshot.activatedSystems.includes('bio_scan_completed')) ||
                      (act.id === 'calibrate_respirator' && snapshot.activatedSystems.includes('respirator_calibrated')) ||
                      (act.id === 'refill_oxygen' && snapshot.activatedSystems.includes('oxygen_refilled')) ||
                      (act.id === 'medical_stabilize' && snapshot.activatedSystems.includes('medical_stabilized'));
                    return (
                      <div key={act.id} className="flex flex-col justify-between rounded-md border border-slate-800 bg-[#111827] p-3">
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-100">{act.title}</span>
                            {done && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />}
                          </div>
                          <p className="mt-1 text-[11px] text-slate-400">{act.desc}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onExecuteAction(act.id)}
                          className="mt-3 min-h-[36px] w-full rounded bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 cursor-pointer"
                        >
                          Run Procedure
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'telemetry' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#0B0E17] p-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-100">
                    Building 3 Crystal Monitoring Stations ({securedCrystalsCount}/5 Outer Shards)
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Synced with the 5 exterior field telemetry pillars, Outpost 7 Chambers 1–5, and rooftop radar mast.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onExecuteAction('toggle_radar_overclock')}
                    className={`min-h-[38px] whitespace-nowrap rounded-md px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                      snapshot.radarOverclocked
                        ? 'bg-amber-500 text-slate-950'
                        : 'border border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700'
                    }`}
                  >
                    {snapshot.radarOverclocked ? 'Radar Overclock: On' : 'Enable Radar Overclock'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onExecuteAction('sync_crystal_telemetry')}
                    className="min-h-[38px] whitespace-nowrap rounded-md bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 cursor-pointer"
                  >
                    Sync Telemetry Array
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {CRYSTAL_LABELS.map((c) => {
                  const recovered = snapshot.crystalFlags[c.key];
                  return (
                    <div key={c.key} className="rounded-lg border border-slate-800 bg-[#111827] p-4">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-slate-100">{c.label}</span>
                        <span className={`text-xs font-mono ${recovered ? 'text-emerald-400' : 'text-amber-400'}`}>
                          {recovered ? '● Secured at Outpost 7' : '▲ Field Unsecured'}
                        </span>
                      </div>
                      <div className="mt-2 space-y-1 text-xs text-slate-400 font-mono tabular-nums">
                        <div>Origin: {c.sector}</div>
                        <div>Harmonic: {c.freq}</div>
                        <div>Assigned: {c.truck}</div>
                      </div>
                    </div>
                  );
                })}

                {/* Protected Crystal 6 Aurelion Card */}
                <div className="rounded-lg border border-cyan-500/40 bg-[#0f172a] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-cyan-300">Crystal 06 (Protected Anchor)</span>
                    <span className="text-xs font-mono text-emerald-400">
                      ● Anchored inside Aurelion
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-300 leading-relaxed">
                    Resonance Bridge Status: {snapshot.crystalFlags.c6_frequency_locked ? 'Frequency Locked to Outpost 7' : snapshot.crystalFlags.c6_analyzed ? 'Analyzed & Stabilizing' : 'Active Sanctuary Anchor'}. Never extract from Aurelion.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'vehicles' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#0B0E17] p-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-100">ORION-9 Fleet & Building 4 Service Bays</h3>
                  <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
                    <BatteryCharging className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Headlamp Battery: {snapshot.playerStatsSummary.flashlight}%</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onExecuteAction('toggle_bay_shutters_all')}
                    className="min-h-[38px] whitespace-nowrap rounded-md border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-100 hover:bg-slate-700 cursor-pointer"
                  >
                    Cycle All Bay Shutters
                  </button>
                  <button
                    type="button"
                    onClick={() => onExecuteAction('inspect_all_vehicles')}
                    className="min-h-[38px] whitespace-nowrap rounded-md border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-100 hover:bg-slate-700 cursor-pointer"
                  >
                    Run Full Inspection
                  </button>
                  <button
                    type="button"
                    onClick={() => onExecuteAction('seal_all_containment')}
                    className="min-h-[38px] whitespace-nowrap rounded-md border border-cyan-600/60 bg-cyan-500/15 px-3 py-2 text-xs font-medium text-cyan-300 hover:bg-cyan-500/25 cursor-pointer"
                  >
                    Certify Containment Seals
                  </button>
                  <button
                    type="button"
                    onClick={() => onExecuteAction('recharge_fuel_battery')}
                    className="min-h-[38px] whitespace-nowrap rounded-md bg-cyan-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 cursor-pointer"
                  >
                    Recharge All Batteries
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {snapshot.vehicles.map((v) => (
                  <div key={v.id} className="rounded-lg border border-slate-800 bg-[#111827] p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-slate-100">{v.label}</div>
                        <div className="mt-0.5 text-xs text-slate-400">
                          {v.bayId} · {v.assignedCrystal}
                        </div>
                      </div>
                      <span className="font-mono text-sm font-semibold tabular-nums text-cyan-300">
                        {v.batteryPct}%
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-mono">
                      <span className={v.inspected ? 'text-emerald-400' : 'text-slate-400'}>
                        {v.inspected ? '● Inspected' : '○ Uninspected'}
                      </span>
                      <span className={v.repaired ? 'text-emerald-400' : 'text-amber-400'}>
                        {v.repaired ? '● Repaired' : '▲ Needs Service'}
                      </span>
                      <span className={v.containmentSealed ? 'text-emerald-400' : 'text-amber-400'}>
                        {v.containmentSealed ? '● Canister Sealed' : '▲ Seal Unverified'}
                      </span>
                    </div>

                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        onClick={() => onExecuteAction('service_vehicle', v.id)}
                        className="min-h-[36px] flex-1 rounded bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 cursor-pointer"
                      >
                        Service & Certify Unit
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'archive' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="lg:col-span-5 space-y-2">
                <h3 className="text-sm font-semibold text-slate-100">ORION-9 Documents & Classified Logs</h3>
                {snapshot.documents.map((doc) => {
                  const selected = activeDoc?.id === doc.id;
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => setSelectedDocId(doc.id)}
                      className={`w-full text-left rounded-md border p-3 transition-colors cursor-pointer ${
                        selected
                          ? 'border-cyan-500 bg-cyan-500/10'
                          : 'border-slate-800 bg-[#111827] hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-100">{doc.title}</span>
                        <span className={`text-[11px] font-mono shrink-0 ${doc.discovered ? 'text-emerald-400' : 'text-slate-500'}`}>
                          {doc.discovered ? doc.classification : 'Locked'}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-400">{doc.summary}</p>
                    </button>
                  );
                })}
              </div>

              <div className="lg:col-span-7 rounded-lg border border-slate-800 bg-[#0B0E17] p-5">
                {activeDoc && (
                  <>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-400 font-mono">
                      <span>{activeDoc.classification}</span>
                      <span>{activeDoc.discovered ? 'Decrypted Record' : 'Locate terminal or vault inside complex'}</span>
                    </div>
                    <h4 className="mt-2 text-lg font-semibold text-slate-100">{activeDoc.title}</h4>
                    <p className="mt-3 text-sm leading-relaxed text-slate-300">
                      {activeDoc.discovered
                        ? activeDoc.body
                        : `${activeDoc.summary} Explore ${activeDoc.buildingId.replace('orion9_', 'Building ')} to retrieve full decrypted text.`}
                    </p>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
