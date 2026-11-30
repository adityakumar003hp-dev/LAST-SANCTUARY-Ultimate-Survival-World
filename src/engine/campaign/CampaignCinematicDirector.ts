import * as THREE from 'three';
import type { PrologueSubtitle } from '../../types/prologue';

export interface DirectedSceneBeat {
  speaker: string;
  role?: string;
  text: string;
  duration: number;
}

export interface DirectedSceneSpec {
  mission: number;
  day: number;
  title: string;
  subtitle: string;
  dayLabel: string;
  focusPoint: [number, number, number];
  camStartOffset: [number, number, number];
  camEndOffset: [number, number, number];
  durationSeconds: number;
  beats: DirectedSceneBeat[];
}

export const CAMPAIGN_SCENES: Record<number, DirectedSceneSpec> = {
  1: {
    mission: 1,
    day: 1,
    title: 'THE LAST NORMAL DAY',
    subtitle: 'Oakridge Awaits Before Dawn Breaks Forever',
    dayLabel: 'DAY 1 • CINEMATIC SCENE',
    focusPoint: [-26, 2.5, 38],
    camStartOffset: [-22, 16, -24],
    camEndOffset: [10, 7, -14],
    durationSeconds: 7.5,
    beats: [
      { speaker: 'Narrator', text: '7:00 AM. Oakridge wakes peacefully—traffic flows, trains run on schedule, and no meteorite has touched the sky.', duration: 3.8 },
      { speaker: 'Marcus Cole', role: 'Saviour', text: 'Meet us down Main Avenue after you check the Aurelion grounds. Today is all ours.', duration: 3.7 },
    ],
  },
  12: {
    mission: 12,
    day: 2,
    title: 'THE METEORITE IMPACT',
    subtitle: 'Sector 4 Ground Zero — Crystalline Vapor Release',
    dayLabel: 'DAY 2 • CINEMATIC SCENE',
    focusPoint: [110, 2, 80],
    camStartOffset: [-28, 22, -26],
    camEndOffset: [22, 11, -18],
    durationSeconds: 8.5,
    beats: [
      { speaker: 'Dr. Maya Lin', role: 'Doctor', text: 'Green crystalline vapor is spilling from the crater core—stay upwind!', duration: 4.0 },
      { speaker: 'Chloe Miller', role: 'Explorer', text: 'Sixteen people near the blast perimeter just dropped motionless!', duration: 4.5 },
    ],
  },
  17: {
    mission: 17,
    day: 2,
    title: 'ORION-9 INTERVENTION',
    subtitle: 'Three Containment Trucks & Boss Command SUV Seal Sector 4',
    dayLabel: 'DAY 2 • CINEMATIC SCENE',
    focusPoint: [110, 2, 80],
    camStartOffset: [-24, 9, -22],
    camEndOffset: [16, 7, 18],
    durationSeconds: 7.5,
    beats: [
      { speaker: 'Commander Kaelen Vance', role: 'ORION-9 Boss', text: 'Seal the perimeter! No press inside the ring—recover every glowing sample.', duration: 3.8 },
      { speaker: 'Owen Mercer', role: 'Cameraman', text: 'I got all sixteen victims and the ORION-9 convoy on tape—getting this footage out!', duration: 3.7 },
    ],
  },
  21: {
    mission: 21,
    day: 3,
    title: 'THE FIRST INFECTED',
    subtitle: 'The Sixteen Exposed Awaken Altered',
    dayLabel: 'DAY 3 • CINEMATIC SCENE',
    focusPoint: [0, 2, 20],
    camStartOffset: [18, 12, -18],
    camEndOffset: [-12, 6, 12],
    durationSeconds: 7.5,
    beats: [
      { speaker: 'Dr. Maya Lin', role: 'Doctor', text: 'The 60-second bio-shock window ended—all sixteen exposed citizens are mutating!', duration: 3.8 },
      { speaker: 'Rohan Kulkarni', role: 'Armoury & Tactical', text: 'Stay off Main Avenue bottlenecks—grab emergency gear and push back to Aurelion!', duration: 3.7 },
    ],
  },
  41: {
    mission: 41,
    day: 5,
    title: 'THE SIXTH CRYSTAL',
    subtitle: 'Anchored Permanently at Ground Level Inside Aurelion',
    dayLabel: 'DAY 5 • CINEMATIC SCENE',
    focusPoint: [-42, 1.5, 10],
    camStartOffset: [14, 9, 12],
    camEndOffset: [-7, 4, 8],
    durationSeconds: 8.0,
    beats: [
      { speaker: 'Chloe Miller', role: 'Explorer', text: 'Under Aurelion’s own courtyard grass—Crystal 6 fused straight into bedrock!', duration: 4.0 },
      { speaker: 'Dr. Maya Lin', role: 'Doctor', text: 'It cannot be moved to any remote lab. Here at home inside Aurelion is where it stays.', duration: 4.0 },
    ],
  },
  101: {
    mission: 101,
    day: 11,
    title: 'ORION-9 EXPEDITION COMPLEX',
    subtitle: '12 Specialists Across Alpha, Beta & Gamma + Commander Vance',
    dayLabel: 'DAY 11 • CINEMATIC SCENE',
    focusPoint: [220, 2.5, -90],
    camStartOffset: [-26, 14, 30],
    camEndOffset: [16, 8, 22],
    durationSeconds: 8.5,
    beats: [
      { speaker: 'Commander Kaelen Vance', role: 'ORION-9 Boss', text: 'You brought Owen Mercer’s tape—and proof of a sixth harmonic node. So we work together.', duration: 4.2 },
      { speaker: 'Dr. Aris Thorne', role: 'Team Alpha Lead', text: 'Teams Alpha, Beta, and Gamma are suited up. Three trucks fueled for five crystal recoveries.', duration: 4.3 },
    ],
  },
  111: {
    mission: 111,
    day: 12,
    title: 'FIVE RECOVERED',
    subtitle: 'Recovering Outer Crystals 1–5 Across the Apocalypse Basin',
    dayLabel: 'DAY 12 • CINEMATIC SCENE',
    focusPoint: [110, 2, 80],
    camStartOffset: [20, 11, 20],
    camEndOffset: [-15, 7, 15],
    durationSeconds: 7.5,
    beats: [
      { speaker: 'Dr. Priya Nair', role: 'Team Beta Lead', text: 'Lead-lined canisters sealed for Shards 1 through 5—transporting convoy east to Outpost 7.', duration: 4.0 },
      { speaker: 'Marcus Cole', role: 'Saviour', text: 'And not a single transmission mentions Crystal 6 back inside Aurelion.', duration: 3.5 },
    ],
  },
  121: {
    mission: 121,
    day: 13,
    title: 'CRYSTAL RESEARCH FACILITY',
    subtitle: 'Chambers 1–5 Online at Outpost 7 — Chamber 6 Missing',
    dayLabel: 'DAY 13 • CINEMATIC SCENE',
    focusPoint: [1010, 2.5, 1],
    camStartOffset: [-24, 15, 28],
    camEndOffset: [12, 8, 20],
    durationSeconds: 8.0,
    beats: [
      { speaker: 'Dr. Maya Lin', role: 'Doctor', text: 'Five containment chambers glowing inside the remote Crystal Research Facility—yet the circuit hangs open.', duration: 4.0 },
      { speaker: 'Commander Kaelen Vance', role: 'ORION-9 Boss', text: 'Only Crystal 6 inside Aurelion can bridge Chambers 1 through 5.', duration: 4.0 },
    ],
  },
  133: {
    mission: 133,
    day: 14,
    title: 'THE SIXTH CONNECTION',
    subtitle: 'Harmonic Synchronization Across Aurelion & Outpost 7',
    dayLabel: 'DAY 14 • CINEMATIC SCENE',
    focusPoint: [-42, 2, 10],
    camStartOffset: [-14, 10, 16],
    camEndOffset: [10, 5, -10],
    durationSeconds: 7.5,
    beats: [
      { speaker: 'Dr. Maya Lin', role: 'Doctor', text: 'Chambers 1–5 just locked onto Crystal 6 inside Aurelion—our cure waveform is real!', duration: 3.8 },
      { speaker: 'Chloe Miller', role: 'Explorer', text: 'Now we need the Railway Restoration Complex at X=340 powered to reach the eastern survivors.', duration: 3.7 },
    ],
  },
  141: {
    mission: 141,
    day: 15,
    title: 'DEAD RAILWAY',
    subtitle: 'Railway Restoration Complex — Linked to Mainline Track F1',
    dayLabel: 'DAY 15 • CINEMATIC SCENE',
    focusPoint: [340, 3, 112],
    camStartOffset: [-34, 18, -28],
    camEndOffset: [20, 8, 24],
    durationSeconds: 8.0,
    beats: [
      { speaker: 'Chief Engineer Kaito', role: 'Railway Lead', text: 'Substation dead, tracks blocked, signal tower stuck red—help us rebuild the yard and Line F1 rolls again.', duration: 4.2 },
      { speaker: 'Rohan Kulkarni', role: 'Armoury & Tactical', text: 'Clear the siding debris first, then bring back transformer coils for Day 16 ignition.', duration: 3.8 },
    ],
  },
  160: {
    mission: 160,
    day: 16,
    title: 'POWER RESTORATION — ALL GREEN',
    subtitle: 'Substation 25kV Energized · Signal Tower Locked Green',
    dayLabel: 'DAY 16 • CINEMATIC SCENE',
    focusPoint: [340, 4, 112],
    camStartOffset: [26, 13, 24],
    camEndOffset: [-22, 8, 18],
    durationSeconds: 7.5,
    beats: [
      { speaker: 'Chief Engineer Kaito', role: 'Railway Lead', text: 'Turbines spinning, catenary energized, every signal aspect holding green—tomorrow First Departure rolls out!', duration: 4.0 },
      { speaker: 'Chloe Miller', role: 'Explorer', text: 'Oakridge Central Station timetables are synced with Nexus Command.', duration: 3.5 },
    ],
  },
  164: {
    mission: 164,
    day: 17,
    title: 'FIRST DEPARTURE',
    subtitle: 'AI Sanctuary Express Rolls East Down Restored Track F1',
    dayLabel: 'DAY 17 • CINEMATIC SCENE',
    focusPoint: [0, 3, 138],
    camStartOffset: [-26, 12, 22],
    camEndOffset: [35, 8, 20],
    durationSeconds: 7.5,
    beats: [
      { speaker: 'Automated Station AI', text: 'Attention passengers: Restored Eastbound Express departing Track F1 toward the eastern valley.', duration: 3.8 },
      { speaker: 'Marcus Cole', role: 'Saviour', text: 'Look at that view—the rails carry hope further than any convoy ever could.', duration: 3.7 },
    ],
  },
  171: {
    mission: 171,
    day: 18,
    title: 'THE LOST SETTLEMENT',
    subtitle: 'Delivering Prophylaxis & Connecting All Four Survival Hubs',
    dayLabel: 'DAY 18 • CINEMATIC SCENE',
    focusPoint: [1120, 2.5, 80],
    camStartOffset: [-28, 14, -22],
    camEndOffset: [16, 7, 20],
    durationSeconds: 8.0,
    beats: [
      { speaker: 'Commander Elena Vasquez', role: 'Settlement Watch', text: 'You actually made the trains run again! Help our triage pavilion, solar cistern, and radio link.', duration: 4.2 },
      { speaker: 'Dr. Maya Lin', role: 'Doctor', text: 'With Crystal 6 prophylaxis, no settler here will be lost.', duration: 3.8 },
    ],
  },
  181: {
    mission: 181,
    day: 19,
    title: 'THE LONG NIGHT',
    subtitle: 'Blood Moon Rising Over Aurelion, Outpost 7 & Rail Corridor',
    dayLabel: 'DAY 19 • CINEMATIC SCENE',
    focusPoint: [-26, 5, 38],
    camStartOffset: [-30, 22, -32],
    camEndOffset: [18, 12, -16],
    durationSeconds: 8.0,
    beats: [
      { speaker: 'Rohan Kulkarni', role: 'Armoury & Tactical', text: 'Crimson Blood Moon! All 20 Aurelion turrets hot, Gates 1–5 locked, Crystal 6 ring energized.', duration: 4.0 },
      { speaker: 'Marcus Cole', role: 'Saviour', text: 'Hold until dawn—tomorrow morning we trigger the Rebirth Pulse.', duration: 4.0 },
    ],
  },
  199: {
    mission: 199,
    day: 20,
    title: 'THE REBIRTH PULSE',
    subtitle: 'Crystal 6 Unifies With Chambers 1–5 Across the Basin',
    dayLabel: 'DAY 20 • FINALE CLIMAX',
    focusPoint: [-42, 4, 10],
    camStartOffset: [18, 12, 18],
    camEndOffset: [-14, 18, -12],
    durationSeconds: 8.5,
    beats: [
      { speaker: 'Dr. Maya Lin', role: 'Doctor', text: 'Harmonic resonance at 100%! Crystal 6 inside Aurelion and Chambers 1–5 fire in unison!', duration: 4.2 },
      { speaker: 'Narrator', text: 'A sapphire wave sweeps across Oakridge—neutralizing the atmospheric pathogen and breaking the storm forever.', duration: 4.3 },
    ],
  },
  200: {
    mission: 200,
    day: 20,
    title: 'LAST SANCTUARY: REBIRTH',
    subtitle: 'Civilization Endures — Permanent Free Exploration Unlocked',
    dayLabel: 'DAY 20 • ENDING FINALE',
    focusPoint: [-26, 4, 24],
    camStartOffset: [-22, 14, -22],
    camEndOffset: [20, 12, 24],
    durationSeconds: 9.0,
    beats: [
      { speaker: 'Marcus Cole', role: 'Saviour', text: 'Every station, every wall, every mission we fought through stands forever.', duration: 4.5 },
      { speaker: 'Chloe Miller', role: 'Explorer', text: 'Oakridge, Aurelion, ORION-9, Outpost 7, the Railway, and the Settlement—the world belongs to the living again.', duration: 4.5 },
    ],
  },
};

