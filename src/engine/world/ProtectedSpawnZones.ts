/**
 * Authoritative no-procedural-spawn zones for story-authored safe compounds.
 * Coordinates are world X/Z. Intentional authored props, crops, vehicles,
 * furniture, equipment, NPCs and mission objects are not blocked by this utility.
 * Every procedural spawn system (hostile, wildlife, resource, loot, POI, vehicle,
 * ambient prop) must consult this same predicate before creating an object.
 */
export type ProtectedSpawnZone = { id: string; minX: number; maxX: number; minZ: number; maxZ: number };

export const PROTECTED_SPAWN_ZONES: readonly ProtectedSpawnZone[] = [
  // Expanded 5x Player Mansion Compound (100 x 126.5 m: X in [-108, -8], Z in [-37.5, 89.0])
  // plus a 4 m perimeter clearing buffer (stops cleanly south of Railway Station at Z = 94).
  { id: 'player-mansion-compound', minX: -112, maxX: -4, minZ: -41, maxZ: 93 },
  // Oakridge Town District (Main Avenue, Cross Street, Civic & Commercial buildings)
  { id: 'oakridge-town-district', minX: -52, maxX: 50, minZ: -70, maxZ: 62 },
  // Oakridge Media Tower HQ & Broadcast Plaza (East of Cross Street, clear of Crater at 110,80)
  { id: 'oakridge-media-tower-plaza', minX: 48, maxX: 84, minZ: -46, maxZ: -6 },
  // Military Starter Base at (954, 22) with reinforced perimeter clearing.
  // Nothing unrelated (trees, stone, scrap) can spawn inside or within boundary.
  { id: 'military-starter-base', minX: 915, maxX: 995, minZ: -18, maxZ: 62 },
  // Sector 4 Meteorite Crater & Emergency Cordon (110, 80)
  { id: 'sector4-meteorite-crater', minX: 74, maxX: 146, minZ: 48, maxZ: 112 },
  // ORION-9 Expedition Complex at (220, -90)
  { id: 'orion9-expedition-complex', minX: 188, maxX: 252, minZ: -116, maxZ: -64 },
  // Outpost 7 Crystal Research Facility at (974, 1) + East Crystal Chambers Annex
  { id: 'outpost7-crystal-facility', minX: 946, maxX: 1024, minZ: -26, maxZ: 28 },
  // Railway Restoration Complex at (340, 112)
  { id: 'railway-restoration-complex', minX: 300, maxX: 380, minZ: 86, maxZ: 136 },
  // Day 18 Lost Settlement at (1120, 80)
  { id: 'lost-settlement-1120', minX: 1094, maxX: 1146, minZ: 58, maxZ: 102 },
  // Legacy central clearing around origin
  { id: 'legacy-sanctuary', minX: -40, maxX: 40, minZ: -40, maxZ: 40 },
];

import { isProtectedLandmarkZone } from '../landmarks/LandmarkCatalog';

export function isProtectedSpawnZone(x: number, z: number): boolean {
  for (let i = 0; i < PROTECTED_SPAWN_ZONES.length; i++) {
    const zone = PROTECTED_SPAWN_ZONES[i];
    if (x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z <= zone.maxZ) {
      return true;
    }
  }
  return isProtectedLandmarkZone(x, z);
}

// Shared explicit name for systems that need to enforce the no-spawn rule.
export const isInsideProtectedPremises = isProtectedSpawnZone;
