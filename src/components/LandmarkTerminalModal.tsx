import React, { useMemo, useState, useEffect } from 'react';
import {
  X,
  Zap,
  Shield,
  ArrowUpDown,
  Lock,
  Unlock,
  FileText,
  CheckCircle2,
  Circle,
  AlertTriangle,
  Layers,
  KeyRound,
} from 'lucide-react';
import type { LandmarkFloorId, LandmarkTerminalSnapshot } from '../engine/landmarks/LandmarkTypes';

interface LandmarkTerminalModalProps {
  snapshot: LandmarkTerminalSnapshot | null;
  onSelectElevatorFloor: (landmarkId: string, floorIndex: number) => void;
  onDisarmSecurity: (landmarkId: string) => void;
  onClose: () => void;
}

export const LandmarkTerminalModal: React.FC<LandmarkTerminalModalProps> = ({
  snapshot,
  onSelectElevatorFloor,
  onDisarmSecurity,
  onClose,
}) => {
  const [viewedFloorId, setViewedFloorId] = useState<LandmarkFloorId>('F1');
  const [activeRightTab, setActiveRightTab] = useState<'elevator' | 'objectives' | 'intel'>('elevator');

  useEffect(() => {
    if (snapshot) {
      setViewedFloorId(snapshot.currentFloorId);
    }
  }, [snapshot?.landmarkId, snapshot?.currentFloorId]);

  const viewedFloor = useMemo(() => {
    if (!snapshot) return null;
    return snapshot.floors.find((f) => f.id === viewedFloorId) ?? snapshot.floors[0] ?? null;
  }, [snapshot, viewedFloorId]);

  const floorInteractables = useMemo(() => {
    if (!snapshot || !viewedFloor) return [];
    return snapshot.interactables.filter((i) => i.floor === viewedFloor.id);
  }, [snapshot, viewedFloor]);

  if (!snapshot) return null;

  const totalRooms = snapshot.floors.reduce((sum, f) => sum + f.rooms.length, 0);
  const exploredRooms = snapshot.record.exploredRooms.length;
  const completedObjectives = snapshot.record.completedObjectives.length;
  const elevatorDisabled = snapshot.requiresPowerForElevator && !snapshot.powerRestored;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5 select-none">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950 text-neutral-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-neutral-800 bg-neutral-900/50 px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold tracking-tight text-neutral-100 truncate">
              {String(snapshot.index).padStart(2, '0')}. {snapshot.name}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-neutral-400">
              <span className="capitalize">{snapshot.category}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {exploredRooms}/{totalRooms} rooms explored
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {completedObjectives}/{snapshot.objectives.length} objectives
              </span>
              <span aria-hidden="true">·</span>
              <span className={snapshot.powerRestored ? 'text-emerald-400' : 'text-amber-400'}>
                {snapshot.powerRestored ? 'Power Online' : 'Backup Power Offline'}
              </span>
              {snapshot.hazard !== 'none' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-amber-300">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {snapshot.hazard.replace(/_/g, ' ')}
                  </span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Facility Terminal"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-neutral-800 text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Main 2-Column Workspace */}
        <div className="grid flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12 lg:overflow-hidden">
          {/* Left Column: Architectural Floor Blueprint */}
          <div className="flex flex-col border-b border-neutral-800 p-4 sm:p-5 lg:col-span-7 lg:border-b-0 lg:border-r lg:overflow-y-auto">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium text-neutral-300">
                <Layers className="h-4 w-4 text-amber-400" />
                <span>Floor Plan Blueprint</span>
              </div>

              {/* Floor Selector Tabs */}
              <div className="flex flex-wrap gap-1 rounded-lg bg-neutral-900 p-1">
                {snapshot.floors.map((fl) => {
                  const isActive = fl.id === viewedFloor?.id;
                  const isPlayerHere = fl.id === snapshot.currentFloorId;
                  return (
                    <button
                      key={fl.id}
                      type="button"
                      onClick={() => setViewedFloorId(fl.id)}
                      className={`min-h-[36px] whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium tabular-nums transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                        isActive
                          ? 'bg-amber-500 text-neutral-950 font-semibold'
                          : 'text-neutral-300 hover:bg-neutral-800 hover:text-white'
                      }`}
                    >
                      {fl.id}
                      {isPlayerHere ? ' *' : ''}
                    </button>
                  );
                })}
              </div>
            </div>

            {viewedFloor && (
              <>
                <div className="mb-2 flex items-center justify-between text-xs text-neutral-400">
                  <span>{viewedFloor.label}</span>
                  <span className="tabular-nums">
                    {Math.round(viewedFloor.halfW * 2)}m × {Math.round(viewedFloor.halfD * 2)}m
                  </span>
                </div>

                {/* Architectural SVG Blueprint */}
                <div className="relative flex-1 min-h-[260px] rounded-lg border border-neutral-800 bg-[#0b1017] p-3 flex items-center justify-center">
                  <svg
                    viewBox={`${-viewedFloor.halfW - 1.5} ${-viewedFloor.halfD - 1.5} ${
                      viewedFloor.halfW * 2 + 3
                    } ${viewedFloor.halfD * 2 + 3}`}
                    className="h-full max-h-[360px] w-full"
                  >
                    {/* Outer Building Shell */}
                    <rect
                      x={-viewedFloor.halfW}
                      y={-viewedFloor.halfD}
                      width={viewedFloor.halfW * 2}
                      height={viewedFloor.halfD * 2}
                      fill="#121923"
                      stroke="#475569"
                      strokeWidth="0.28"
                    />

                    {/* Stairwell Shaft */}
                    {(viewedFloor.stairUpRect || viewedFloor.stairDownRect) &&
                      (() => {
                        const sr = viewedFloor.stairUpRect ?? viewedFloor.stairDownRect!;
                        return (
                          <g>
                            <rect
                              x={sr.minX}
                              y={sr.minZ}
                              width={sr.maxX - sr.minX}
                              height={sr.maxZ - sr.minZ}
                              fill="#1e293b"
                              stroke="#64748b"
                              strokeWidth="0.16"
                              strokeDasharray="0.4 0.3"
                            />
                            <text
                              x={(sr.minX + sr.maxX) * 0.5}
                              y={(sr.minZ + sr.maxZ) * 0.5 + 0.3}
                              fontSize="0.85"
                              fill="#cbd5e1"
                              textAnchor="middle"
                            >
                              STAIRS
                            </text>
                          </g>
                        );
                      })()}

                    {/* Elevator Shaft */}
                    {viewedFloor.elevatorRect && (
                      <g>
                        <rect
                          x={viewedFloor.elevatorRect.minX}
                          y={viewedFloor.elevatorRect.minZ}
                          width={viewedFloor.elevatorRect.maxX - viewedFloor.elevatorRect.minX}
                          height={viewedFloor.elevatorRect.maxZ - viewedFloor.elevatorRect.minZ}
                          fill={snapshot.elevatorFloorId === viewedFloor.id ? '#0c4a6e' : '#172030'}
                          stroke={snapshot.elevatorFloorId === viewedFloor.id ? '#38bdf8' : '#475569'}
                          strokeWidth="0.2"
                        />
                        <text
                          x={(viewedFloor.elevatorRect.minX + viewedFloor.elevatorRect.maxX) * 0.5}
                          y={(viewedFloor.elevatorRect.minZ + viewedFloor.elevatorRect.maxZ) * 0.5 + 0.25}
                          fontSize="0.72"
                          fill="#7dd3fc"
                          textAnchor="middle"
                        >
                          LIFT
                        </text>
                      </g>
                    )}

                    {/* Interior Rooms */}
                    {viewedFloor.rooms.map((rm) => {
                      const explored = snapshot.record.exploredRooms.includes(rm.id);
                      const isLocked =
                        Boolean(rm.requiresKeycardId) &&
                        !snapshot.record.unlockedDoors.includes(rm.id);
                      const isSecretHidden =
                        Boolean(rm.isSecret) && !snapshot.record.discoveredSecrets.includes(rm.id);

                      return (
                        <g key={rm.id}>
                          <rect
                            x={rm.minX}
                            y={rm.minZ}
                            width={rm.maxX - rm.minX}
                            height={rm.maxZ - rm.minZ}
                            fill={
                              isSecretHidden
                                ? '#171717'
                                : explored
                                  ? 'rgba(16, 185, 129, 0.14)'
                                  : 'rgba(245, 158, 11, 0.08)'
                            }
                            stroke={
                              isSecretHidden
                                ? '#52525b'
                                : isLocked
                                  ? '#ef4444'
                                  : explored
                                    ? '#10b981'
                                    : '#d97706'
                            }
                            strokeWidth="0.2"
                            strokeDasharray={isSecretHidden ? '0.45 0.35' : undefined}
                          />
                          <text
                            x={(rm.minX + rm.maxX) * 0.5}
                            y={(rm.minZ + rm.maxZ) * 0.5 + 0.25}
                            fontSize="0.72"
                            fill={isSecretHidden ? '#71717a' : '#e2e8f0'}
                            textAnchor="middle"
                          >
                            {isSecretHidden
                              ? 'Hidden Area'
                              : rm.name.length > 22
                                ? `${rm.name.slice(0, 20)}...`
                                : rm.name}
                          </text>
                        </g>
                      );
                    })}

                    {/* Floor Interactive Points */}
                    {floorInteractables.map((iv) => (
                      <circle
                        key={iv.id}
                        cx={iv.localX}
                        cy={iv.localZ}
                        r="0.34"
                        fill={
                          iv.kind === 'generator'
                            ? '#f59e0b'
                            : iv.kind === 'document'
                              ? '#fef08a'
                              : iv.kind === 'locked_door' || iv.kind === 'secret_door'
                                ? '#f87171'
                                : '#38bdf8'
                        }
                      />
                    ))}
                  </svg>
                </div>

                {/* Blueprint Legend */}
                <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-neutral-400">
                  <span>Green: Explored room</span>
                  <span aria-hidden="true">·</span>
                  <span>Amber: Unexplored room</span>
                  <span aria-hidden="true">·</span>
                  <span>Red outline: Locked door</span>
                  <span aria-hidden="true">·</span>
                  <span>* Current floor</span>
                </div>
              </>
            )}

            <p className="mt-3 text-xs leading-relaxed text-neutral-400">{snapshot.description}</p>
          </div>

          {/* Right Column: Controls, Elevator Dispatch, Objectives, Intel */}
          <div className="flex flex-col p-4 sm:p-5 lg:col-span-5 lg:overflow-y-auto">
            {/* Segmented Tab Bar */}
            <div className="mb-4 flex gap-1 rounded-lg bg-neutral-900 p-1">
              <button
                type="button"
                onClick={() => setActiveRightTab('elevator')}
                className={`flex-1 min-h-[38px] whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  activeRightTab === 'elevator'
                    ? 'bg-neutral-800 text-white'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                Elevator & Security
              </button>
              <button
                type="button"
                onClick={() => setActiveRightTab('objectives')}
                className={`flex-1 min-h-[38px] whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer tabular-nums ${
                  activeRightTab === 'objectives'
                    ? 'bg-neutral-800 text-white'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                Objectives ({completedObjectives}/{snapshot.objectives.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveRightTab('intel')}
                className={`flex-1 min-h-[38px] whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer tabular-nums ${
                  activeRightTab === 'intel'
                    ? 'bg-neutral-800 text-white'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                Documents ({snapshot.record.collectedDocuments.length})
              </button>
            </div>

            {activeRightTab === 'elevator' && (
              <div className="flex flex-col gap-5">
                {/* Elevator Floor Dispatch */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-sm font-medium text-neutral-200">
                      <ArrowUpDown className="h-4 w-4 text-sky-400" />
                      Elevator Controls
                    </span>
                    <span className="text-xs text-neutral-400 tabular-nums">
                      Cab at {snapshot.elevatorFloorId}
                    </span>
                  </div>

                  {elevatorDisabled && (
                    <p className="mb-2.5 text-xs text-amber-300">
                      Elevator motors require building generator power. Use the stairwell or restore power first.
                    </p>
                  )}

                  <div className="grid grid-cols-1 gap-2">
                    {snapshot.floors.map((fl, idx) => {
                      const hasAccess =
                        !fl.lockedByDefault ||
                        !fl.requiredKeycardId ||
                        snapshot.collectedKeycards.includes(fl.requiredKeycardId);
                      const isDisabled = elevatorDisabled || !hasAccess;
                      const isCabHere = fl.id === snapshot.elevatorFloorId;
                      return (
                        <button
                          key={fl.id}
                          type="button"
                          disabled={isDisabled}
                          onClick={() => onSelectElevatorFloor(snapshot.landmarkId, idx)}
                          className={`flex min-h-[42px] items-center justify-between rounded-lg border px-3.5 py-2 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                            isDisabled
                              ? 'border-neutral-800 bg-neutral-900/40 text-neutral-500 cursor-not-allowed'
                              : isCabHere
                                ? 'border-sky-500/70 bg-sky-500/15 text-sky-200 cursor-pointer'
                                : 'border-neutral-800 bg-neutral-900 text-neutral-200 hover:border-neutral-700 hover:bg-neutral-800 cursor-pointer'
                          }`}
                        >
                          <span className="font-medium truncate pr-2">{fl.label}</span>
                          <span className="shrink-0 inline-flex items-center gap-1 text-neutral-400">
                            {!hasAccess ? (
                              <>
                                <Lock className="h-3.5 w-3.5 text-rose-400" />
                                <span>Keycard</span>
                              </>
                            ) : isCabHere ? (
                              <span className="text-sky-300">Current Cab</span>
                            ) : (
                              <span>Go to {fl.id}</span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <hr className="border-neutral-800" />

                {/* Facility Power & Security Controls */}
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 text-neutral-300">
                      <Zap className="h-4 w-4 text-amber-400" />
                      Building Power
                    </span>
                    <span className={snapshot.powerRestored ? 'text-emerald-400' : 'text-amber-400'}>
                      {snapshot.powerRestored ? 'Restored' : 'Needs Generator Activation'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 text-neutral-300">
                      <Shield className="h-4 w-4 text-emerald-400" />
                      Security & Alarms
                    </span>
                    <span className={snapshot.securityDisarmed ? 'text-emerald-400' : 'text-rose-400'}>
                      {snapshot.securityDisarmed ? 'Disarmed' : 'Armed'}
                    </span>
                  </div>

                  {!snapshot.securityDisarmed && (
                    <button
                      type="button"
                      onClick={() => onDisarmSecurity(snapshot.landmarkId)}
                      className="mt-1 flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-neutral-950 transition-colors hover:bg-amber-400 cursor-pointer"
                    >
                      <Unlock className="h-4 w-4" />
                      <span>Disarm Security Relays & Alarms</span>
                    </button>
                  )}

                  {snapshot.collectedKeycards.length > 0 && (
                    <div className="pt-2 border-t border-neutral-800 text-xs text-neutral-400">
                      <span className="inline-flex items-center gap-1.5 text-neutral-300 font-medium">
                        <KeyRound className="h-3.5 w-3.5 text-amber-400" />
                        Recovered Keycards ({snapshot.collectedKeycards.length}):
                      </span>
                      <p className="mt-1 text-neutral-400">
                        {snapshot.collectedKeycards
                          .map((k) => k.replace(/^key_/, '').replace(/_/g, ' '))
                          .join(' · ')}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeRightTab === 'objectives' && (
              <div className="flex flex-col gap-3">
                {snapshot.objectives.map((obj) => {
                  const done = snapshot.record.completedObjectives.includes(obj.id);
                  return (
                    <div
                      key={obj.id}
                      className="flex items-start gap-3 border-b border-neutral-800/80 pb-3 last:border-b-0"
                    >
                      {done ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                      ) : (
                        <Circle className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500" />
                      )}
                      <div>
                        <div className={`text-sm font-medium ${done ? 'text-emerald-300' : 'text-neutral-200'}`}>
                          {obj.title}
                        </div>
                        <p className="mt-0.5 text-xs text-neutral-400">{obj.description}</p>
                      </div>
                    </div>
                  );
                })}
                <div className="pt-2 border-t border-neutral-800 text-xs text-neutral-400 tabular-nums">
                  Survivors needing evacuation: {snapshot.npcsRemaining} · Hostiles active:{' '}
                  {snapshot.infectedRemaining}
                </div>
              </div>
            )}

            {activeRightTab === 'intel' && (
              <div className="flex flex-col gap-3">
                {snapshot.record.collectedDocuments.length === 0 ? (
                  <p className="text-xs text-neutral-400 py-6 text-center">
                    No documents recovered inside this facility yet. Search offices, desks, and control rooms.
                  </p>
                ) : (
                  snapshot.record.collectedDocuments.map((doc) => (
                    <div key={doc.id} className="border-b border-neutral-800 pb-3 last:border-b-0">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                        <FileText className="h-3.5 w-3.5 shrink-0" />
                        <span>{doc.title}</span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-neutral-300">{doc.body}</p>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
