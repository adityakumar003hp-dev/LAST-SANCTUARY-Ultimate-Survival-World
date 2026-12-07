/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Car, Zap, Lightbulb, LogOut, Lock, Unlock, Gauge, Compass } from 'lucide-react';
import { VehicleState } from '../types/game';

interface VehicleHUDProps {
  vehicleState: VehicleState;
  speed: number;
  onExitVehicle: () => void;
  onToggleHeadlights: () => void;
  onToggleLock?: () => void;
}

export const VehicleHUD: React.FC<VehicleHUDProps> = ({
  vehicleState,
  speed,
  onExitVehicle,
  onToggleHeadlights,
  onToggleLock,
}) => {
  const speedKmh = Math.round(Math.abs(speed) * 3.6);
  const odometerDisplay = (vehicleState.odometerKm || 0).toFixed(1);
  const gear = vehicleState.gear || (speedKmh > 0 ? 'D' : speed < -0.1 ? 'R' : 'P');
  const rpm = vehicleState.rpm || 800;
  const isPedal = vehicleState.fuelType === 'pedal';

  return (
    <div className="pointer-events-none absolute bottom-[calc(max(0.75rem,var(--sab))+4.8rem)] left-1/2 -translate-x-1/2 flex flex-col items-center gap-2.5 font-sans select-none z-30 max-w-[94vw]">
      <div className="lsr-hud-surface-gold lsr-corner-accent flex flex-wrap items-center justify-between gap-3 sm:gap-6 rounded-2xl px-4 py-2.5 sm:px-6 sm:py-3.5 pointer-events-auto">
        {/* Gear & Speedometer Cluster */}
        <div className="flex items-center gap-3 pr-3 sm:pr-4 border-r border-white/10">
          <div className="flex flex-col items-center">
            <span className={`text-xl sm:text-2xl font-display font-bold px-2.5 py-0.5 rounded-lg border ${
              gear === 'R'
                ? 'bg-rose-950/80 text-rose-400 border-rose-700/80'
                : gear === 'D'
                ? 'bg-emerald-950/80 text-emerald-400 border-emerald-700/80'
                : 'bg-[#06090f] text-[#f4d58d] border-[#e5b963]/35'
            }`}>
              {gear}
            </span>
            <span className="text-[8px] font-mono text-slate-400 mt-0.5">GEAR</span>
          </div>

          <div className="flex flex-col items-center">
            <div className="text-2xl sm:text-3xl font-display font-extrabold tracking-tight text-white tabular-nums">
              {speedKmh}
            </div>
            <div className="text-[9px] font-mono text-[#e5b963] tracking-widest">
              KM/H
            </div>
          </div>
        </div>

        {/* Real-Life Odometer & Engine RPM */}
        <div className="flex flex-col gap-1 min-w-[130px] sm:min-w-[165px]">
          <div className="flex items-center justify-between text-xs">
            <span className="font-display font-bold text-white truncate max-w-[140px] sm:max-w-[180px] flex items-center gap-1.5" title={vehicleState.name}>
              <Car className="h-3.5 w-3.5 text-[#e5b963] shrink-0" />
              <span className="truncate">{vehicleState.name}</span>
            </span>
            <span className="font-mono tabular-nums text-[#f4d58d] font-bold text-[11px] whitespace-nowrap">
              {isPedal ? 'PEDAL' : `${Math.round(vehicleState.batteryPercent)}%`}
            </span>
          </div>

          <div className="h-1.5 w-full bg-[#05080d] rounded-full overflow-hidden border border-white/10">
            <div
              className={`h-full transition-all duration-150 ${
                isPedal
                  ? 'bg-emerald-400 w-full'
                  : 'bg-gradient-to-r from-[#c78d2f] via-[#e5b963] to-emerald-400'
              }`}
              style={{ width: isPedal ? '100%' : `${Math.max(0, Math.min(100, vehicleState.batteryPercent))}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-300 pt-0.5">
            <span className="flex items-center gap-1">
              <Compass className="h-3 w-3 text-sky-400" />
              <span>ODO: <strong className="text-white">{odometerDisplay} km</strong></span>
            </span>
            <span>
              {isPedal ? `${rpm} RPM` : `${rpm} RPM`}
            </span>
          </div>
        </div>

        {/* Action Controls: Lock, Headlights, Exit */}
        <div className="flex items-center gap-2 pl-3 sm:pl-4 border-l border-white/10">
          {onToggleLock && (
            <button
              onClick={onToggleLock}
              className={`p-2 rounded-xl border cursor-pointer transition-colors ${
                vehicleState.isLocked
                  ? 'bg-rose-950/80 text-rose-400 border-rose-700/70'
                  : 'bg-emerald-950/80 text-emerald-400 border-emerald-700/70'
              }`}
              title={vehicleState.isLocked ? 'Vehicle LOCKED [Press K]' : 'Vehicle UNLOCKED [Press K]'}
            >
              {vehicleState.isLocked ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
            </button>
          )}

          <button
            onClick={onToggleHeadlights}
            className={`p-2 rounded-xl border cursor-pointer transition-colors ${
              vehicleState.headlightsOn
                ? 'bg-[#e5b963]/20 text-[#f4d58d] border-[#e5b963]/55'
                : 'bg-[#080d16] text-slate-400 border-white/15 hover:text-white'
            }`}
            title="Toggle High-Beam Headlights [L]"
          >
            <Lightbulb className="h-4 w-4" />
          </button>

          <button
            onClick={onExitVehicle}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Exit [F]</span>
            <span className="sm:hidden">Exit</span>
          </button>
        </div>
      </div>
    </div>
  );
};