export class CampaignCinematicDirector {
  private activeBeats: DirectedSceneBeat[] = [];
  private beatElapsed = 0;
  private beatIndex = 0;
  private isPlaying = false;

  constructor(private readonly engine: any) {}

  public playSceneForMission(missionNumber: number, overrideBanner?: { title: string; subtitle: string; day: string }): boolean {
    const spec = CAMPAIGN_SCENES[missionNumber];
    if (!spec) return false;

    const cam = this.engine?.prologueManager?.cinematicCam;
    if (missionNumber === 1 && cam?.playOpeningCityToBedroomSequence) {
      cam.playOpeningCityToBedroomSequence(6.0, () => this.stopScene());
    } else if (cam?.playLocationTrack) {
      cam.playLocationTrack(
        new THREE.Vector3(...spec.focusPoint),
        new THREE.Vector3(...spec.camStartOffset),
        new THREE.Vector3(...spec.camEndOffset),
        spec.durationSeconds,
        () => this.stopScene()
      );
    }

    this.engine?.callbacks?.onPrologueTitle?.(
      overrideBanner || {
        title: spec.title,
        subtitle: spec.subtitle,
        day: spec.dayLabel,
      }
    );

    this.activeBeats = [...spec.beats];
    this.beatIndex = 0;
    this.beatElapsed = 0;
    this.isPlaying = true;
    this.emitBeat(0);
    return true;
  }

