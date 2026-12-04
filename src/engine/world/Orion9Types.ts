export type Orion9BuildingId =
  | 'orion9_briefing'
  | 'orion9_decon'
  | 'orion9_comms'
  | 'orion9_service_bay';

export type Orion9FloorId = 'F1' | 'F2';

export type Orion9TerminalTab =
  | 'map'
  | 'briefing'
  | 'decon'
  | 'telemetry'
  | 'vehicles'
  | 'archive';

export type Orion9KeycardId = 'orion9_security' | 'orion9_command' | 'orion9_server';

export interface Orion9RoomSpec {
  id: string;
  buildingId: Orion9BuildingId;
  floor: Orion9FloorId;
  name: string;
  category: string;
  xMin: number;
  xMax: number;
  zMin: number;
  zMax: number;
  description: string;
}

export interface Orion9DoorState {
  id: string;
  buildingId: Orion9BuildingId;
  floor: Orion9FloorId;
  label: string;
  kind: 'sliding' | 'airlock' | 'vault' | 'shutter';
  isOpen: boolean;
  isLocked: boolean;
  requiredKeycard?: Orion9KeycardId;
}

export interface Orion9ObjectiveState {
  id: string;
  title: string;
  description: string;
  rewardXp: number;
  completed: boolean;
}

export interface Orion9DocumentState {
  id: string;
  title: string;
  classification: 'Expedition Brief' | 'Telemetry Log' | 'Medical Audit' | 'Classified';
  buildingId: Orion9BuildingId;
  roomId: string;
  summary: string;
  body: string;
  discovered: boolean;
}

export interface Orion9VehicleCondition {
  inspected: boolean;
  repaired: boolean;
  containmentSealed: boolean;
  batteryPct: number;
}

export interface Orion9VehicleStatus extends Orion9VehicleCondition {
  id: string;
  label: string;
  team: string;
  bayId: string;
  assignedCrystal: string;
}

export interface Orion9SaveState {
  version: number;
  discoveredRooms: string[];
  openedDoors: string[];
  unlockedDoors: string[];
  collectedItems: string[];
  activatedSystems: string[];
  completedObjectives: string[];
  facilityKeycards: string[];
  discoveredDocs: string[];
  vehicleConditions: Record<string, Orion9VehicleCondition>;
  lastScanStatus: string;
  radarOverclocked: boolean;
}

export interface Orion9TerminalSnapshot {
  activeBuildingId: Orion9BuildingId;
  activeStationId?: string;
  activeTab: Orion9TerminalTab;
  expeditionState: 'standby' | 'cordon' | 'active';
  playerRoomId: string | null;
  playerFloor: Orion9FloorId;
  currentMissionNumber: number;
  currentCampaignDay: number;
  currentMissionTitle: string;
  crystalFlags: {
    c1: boolean;
    c2: boolean;
    c3: boolean;
    c4: boolean;
    c5: boolean;
    c6_at_aurelion: boolean;
    c6_analyzed: boolean;
    c6_frequency_locked: boolean;
  };
  rooms: Array<Orion9RoomSpec & { discovered: boolean }>;
  doors: Orion9DoorState[];
  objectives: Orion9ObjectiveState[];
  documents: Orion9DocumentState[];
  vehicles: Orion9VehicleStatus[];
  personnel: Array<{
    id: string;
    name: string;
    team: string;
    role: string;
    roomName: string;
    isBoss?: boolean;
  }>;
  keycards: string[];
  activatedSystems: string[];
  collectedItems: string[];
  lastScanStatus: string;
  radarOverclocked: boolean;
  playerStatsSummary: {
    health: number;
    maxHealth: number;
    infection: number;
    radiation: number;
    oxygen: number;
    flashlight: number;
  };
}
