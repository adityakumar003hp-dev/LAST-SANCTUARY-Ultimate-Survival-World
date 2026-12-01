export interface CompoundWallSegmentSpec {
  id: string;
  colliderId: string;
  x: number;
  z: number;
  w: number;
  d: number;
  axis: 'x' | 'z';
}

export interface CompoundPerimeterTowerSpec {
  index: number;
  turretId: string;
  towerName: string;
  colliderId: string;
  x: number;
  z: number;
  yaw: number;
  /** Outward unit direction for tower searchlight & CCTV facing */
  outwardX: number;
  outwardZ: number;
}

export interface CompoundWallPilasterSpec {
  x: number;
  z: number;
  axis: 'x' | 'z';
}

export const COMPOUND_PERIMETER = {
  minX: -82.0,
  maxX: 18.0,
  southZ: -75.5,
  northZ: 51.0,
  wallH: 6.0,
  wallT: 0.9,
  footingDepth: 0.4,
  towerPlinthSize: 2.5,
  towerShaftSize: 2.15,
  towerCapSize: 2.38,
  towerDeckTopY: 8.02,
  turretPadTopY: 8.14,
  /** Turret base sits 2 cm inside the 8.14 m octagonal pad for watertight grounding */
  turretMountY: 8.12,
} as const;

export const COMPOUND_WALL_SEGMENTS: readonly CompoundWallSegmentSpec[] = [
  // West Wall (X = -82.0): split by 2 m Gate 2 at Z in [-1.0, +1.0]
  { id: 'rebirth_wall_west_south', colliderId: 'rebirth_west_south', x: -82.0, z: -38.25, w: 0.9, d: 74.5, axis: 'z' },
  { id: 'rebirth_wall_west_north', colliderId: 'rebirth_west_north', x: -82.0, z: 26.0, w: 0.9, d: 50.0, axis: 'z' },
  // East Wall (X = +18.0): split by 2 m Gate 3 at Z in [-25.0, -23.0]
  { id: 'rebirth_wall_east_south', colliderId: 'rebirth_east_south', x: 18.0, z: -50.25, w: 0.9, d: 50.5, axis: 'z' },
  { id: 'rebirth_wall_east_north', colliderId: 'rebirth_east_north', x: 18.0, z: 14.0, w: 0.9, d: 74.0, axis: 'z' },
  // North Wall (Z = +51.0): split by 8 m Gate 5 at X in [-28.0, -20.0]
  { id: 'rebirth_wall_north_west', colliderId: 'rebirth_north_west', x: -55.0, z: 51.0, w: 54.0, d: 0.9, axis: 'x' },
  { id: 'rebirth_wall_north_east', colliderId: 'rebirth_north_east', x: -1.0, z: 51.0, w: 38.0, d: 0.9, axis: 'x' },
  // South Wall (Z = -75.5): split by 8 m Gate 4 at X in [-52.0, -44.0] and 12 m Gate 1 at X in [-6.0, +6.0]
  { id: 'rebirth_wall_south_west', colliderId: 'rebirth_south_west', x: -67.0, z: -75.5, w: 30.0, d: 0.9, axis: 'x' },
  { id: 'rebirth_wall_south_middle', colliderId: 'rebirth_south_middle', x: -25.0, z: -75.5, w: 38.0, d: 0.9, axis: 'x' },
  { id: 'rebirth_wall_south_east', colliderId: 'rebirth_south_east', x: 12.0, z: -75.5, w: 12.0, d: 0.9, axis: 'x' },
];

/**
 * Authoritative 20 Perimeter Security Towers & AI Turret Mounts.
 * Every tower sits directly on the wall centerline, and every turret mounts flush
 * onto its corresponding tower's armored pad at y = COMPOUND_PERIMETER.turretMountY (8.12 m).
 */
