export const RAILWAY_GRADE_Y = 0;
export const RAILWAY_SUBGRADE_Y = -0.08;
export const RAILWAY_BALLAST_HEIGHT = 0.18;
export const RAILWAY_BALLAST_CENTER_Y = 0.02;
export const RAILWAY_SLEEPER_HEIGHT = 0.14;
export const RAILWAY_SLEEPER_CENTER_Y = 0.16;
export const RAILWAY_RAIL_HEIGHT = 0.14;
export const RAILWAY_RAIL_CENTER_Y = 0.30;
export const RAILWAY_RAIL_TOP_OFFSET = 0.37;

const STATION_SPACING = 1200;

/**
 * Shared surveyed rail elevation used by track meshes, station pads, and moving trains.
 * Tracks follow a continuous, dead-level engineered railbed across straight east-west corridors
 * so rails never undulate vertically and rolling stock sits cleanly on the railheads.
 */
export function getRailwayGradeY(_x: number, _z: number, _seed: number = 42): number {
  return RAILWAY_GRADE_Y;
}

/**
 * Returns smoothed station/corridor subgrade blend factor (0 = natural terrain, 1 = graded rail corridor)
 * and target rail corridor elevation so terrain never pokes above ballast or dips into voids under tracks.
 */
export function getRailwayTerrainTarget(x: number, z: number): { blend: number; targetY: number } {
  const nearestStationX = Math.round(x / STATION_SPACING) * STATION_SPACING;
  const stationDistX = Math.abs(x - nearestStationX);

  // Core 6-track bed runs Z = 150..210 (plus ballast & catenary safety margin Z = 136..224).
  const trackCoreMinZ = 136;
  const trackCoreMaxZ = 224;
  const shoulderWidth = 24;

  // Compute station yard influence (terminal & forecourt span Z = 224..352 within |dx| <= 116).
  let stationFootprintMask = 0;
  if (stationDistX <= 140 && z >= 112 && z <= 376) {
    const xMask =
      stationDistX <= 116
        ? 1.0
        : 1.0 - Math.min(1.0, (stationDistX - 116) / 24);
    const smoothX = xMask * xMask * (3 - 2 * xMask);
    const zMin = 124;
    const zMax = 352;
    let zMask = 0;
    if (z >= zMin && z <= zMax) {
      zMask = 1.0;
    } else if (z < zMin && z >= zMin - 12) {
      const t = (z - (zMin - 12)) / 12;
      zMask = t * t * (3 - 2 * t);
    } else if (z > zMax && z <= zMax + 24) {
      const t = 1.0 - (z - zMax) / 24;
      zMask = t * t * (3 - 2 * t);
    }
    stationFootprintMask = smoothX * zMask;
  }

  let corridorMask = 0;
  if (z >= trackCoreMinZ && z <= trackCoreMaxZ) {
    corridorMask = 1.0;
  } else if (z >= trackCoreMinZ - shoulderWidth && z < trackCoreMinZ) {
    const t = (z - (trackCoreMinZ - shoulderWidth)) / shoulderWidth;
    corridorMask = t * t * (3 - 2 * t);
  } else if (z > trackCoreMaxZ && z <= trackCoreMaxZ + shoulderWidth) {
    const t = 1.0 - (z - trackCoreMaxZ) / shoulderWidth;
    corridorMask = t * t * (3 - 2 * t);
  }

  const blend = Math.max(corridorMask, stationFootprintMask);
  // Under tracks target -0.08m subgrade; station concourse/plaza (z >= 230) grades up smoothly to 0.0m.
  let targetY = RAILWAY_SUBGRADE_Y;
  if (stationFootprintMask > 0 && z > 224) {
    const tPlaza = Math.min(1.0, (z - 224) / 8);
    const sPlaza = tPlaza * tPlaza * (3 - 2 * tPlaza);
    targetY = RAILWAY_SUBGRADE_Y * (1 - sPlaza);
  }
  return { blend, targetY };
}