  public playBestSceneForDay(day: number): boolean {
    const dayMissionStart = (day - 1) * 10 + 1;
    const candidates = Object.values(CAMPAIGN_SCENES)
      .filter((s) => s.day === day)
      .sort((a, b) => a.mission - b.mission);
    const chosen = candidates[0] || CAMPAIGN_SCENES[dayMissionStart];
    if (chosen) {
      return this.playSceneForMission(chosen.mission);
    }
    // Synthesize a clean location framing scene for days without a custom entry
    const cam = this.engine?.prologueManager?.cinematicCam;
    const playerPos = this.engine?.player?.position;
    if (cam && playerPos) {
      cam.playCampaignOrbit(playerPos, 5.5);
    }
    this.engine?.callbacks?.onPrologueTitle?.({
      title: `DAY ${day} CHRONICLE`,
      subtitle: 'Tactical Field Briefing Active',
      day: `DAY ${day} • CINEMATIC SCENE`,
    });
    return true;
  }

  private emitBeat(idx: number) {
    const beat = this.activeBeats[idx];
    if (!beat) return;
    const sub: PrologueSubtitle = {
      speaker: beat.speaker,
      role: beat.role,
      text: beat.text,
      duration: beat.duration,
    };
    this.engine?.callbacks?.onPrologueSubtitle?.(sub);
  }

  public update(delta: number) {
    if (!this.isPlaying || this.activeBeats.length === 0) return;
    this.beatElapsed += delta;
    const current = this.activeBeats[this.beatIndex];
    if (!current) {
      this.stopScene();
      return;
    }
    if (this.beatElapsed >= current.duration) {
      this.beatElapsed = 0;
      this.beatIndex += 1;
      if (this.beatIndex < this.activeBeats.length) {
        this.emitBeat(this.beatIndex);
      } else {
        this.stopScene();
      }
    }
  }

  public stopScene() {
    this.isPlaying = false;
    this.activeBeats = [];
    this.beatElapsed = 0;
    this.beatIndex = 0;
    this.engine?.callbacks?.onPrologueTitle?.(null);
  }
}