export const COMPOUND_PERIMETER_TOWERS: readonly CompoundPerimeterTowerSpec[] = [
  // Towers 01–02: Gate 1 (12 m Main South Gate at X=0, Z=-75.5) flanking bastions
  { index: 1, turretId: 'turret_compound_01', towerName: 'perimeter_security_tower_01_gate1_west', colliderId: 'rebirth_tower_01', x: -7.1, z: -75.5, yaw: Math.PI, outwardX: 0, outwardZ: -1 },
  { index: 2, turretId: 'turret_compound_02', towerName: 'perimeter_security_tower_02_gate1_east', colliderId: 'rebirth_tower_02', x: 7.1, z: -75.5, yaw: Math.PI, outwardX: 0, outwardZ: -1 },

  // Towers 03–04: Gate 2 (2 m West Pedestrian Gate at X=-82, Z=0) flanking bastions
  { index: 3, turretId: 'turret_compound_03', towerName: 'perimeter_security_tower_03_gate2_south', colliderId: 'rebirth_tower_03', x: -82.0, z: -2.1, yaw: -Math.PI / 2, outwardX: -1, outwardZ: 0 },
  { index: 4, turretId: 'turret_compound_04', towerName: 'perimeter_security_tower_04_gate2_north', colliderId: 'rebirth_tower_04', x: -82.0, z: 2.1, yaw: -Math.PI / 2, outwardX: -1, outwardZ: 0 },

  // Towers 05–06: Gate 3 (2 m East Emergency Gate at X=+18, Z=-24) flanking bastions
  { index: 5, turretId: 'turret_compound_05', towerName: 'perimeter_security_tower_05_gate3_south', colliderId: 'rebirth_tower_05', x: 18.0, z: -26.1, yaw: Math.PI / 2, outwardX: 1, outwardZ: 0 },
  { index: 6, turretId: 'turret_compound_06', towerName: 'perimeter_security_tower_06_gate3_north', colliderId: 'rebirth_tower_06', x: 18.0, z: -21.9, yaw: Math.PI / 2, outwardX: 1, outwardZ: 0 },

  // Towers 07–08: Gate 4 (8 m South Vehicle Gate at X=-48, Z=-75.5) flanking bastions
  { index: 7, turretId: 'turret_compound_07', towerName: 'perimeter_security_tower_07_gate4_west', colliderId: 'rebirth_tower_07', x: -53.1, z: -75.5, yaw: Math.PI, outwardX: 0, outwardZ: -1 },
  { index: 8, turretId: 'turret_compound_08', towerName: 'perimeter_security_tower_08_gate4_east', colliderId: 'rebirth_tower_08', x: -42.9, z: -75.5, yaw: Math.PI, outwardX: 0, outwardZ: -1 },

  // Towers 09–10: Gate 5 (8 m North Vehicle Gate at X=-24, Z=+51.0) flanking bastions
  { index: 9, turretId: 'turret_compound_09', towerName: 'perimeter_security_tower_09_gate5_west', colliderId: 'rebirth_tower_09', x: -29.1, z: 51.0, yaw: 0, outwardX: 0, outwardZ: 1 },
  { index: 10, turretId: 'turret_compound_10', towerName: 'perimeter_security_tower_10_gate5_east', colliderId: 'rebirth_tower_10', x: -18.9, z: 51.0, yaw: 0, outwardX: 0, outwardZ: 1 },

  // Towers 11–13: South Corner & Mid-Wall Bastions
  { index: 11, turretId: 'turret_compound_11', towerName: 'perimeter_security_tower_11_sw_corner', colliderId: 'rebirth_tower_11', x: -82.0, z: -75.5, yaw: -Math.PI * 0.75, outwardX: -0.707, outwardZ: -0.707 },
  { index: 12, turretId: 'turret_compound_12', towerName: 'perimeter_security_tower_12_south_mid', colliderId: 'rebirth_tower_12', x: -25.0, z: -75.5, yaw: Math.PI, outwardX: 0, outwardZ: -1 },
  { index: 13, turretId: 'turret_compound_13', towerName: 'perimeter_security_tower_13_se_corner', colliderId: 'rebirth_tower_13', x: 18.0, z: -75.5, yaw: Math.PI * 0.75, outwardX: 0.707, outwardZ: -0.707 },

  // Towers 14–16: West & East Wall Mid-Span Bastions
  { index: 14, turretId: 'turret_compound_14', towerName: 'perimeter_security_tower_14_west_south', colliderId: 'rebirth_tower_14', x: -82.0, z: -38.8, yaw: -Math.PI / 2, outwardX: -1, outwardZ: 0 },
  { index: 15, turretId: 'turret_compound_15', towerName: 'perimeter_security_tower_15_east_south', colliderId: 'rebirth_tower_15', x: 18.0, z: -50.8, yaw: Math.PI / 2, outwardX: 1, outwardZ: 0 },
  { index: 16, turretId: 'turret_compound_16', towerName: 'perimeter_security_tower_16_east_north', colliderId: 'rebirth_tower_16', x: 18.0, z: 14.5, yaw: Math.PI / 2, outwardX: 1, outwardZ: 0 },

  // Towers 17–20: North Bastion Line (NW Corner, North-West Mid, North-East Mid, NE Corner)
  { index: 17, turretId: 'turret_compound_17', towerName: 'perimeter_security_tower_17_nw_corner', colliderId: 'rebirth_tower_17', x: -82.0, z: 51.0, yaw: -Math.PI * 0.25, outwardX: -0.707, outwardZ: 0.707 },
  { index: 18, turretId: 'turret_compound_18', towerName: 'perimeter_security_tower_18_north_west', colliderId: 'rebirth_tower_18', x: -55.5, z: 51.0, yaw: 0, outwardX: 0, outwardZ: 1 },
  { index: 19, turretId: 'turret_compound_19', towerName: 'perimeter_security_tower_19_north_east', colliderId: 'rebirth_tower_19', x: -0.5, z: 51.0, yaw: 0, outwardX: 0, outwardZ: 1 },
  { index: 20, turretId: 'turret_compound_20', towerName: 'perimeter_security_tower_20_ne_corner', colliderId: 'rebirth_tower_20', x: 18.0, z: 51.0, yaw: Math.PI * 0.25, outwardX: 0.707, outwardZ: 0.707 },
];

/**
 * Evenly spaced structural wall pilasters/buttresses along long perimeter stretches.
 * Maintains uniform architectural spacing between towers and gates.
 */
export const COMPOUND_WALL_PILASTERS: readonly CompoundWallPilasterSpec[] = [
  // West Wall (X = -82.0)
  { x: -82.0, z: -63.2, axis: 'z' },
  { x: -82.0, z: -51.0, axis: 'z' },
  { x: -82.0, z: -26.5, axis: 'z' },
  { x: -82.0, z: -14.3, axis: 'z' },
  { x: -82.0, z: 14.3, axis: 'z' },
  { x: -82.0, z: 26.5, axis: 'z' },
  { x: -82.0, z: 38.8, axis: 'z' },
  // East Wall (X = +18.0)
  { x: 18.0, z: -63.2, axis: 'z' },
  { x: 18.0, z: -38.5, axis: 'z' },
  { x: 18.0, z: -9.8, axis: 'z' },
  { x: 18.0, z: 2.4, axis: 'z' },
  { x: 18.0, z: 26.7, axis: 'z' },
  { x: 18.0, z: 38.8, axis: 'z' },
  // North Wall (Z = +51.0)
  { x: -68.8, z: 51.0, axis: 'x' },
  { x: -42.3, z: 51.0, axis: 'x' },
  { x: -9.7, z: 51.0, axis: 'x' },
  { x: 8.8, z: 51.0, axis: 'x' },
  // South Wall (Z = -75.5)
  { x: -67.5, z: -75.5, axis: 'x' },
  { x: -34.0, z: -75.5, axis: 'x' },
  { x: -16.0, z: -75.5, axis: 'x' },
];
