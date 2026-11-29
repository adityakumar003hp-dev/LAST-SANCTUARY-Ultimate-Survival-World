/** Canonical 20-day / 200-mission LAST SANCTUARY: REBIRTH campaign (10 missions per day). */
export type CampaignLocation =
  | 'accommodation'
  | 'apartment'
  | 'armory'
  | 'arrival_point'
  | 'aurelion_crystal_site'
  | 'command_center'
  | 'containment'
  | 'crystal_facility'
  | 'farm'
  | 'fire_station'
  | 'fuel_station'
  | 'garage'
  | 'highway'
  | 'hospital'
  | 'impact_site'
  | 'industrial_zone'
  | 'market'
  | 'military_base'
  | 'military_medical'
  | 'orion9_complex'
  | 'park'
  | 'police_station'
  | 'radio_station'
  | 'railway_restoration'
  | 'railway_station'
  | 'regional_command'
  | 'regional_network'
  | 'research_complex'
  | 'research_site'
  | 'sanctuary'
  | 'school'
  | 'settlement'
  | 'town'
  | 'train'
  | 'warehouse'
  | 'water_facility'
  | 'wilderness';

export type CampaignFriendFocus = 'Player' | 'Explorer' | 'Doctor' | 'Saviour' | 'Armoury & Tactical' | 'All Friends';

export interface CampaignCinematic {
  title: string;
  beat: string;
}

export interface CampaignEvent {
  id: string;
  day: number;
  dayTitle: string;
  event: number;
  mission: number;
  title: string;
  summary: string;
  objectives: string[];
  location: CampaignLocation;
  railwayPlayerRole: 'passenger' | null;
  railwayControl: 'AI-only' | null;
  unlocksAfter: string | null;
  friendFocus: CampaignFriendFocus;
  cinematic?: CampaignCinematic;
}

export const CAMPAIGN_TITLE = 'LAST SANCTUARY: REBIRTH';
export const CAMPAIGN_DAY_COUNT = 20;
export const CAMPAIGN_EVENTS_PER_DAY = 10;
export const CAMPAIGN_EVENT_COUNT = 200;
export const FREE_EXPLORATION_UNLOCK_MISSION = 200;

export const CAMPAIGN_ENDINGS = [
  {
    id: 'local_rebuild',
    title: 'Rebirth of Oakridge & Aurelion',
    description: 'Synchronize Crystal 6 inside Aurelion with Crystals 1–5 to cleanse the Oakridge basin and rebuild civilization from home.',
  },
  {
    id: 'united_survivors',
    title: 'The Continental Lifeline',
    description: 'Link Aurelion, ORION-9, the Crystal Research Facility, and the restored Railway Network into a permanent global survival coalition.',
  },
  {
    id: 'unknown_horizon',
    title: 'Horizon Signal Expedition',
    description: 'Stabilize humanity across the sanctuary rail network and follow the distant resonance beyond the mountain pass.',
  },
] as const;

type MissionTuple = [
  number, // day 1..20
  string, // dayTitle
  number, // event 1..10
  string, // title
  string, // summary
  string[], // objectives
  CampaignLocation,
  CampaignFriendFocus,
  'passenger' | null,
  CampaignCinematic | undefined,
];

const RAW_MISSIONS: MissionTuple[] = [
  // ================= DAY 1 (M1 - M10): THE LAST NORMAL DAY =================
  [1, 'THE LAST NORMAL DAY', 1, 'A Quiet Oakridge Morning', 'Wake in your Aurelion residence while Oakridge functions normally—no meteorite, no outbreak.', ['Check your phone and apartment console', 'Step onto the terrace overlooking peaceful Oakridge'], 'apartment', 'Player', null, { title: 'The Last Normal Morning', beat: 'Sunlight washes over a living, peaceful Oakridge before history breaks.' }],
  [1, 'THE LAST NORMAL DAY', 2, 'Walk the Aurelion Grounds', 'Stroll through the intact compound courtyard, gates, and garage before emergency protocols ever exist.', ['Inspect the Aurelion courtyard lawn', 'Check the intact vehicle garage bays'], 'apartment', 'Player', null, undefined],
  [1, 'THE LAST NORMAL DAY', 3, 'Morning Coffee with Friends', 'Meet Marcus, Chloe, and Dr. Maya on Main Avenue as civilians commute and traffic flows normally.', ['Meet Marcus in Oakridge Square', 'Speak with Chloe and Dr. Maya'], 'town', 'Saviour', null, undefined],
  [1, 'THE LAST NORMAL DAY', 4, 'Neighbourhood Reconnaissance', 'Chloe maps ordinary shortcuts past Oakridge School, Police Station, and Fire Station.', ['Walk past Oakridge School with Chloe', 'Pass the active Police and Fire Stations'], 'school', 'Explorer', null, undefined],
  [1, 'THE LAST NORMAL DAY', 5, 'Clinic Supply Errand', 'Assist Dr. Maya with routine civic first-aid inventory at Oakridge Clinic.', ['Visit Oakridge Medical Clinic', 'Confirm routine first-aid stock with Maya'], 'hospital', 'Doctor', null, undefined],
  [1, 'THE LAST NORMAL DAY', 6, 'Civic Responder Briefing', 'Stop by Oakridge Police Station and meet Rohan near the tactical desk during normal operations.', ['Meet Rohan in Oakridge', 'Review local civic emergency routes'], 'police_station', 'Armoury & Tactical', null, undefined],
  [1, 'THE LAST NORMAL DAY', 7, 'Station Service Check', 'Watch AI passenger trains glide normally through Oakridge Central Station before the disaster.', ['Visit Oakridge Central Station concourse', 'Observe scheduled daytime rail service'], 'railway_station', 'Explorer', null, undefined],
  [1, 'THE LAST NORMAL DAY', 8, 'Market & Fuel Stop', 'Pick up fresh groceries and top off fuel at the Fuel Station for a planned weekend trip.', ['Stop by Oakridge Market for provisions', 'Check fuel pumps at Oakridge Fuel Station'], 'fuel_station', 'All Friends', null, undefined],
  [1, 'THE LAST NORMAL DAY', 9, 'Skyline Broadcast Rumours', 'Catch a brief astronomical bulletin on Oakridge News 24 mentioning an unscheduled meteor track.', ['Check the Oakridge Square broadcast screen', 'Meet your friends at dusk'], 'town', 'All Friends', null, undefined],
  [1, 'THE LAST NORMAL DAY', 10, 'Sleep Before Tomorrow', 'Return to Aurelion and rest peacefully in bed—unaware Day 2 begins with a firestorm in the sky.', ['Return inside your Aurelion apartment', 'Sleep in your bed to advance to Day 2'], 'apartment', 'Player', null, { title: 'The Quiet Night', beat: 'Oakridge sleeps under clear stars while something streaks across the upper atmosphere.' }],

  // ================= DAY 2 (M11 - M20): THE METEORITE IMPACT =================
  [2, 'THE METEORITE IMPACT', 1, 'Red Horizon Alerts', 'Seismic tremors and EAS warnings shatter dawn as atmospheric entry alarms blare across Oakridge.', ['Hear the emergency broadcast alert', 'Exit Aurelion toward Oakridge lookout'], 'town', 'Explorer', null, undefined],
  [2, 'THE METEORITE IMPACT', 2, 'The Meteorite Strike', 'Witness the colossal meteorite slam into Sector 4 East, carving a burning crater and green-violet gas cloud.', ['Reach the Sector 4 Crater vantage perimeter', 'Witness the meteorite impact and shockwave'], 'impact_site', 'All Friends', null, { title: 'The Meteorite Impact', beat: 'The sky splits open as a glowing meteorite tears into the eastern ridge.' }],
  [2, 'THE METEORITE IMPACT', 3, 'Shockwave & Wreckage', 'Navigate shattered glass, burning vehicles, and fractured ground around the crater rim.', ['Inspect the burning impact wreckage', 'Clear the immediate blast debris'], 'impact_site', 'Saviour', null, undefined],
  [2, 'THE METEORITE IMPACT', 4, 'Toxic Vapor Plumes', 'Escaping crystalline gas sweeps from the crater core across nearby bystanders and responders.', ['Scan the escaping gas fissure at the crater', 'Identify the glowing meteorite core'], 'impact_site', 'Doctor', null, undefined],
  [2, 'THE METEORITE IMPACT', 5, 'The Sixteen Exposed', 'Sixteen named civilians and first responders collapse in a synchronized 60-second bio-shock stun.', ['Locate the exposed bystanders at Sector 4', 'Scan the stunned victims alongside Dr. Maya'], 'impact_site', 'Doctor', null, undefined],
  [2, 'THE METEORITE IMPACT', 6, 'Police & Fire Containment', 'Help Oakridge police officers and firefighters establish triage cordons near the blast zone.', ['Coordinate with Oakridge Fire & Police responders', 'Secure the emergency ambulance lane'], 'fire_station', 'Saviour', null, undefined],
  [2, 'THE METEORITE IMPACT', 7, 'ORION-9 Arrives', 'Black contamination trucks and a Boss Command SUV roll in—ORION-9 seals the crater perimeter.', ['Witness ORION-9 arrive with 3 trucks & Boss SUV', 'Observe ORION-9 specialists seal the blast rim'], 'impact_site', 'Armoury & Tactical', null, { title: 'ORION-9 Arrival', beat: 'Three sealed ORION-9 trucks and a commander SUV blockade the smoking crater.' }],
  [2, 'THE METEORITE IMPACT', 8, 'The Cameraman Escapes', 'Journalist-cameraman Owen Mercer bolts from the ORION-9 cordon clutching raw impact footage.', ['Spot cameraman Owen Mercer escaping the cordon', 'Track his retreat toward Oakridge Alley'], 'town', 'Explorer', null, undefined],
  [2, 'THE METEORITE IMPACT', 9, 'Hospital Overload', 'Sixteen gas-exposed patients overwhelm Oakridge Medical Clinic as fever spikes dangerously.', ['Report to Oakridge Medical Clinic', 'Assist Maya with quarantine intake'], 'hospital', 'Doctor', null, undefined],
  [2, 'THE METEORITE IMPACT', 10, 'Nightfall Quarantine', 'Return to Aurelion as military choppers sweep floodlights over the glowing crater.', ['Return to Aurelion before lockdown', 'Secure the compound perimeter for the night'], 'apartment', 'All Friends', null, { title: 'Containment Curtain', beat: 'Green vapor still drifts from Sector 4 while sixteen patients shiver through the night.' }],

  // ================= DAY 3 (M21 - M30): THE FIRST INFECTED =================
  [3, 'THE FIRST INFECTED', 1, 'First Metamorphosis', 'At sunrise, the first of the sixteen exposed victims violently mutates inside Oakridge District.', ['Investigate distress sirens in Oakridge', 'Confirm Patient Zero transformation'], 'town', 'Doctor', null, { title: 'The First Infected', beat: 'One by one, the sixteen exposed citizens rise with crystalline veins and feral speed.' }],
  [3, 'THE FIRST INFECTED', 2, 'Hospital Collapse', 'Exposed patients inside Oakridge Clinic turn in their wards, forcing an immediate medical evacuation.', ['Reach Oakridge Medical Clinic', 'Extract Dr. Maya and surviving staff'], 'hospital', 'Saviour', null, undefined],
  [3, 'THE FIRST INFECTED', 3, 'Sixteen Named Lost', 'Track how all sixteen named impact victims transform across the clinic, school, and station avenues.', ['Identify transformed Sector 4 victims', 'Verify civilian evacuation corridors'], 'town', 'Doctor', null, undefined],
  [3, 'THE FIRST INFECTED', 4, 'Find the Cameraman’s Footage', 'Recover Owen Mercer’s dropped rugged camera rig containing proof of ORION-9’s cover-up.', ['Search Oakridge Cross-Alley for Owen’s gear', 'Recover the meteorite impact memory card'], 'town', 'Explorer', null, undefined],
  [3, 'THE FIRST INFECTED', 5, 'Schoolyard Evacuation', 'Clear infected from the approach to Oakridge School so trapped teachers can escape.', ['Reach Oakridge School gates', 'Clear the immediate courtyard threat'], 'school', 'Saviour', null, undefined],
  [3, 'THE FIRST INFECTED', 6, 'Police Precinct Breach', 'Rohan grabs riot armor and comms codes from the besieged Oakridge Police Station.', ['Breach into Oakridge Police Station', 'Recover tactical gear with Rohan'], 'police_station', 'Armoury & Tactical', null, undefined],
  [3, 'THE FIRST INFECTED', 7, 'Firehouse Barricade', 'Retrieve hydraulic cutters and medical oxygen from Oakridge Fire Station.', ['Reach Oakridge Fire Station', 'Secure emergency rescue gear'], 'fire_station', 'Armoury & Tactical', null, undefined],
  [3, 'THE FIRST INFECTED', 8, 'Regroup the Four Friends', 'Locate Marcus, Chloe, Maya, and Rohan amid burning traffic in central Oakridge.', ['Reunite with Marcus and Rohan', 'Confirm Chloe and Maya are safe'], 'town', 'All Friends', null, undefined],
  [3, 'THE FIRST INFECTED', 9, 'Citywide Outbreak Alert', 'Global Media Network channels confirm secondary asteroid strikes across seven continents.', ['Inspect the public broadcast display', 'Review Global Outbreak simulation intel'], 'town', 'Explorer', null, undefined],
  [3, 'THE FIRST INFECTED', 10, 'Break Out of Downtown', 'Fight through the downtown cordon and start the trek back toward Aurelion.', ['Fight past the Avenue barricade', 'Reach the Aurelion western approach'], 'town', 'Saviour', null, undefined],

  // ================= DAY 4 (M31 - M40): THE WAY HOME =================
  [4, 'THE WAY HOME', 1, 'Blocked Boulevard', 'Overturned ambulances and infected clusters block the direct street back to Aurelion.', ['Scout the jammed boulevard near Market', 'Identify a safe flank route'], 'market', 'Explorer', null, undefined],
  [4, 'THE WAY HOME', 2, 'Cross the Courtyard Approach', 'Escort your four friends back to the main motorized gate of the Aurelion Estate.', ['Navigate back to Aurelion Avenue', 'Approach the Aurelion main gate'], 'apartment', 'Saviour', null, { title: 'Home Under Siege', beat: 'The Aurelion stands intact behind fortified walls—your anchor against the apocalypse.' }],
  [4, 'THE WAY HOME', 3, 'Five Gates Check', 'Verify all five Aurelion compound gates and 20 perimeter towers are locked and operational.', ['Inspect Gate 1 & pedestrian gates', 'Verify Gate 4 & Gate 5 north vehicle access'], 'apartment', 'Armoury & Tactical', null, undefined],
  [4, 'THE WAY HOME', 4, 'Arm the 20 Turrets', 'Boot up the hostile-only perimeter turret matrix from the Security Command Center.', ['Open Security Command Center telemetry', 'Verify all 20 compound turrets online'], 'apartment', 'Armoury & Tactical', null, undefined],
  [4, 'THE WAY HOME', 5, 'Nexus Command Bootup', 'Inspect Building 2—the 8-floor Nexus Railway Command Centre inside the compound.', ['Enter the Nexus Command Centre lobby', 'Check intelligence & surveillance terminals'], 'command_center', 'Explorer', null, undefined],
  [4, 'THE WAY HOME', 6, 'Four-Vehicle Garage Audit', 'Check Building 3’s armored SUV, enduro motorbike, mountain bike, and military gun carrier.', ['Inspect Building 3 security garage', 'Verify vehicle battery & fuel readiness'], 'garage', 'Armoury & Tactical', null, undefined],
  [4, 'THE WAY HOME', 7, 'Restore Aurelion Utilities', 'Verify water purifier, farm beds, and basement solar/diesel generator inside the 9-floor tower.', ['Check B2/B1 power & water treatment', 'Inspect top-floor agricultural beds'], 'apartment', 'Doctor', null, undefined],
  [4, 'THE WAY HOME', 8, 'Park Stragglers Rescue', 'Sweep Oakridge Park beside the compound to bring two stranded neighbours inside.', ['Check Oakridge Park bench trail', 'Escort survivors inside Gate 2'], 'park', 'Saviour', null, undefined],
  [4, 'THE WAY HOME', 9, 'Fortify Courtyard Night Watch', 'Assign Marcus, Chloe, Maya, and Rohan to night watch stations across Aurelion.', ['Assign defense posts with Marcus & Rohan', 'Verify shelter supplies with Maya'], 'apartment', 'All Friends', null, undefined],
  [4, 'THE WAY HOME', 10, 'The Hum Beneath the Lawn', 'Low seismic vibrations rattle cups inside Aurelion—something fell inside the estate courtyard.', ['Investigate the tremor in the east courtyard', 'Prepare morning excavation gear'], 'aurelion_crystal_site', 'Explorer', null, { title: 'Buried Resonance', beat: 'Beneath Aurelion’s east courtyard grass, alien glass pulses like a second heartbeat.' }],

  // ================= DAY 5 (M41 - M50): THE SIXTH CRYSTAL =================
  [5, 'THE SIXTH CRYSTAL', 1, 'Ground-Level Fracture', 'Discover a sunken glowing fracture at ground level inside the Aurelion compound courtyard.', ['Locate the ground-level crater scar inside Aurelion', 'Inspect the exposed crystalline spire'], 'aurelion_crystal_site', 'Explorer', null, { title: 'The Sixth Crystal', beat: 'Right inside Aurelion’s courtyard soil, Crystal 6 hums with sapphire resonance.' }],
  [5, 'THE SIXTH CRYSTAL', 2, 'Zero-Extraction Anomaly', 'Sensors prove Crystal 6 is anchored to Aurelion’s bedrock—it cannot be removed to any remote site.', ['Attempt resonance tether reading on Crystal 6', 'Confirm permanent Aurelion ground-level lock'], 'aurelion_crystal_site', 'Doctor', null, undefined],
  [5, 'THE SIXTH CRYSTAL', 3, 'Containment Ring Assembly', 'Erect a protective ground-level sensor & hazard ring around Crystal 6 inside Aurelion.', ['Deploy sensor tripods around Crystal 6', 'Activate local hazard containment barrier'], 'aurelion_crystal_site', 'Armoury & Tactical', null, undefined],
  [5, 'THE SIXTH CRYSTAL', 4, 'Maya’s Cellular Scan', 'Dr. Maya compares blood samples from Sector 4 victims against Crystal 6 harmonic wavelengths.', ['Bring blood samples to the Crystal 6 console', 'Record counter-frequency data with Maya'], 'aurelion_crystal_site', 'Doctor', null, undefined],
  [5, 'THE SIXTH CRYSTAL', 5, 'Harmonic Deterrent Test', 'Notice wild infected hesitate near Crystal 6 when its acoustic field stabilizes.', ['Calibrate the Crystal 6 diagnostic console', 'Observe infected reaction outside the fence'], 'aurelion_crystal_site', 'Armoury & Tactical', null, undefined],
  [5, 'THE SIXTH CRYSTAL', 6, 'ORION-9 Intercept', 'Chloe intercepts encrypted ORION-9 chatter counting Crystals 1–5—completely unaware of Crystal 6.', ['Check surveillance terminal in Building 2', 'Cross-check ORION-9 crystal registry'], 'command_center', 'Explorer', null, undefined],
  [5, 'THE SIXTH CRYSTAL', 7, 'Protect the Secret', 'Rohan locks Crystal 6 telemetry behind local encryption so ORION-9 cannot confiscate it.', ['Encrypt Aurelion courtyard crystal logs', 'Set turret priority around east courtyard'], 'aurelion_crystal_site', 'Armoury & Tactical', null, undefined],
  [5, 'THE SIXTH CRYSTAL', 8, 'Fuel & Scrap Run', 'Refill compound generator fuel reserves from the eastern Fuel Station.', ['Reach Oakridge Fuel Station', 'Recover reserve diesel canisters'], 'fuel_station', 'Saviour', null, undefined],
  [5, 'THE SIXTH CRYSTAL', 9, 'Courtyard Shield Calibration', 'Tune the ground-level containment ring at Aurelion so Crystal 6 remains stable through storms.', ['Balance Crystal 6 thermal output', 'Verify structural safety around Building 1'], 'aurelion_crystal_site', 'Doctor', null, undefined],
  [5, 'THE SIXTH CRYSTAL', 10, 'The Sixth Pulse', 'As midnight arrives, Crystal 6 sends a faint harmonic ping toward five distant points on the map.', ['Observe Crystal 6 midnight pulse', 'Log the five harmonic bearings'], 'aurelion_crystal_site', 'All Friends', null, { title: 'Five Echoes', beat: 'Crystal 6 answers five distant crystals scattered far beyond Aurelion’s walls.' }],

  // ================= DAY 6 (M51 - M60): MISSING PEOPLE =================
  [6, 'MISSING PEOPLE', 1, 'Manifest of the Missing', 'Review the Nexus missing-persons roster as families vanish from outer Oakridge blocks.', ['Examine missing-persons terminal in Nexus', 'Mark last known civilian coordinates'], 'command_center', 'Explorer', null, undefined],
  [6, 'MISSING PEOPLE', 2, 'School Basement Survivors', 'Follow chalk rescue marks to civilians hiding below Oakridge School.', ['Search Oakridge School perimeter', 'Locate trapped school staff'], 'school', 'Saviour', null, undefined],
  [6, 'MISSING PEOPLE', 3, 'Market Cold-Storage Rescue', 'Break open jammed shutter doors behind Oakridge Market to free stranded shoppers.', ['Reach Oakridge Market loading dock', 'Escort survivors back toward safety'], 'market', 'Saviour', null, undefined],
  [6, 'MISSING PEOPLE', 4, 'Precinct Evidence Locker', 'Retrieve missing-person intake ledgers and Owen Mercer’s press credentials from Police HQ.', ['Inspect Oakridge Police evidence desk', 'Collect the missing responder roster'], 'police_station', 'Explorer', null, undefined],
  [6, 'MISSING PEOPLE', 5, 'Hospital Quarantine Registry', 'Maya cross-references missing hospital staff with ORION-9 transfer manifests.', ['Review Oakridge Clinic patient transfer logs', 'Confirm names of the transferred sixteen'], 'hospital', 'Doctor', null, undefined],
  [6, 'MISSING PEOPLE', 6, 'Fire Crew Beacon', 'Track an intermittent firefighter distress beacon near the outer park overpass.', ['Locate the missing fire crew beacon', 'Rescue the stranded firefighter'], 'park', 'Saviour', null, undefined],
  [6, 'MISSING PEOPLE', 7, 'Station Passenger Manifest', 'Check Central Station booking counters to find out which train carried evacuees east.', ['Inspect Oakridge Station ticket kiosks', 'Verify eastbound train manifest'], 'railway_station', 'Explorer', null, undefined],
  [6, 'MISSING PEOPLE', 8, 'Board AI Evacuation Express', 'Ride an autonomous AI-operated train briefly to inspect eastern track sightings—strictly as passenger.', ['Board a stopped AI passenger train at Oakridge', 'Ride past Sector East under AI pilot control'], 'train', 'All Friends', 'passenger', { title: 'Silent Rails', beat: 'Autonomous locomotives still glide past burning suburbs, carrying unanswered SOS tags.' }],
  [6, 'MISSING PEOPLE', 9, 'Disembark at Arrival Siding', 'Step off at the eastern arrival platform and mark trail traces heading into the ridge.', ['Disembark at the arrival station', 'Trace missing evacuee footprints'], 'arrival_point', 'Explorer', null, undefined],
  [6, 'MISSING PEOPLE', 10, 'Sanctuary Roll Call', 'Register rescued citizens inside Aurelion and broadcast safe-haven coordinates on local FM.', ['Complete resident intake at Aurelion', 'Check morale across all four friends'], 'sanctuary', 'All Friends', null, undefined],

  // ================= DAY 7 (M61 - M70): THE CITY NETWORK =================
  [7, 'THE CITY NETWORK', 1, 'Media Tower Blackout', 'Oakridge Media Tower’s primary uplink flickers—restore power to keep all six news channels alive.', ['Travel to Oakridge Media Tower plaza', 'Inspect main broadcast reception'], 'radio_station', 'Explorer', null, undefined],
  [7, 'THE CITY NETWORK', 2, 'Backup Broadcast Generator', 'Fire up Media Tower backup power so reporters can file live outbreak & weather telemetry.', ['Reach the Media Tower backup generator', 'Stabilize broadcast power output'], 'radio_station', 'Armoury & Tactical', null, undefined],
  [7, 'THE CITY NETWORK', 3, 'Reporter Network Intel', 'Speak with surviving field reporters to map safe corridors and quarantine zones.', ['Meet a field reporter near Media Plaza', 'Upload Owen Mercer’s crater footage'], 'radio_station', 'Explorer', null, { title: 'Truth on Air', beat: 'Uncensored crater footage hits all six Oakridge channels—the cover-up fractures.' }],
  [7, 'THE CITY NETWORK', 4, 'Nexus Intelligence Floor', 'Ascend inside Nexus Railway Command Centre to map city camera feeds and highway sensors.', ['Visit Nexus Intelligence & Surveillance floor', 'Sync citywide threat heatmaps'], 'command_center', 'Explorer', null, undefined],
  [7, 'THE CITY NETWORK', 5, 'Water Treatment Relay', 'Inspect the municipal water pump station to maintain clean reserves across the city network.', ['Reach the municipal water facility', 'Check filtration pressure gauges'], 'water_facility', 'Doctor', null, undefined],
  [7, 'THE CITY NETWORK', 6, 'Warehouse Supply Hub', 'Link the eastern logistics warehouse to Aurelion’s inventory tracker.', ['Reach the central supply warehouse', 'Tag medical and structural crates'], 'warehouse', 'Saviour', null, undefined],
  [7, 'THE CITY NETWORK', 7, 'Regional Radio Relay', 'Realign the ridge relay antenna to pick up long-range military transmissions from `(954, 22)`.', ['Inspect the ridge relay mast', 'Lock onto the Military Starter Base frequency'], 'radio_station', 'Explorer', null, undefined],
  [7, 'THE CITY NETWORK', 8, 'Medical Telemetry Sync', 'Maya connects clinic records to WorldWatch & Discovery Science outbreak feeds.', ['Review GlobalOutbreakSimulator disease metrics', 'Upload Crystal 6 spectrum baselines'], 'hospital', 'Doctor', null, undefined],
  [7, 'THE CITY NETWORK', 9, 'Convoy Corridor Scan', 'Chloe marks an overland convoy route from Oakridge through the eastern ridge.', ['Plot the eastern ridge convoy path', 'Verify gate exit readiness at Aurelion'], 'regional_network', 'Explorer', null, undefined],
  [7, 'THE CITY NETWORK', 10, 'Signal from Ridge 954', 'Decode an automated military distress loop broadcasting from Military Starter Base `(954, 22)`.', ['Decode the Ridge 954 transmission', 'Prepare tactical supplies for Day 8'], 'command_center', 'All Friends', null, undefined],

  // ================= DAY 8 (M71 - M80): MILITARY STARTER BASE =================
  [8, 'MILITARY STARTER BASE', 1, 'March to Ridge 954', 'Cross the eastern valley toward Military Starter Base at `(954, 22)`.', ['Follow the eastern ridge road', 'Sight the Military Starter Base perimeter'], 'military_base', 'Explorer', null, { title: 'Ridge Bastion', beat: 'Steel watchtowers crown the eastern ridge—abandoned in haste, yet brimming with ordinance.' }],
  [8, 'MILITARY STARTER BASE', 2, 'Check the Base Perimeter', 'Clear stragglers outside the main military gate and enter the fortified courtyard.', ['Clear infected near the base gate', 'Enter Military Starter Base courtyard'], 'military_base', 'Saviour', null, undefined],
  [8, 'MILITARY STARTER BASE', 3, 'Restart Base Generators', 'Restore electrical power to Military Starter Base lighting, doors, and comms racks.', ['Locate the base generator terminal', 'Restore Military Starter Base power'], 'military_base', 'Armoury & Tactical', null, undefined],
  [8, 'MILITARY STARTER BASE', 4, 'Rohan at the Armoury', 'Inventory tactical weapons, ballistic vests, and turret ammo boxes inside the military armory.', ['Inspect the military armory racks', 'Transfer ammo & tactical supplies with Rohan'], 'armory', 'Armoury & Tactical', null, undefined],
  [8, 'MILITARY STARTER BASE', 5, 'Military Field Medical Bay', 'Maya inspects military field vaccines, hazmat kits, and autopsy slides.', ['Meet Maya inside Military Medical Bay', 'Inspect hazmat triage inventory'], 'military_medical', 'Doctor', null, undefined],
  [8, 'MILITARY STARTER BASE', 6, 'Base Storage & Quarters', 'Organize the military warehouse and establish a forward safe house.', ['Inspect the military warehouse', 'Assign bunk quarters for the expedition team'], 'accommodation', 'Saviour', null, undefined],
  [8, 'MILITARY STARTER BASE', 7, 'Escort Stranded Scouts', 'Respond to flare smoke down-ridge and guide two pinned scouts back inside the gate.', ['Locate the scout flare outside the gate', 'Escort scouts safely into the base'], 'military_base', 'Saviour', null, undefined],
  [8, 'MILITARY STARTER BASE', 8, 'Defend the Base Gate', 'Hold the military entrance while the base floodlights and automated perimeter calibrate.', ['Hold position at the military gate', 'Repel the probing infected wave'], 'military_base', 'Armoury & Tactical', null, { title: 'Bastion Held', beat: 'Gunfire echoes down the ridge as Ridge 954 comes back under human control.' }],
  [8, 'MILITARY STARTER BASE', 9, 'Military Command Terminal', 'Access classified military liaison folders referencing Project ORION-9.', ['Access the military command console', 'Decrypt the ORION-9 liaison header'], 'military_base', 'Explorer', null, undefined],
  [8, 'MILITARY STARTER BASE', 10, 'Lock Down Forward Base', 'Secure Military Starter Base as your permanent eastern operations hub.', ['Confirm forward base defenses online', 'Report back to Aurelion'], 'military_base', 'All Friends', null, undefined],

  // ================= DAY 9 (M81 - M90): THE ORION-9 FILES =================
  [9, 'THE ORION-9 FILES', 1, 'Decrypt Project ORION-9', 'Open deep-archive files revealing ORION-9 tracked the meteorite fragments 72 hours before impact.', ['Inspect encrypted ORION-9 manifest', 'Extract pre-impact orbital tracking logs'], 'command_center', 'Explorer', null, undefined],
  [9, 'THE ORION-9 FILES', 2, 'Six Fragments, Not Five', 'Discover orbital telemetry logged SIX crystal shards splitting over Oakridge before atmospheric entry.', ['Compare orbital telemetry against impact records', 'Confirm Shard 6 landed at Aurelion coordinates'], 'command_center', 'Doctor', null, { title: 'The Buried Ledger', beat: 'ORION-9 didn’t stumble onto the meteorite—they tracked six fragments before dawn.' }],
  [9, 'THE ORION-9 FILES', 3, 'The Sixteen Victims Dossier', 'Uncover why ORION-9 documented the sixteen Sector 4 exposed victims instead of evacuating them.', ['Read the Sector 4 Bio-Exposure appendix', 'Cross-check names with Owen Mercer’s footage'], 'research_complex', 'Doctor', null, undefined],
  [9, 'THE ORION-9 FILES', 4, 'Silencing the Press', 'Trace ORION-9 security orders attempting to confiscate Owen Mercer’s impact camera.', ['Inspect ORION-9 press containment orders', 'Share encrypted proof with Marcus'], 'radio_station', 'Explorer', null, undefined],
  [9, 'THE ORION-9 FILES', 5, 'Commander Vance’s Mandate', 'Identify ORION-9’s leader—Commander Kaelen Vance—and his 12-specialist recovery roster.', ['Review Commander Vance’s personnel file', 'Inspect Alpha, Beta, and Gamma team rosters'], 'military_base', 'Armoury & Tactical', null, undefined],
  [9, 'THE ORION-9 FILES', 6, 'Coords of ORION-9 Complex', 'Triangulate ORION-9’s fortified forward staging complex at `(220, -90)` north of the highway.', ['Plot coordinates `(220, -90)` on navigation', 'Scout the northern ridge approach'], 'orion9_complex', 'Explorer', null, undefined],
  [9, 'THE ORION-9 FILES', 7, 'Facility Blueprint Clue', 'Recover construction schematics for a remote Crystal Research Facility at Outpost 7 `(974, 1)`.', ['Inspect Outpost 7 wing schematics', 'Note five containment chambers planned'], 'research_complex', 'Doctor', null, undefined],
  [9, 'THE ORION-9 FILES', 8, 'Missing Researcher Trail', 'Follow Dr. Elena Morales’s private audio log hidden in the military liaison vault.', ['Recover Dr. Morales’s audio log', 'Log her warning about the 6th resonance node'], 'research_site', 'Doctor', null, undefined],
  [9, 'THE ORION-9 FILES', 9, 'Tactical Leverage Plan', 'Prepare to confront ORION-9 with Owen’s footage and Crystal 6 leverage to force cooperation.', ['Brief Marcus, Chloe, Maya, and Rohan', 'Package redacted Crystal 6 resonance proof'], 'sanctuary', 'All Friends', null, undefined],
  [9, 'THE ORION-9 FILES', 10, 'Secure the Archive', 'Back up all ORION-9 files inside Aurelion’s Nexus Command before traveling beyond the city.', ['Upload ORION-9 archives to Nexus server', 'Prepare expedition packs for Day 10'], 'command_center', 'All Friends', null, undefined],

  // ================= DAY 10 (M91 - M100): BEYOND THE CITY =================
  [10, 'BEYOND THE CITY', 1, 'Eastern Highway Sweep', 'Clear the damaged eastern highway interchange connecting Oakridge to outer districts.', ['Reach the Eastern Highway overpass', 'Survey wrecked convoy chokepoints'], 'highway', 'Saviour', null, undefined],
  [10, 'BEYOND THE CITY', 2, 'Industrial District Salvage', 'Enter the Industrial Zone to gather heavy steel plates, transformers, and cable drums.', ['Enter the Oakridge Industrial Zone', 'Collect heavy electrical transformers'], 'industrial_zone', 'Armoury & Tactical', null, undefined],
  [10, 'BEYOND THE CITY', 3, 'Outer Valley Farm Survey', 'Check the agricultural valley plots for blight-free soil and seed reserves.', ['Visit the outer sanctuary valley farm', 'Test soil & collect viable seeds'], 'farm', 'Doctor', null, undefined],
  [10, 'BEYOND THE CITY', 4, 'Abandoned Medical Annex', 'Search an outer hospital triage tent for centrifuge filters and hazmat seals.', ['Reach the outer Hospital Annex', 'Recover centrifuge & seal kits'], 'hospital', 'Doctor', null, undefined],
  [10, 'BEYOND THE CITY', 5, 'Quarry Resonance Spike', 'Chloe’s scanner picks up anomalous energy signatures beyond the eastern quarry.', ['Follow scanner bearings into wilderness', 'Tag the first crystal anomaly signature'], 'wilderness', 'Explorer', null, { title: 'Signals Beyond', beat: 'Past the shattered highway, five alien beacons pierce the static.' }],
  [10, 'BEYOND THE CITY', 6, 'Outer Warehouse Cache', 'Secure structural lumber and spare fuel drums from the outer logistics depot.', ['Reach the outer supply warehouse', 'Secure fuel & structural stock'], 'warehouse', 'Saviour', null, undefined],
  [10, 'BEYOND THE CITY', 7, 'Regional Command Relay', 'Install long-range boosters linking Aurelion, Military Base 954, and the outer valley.', ['Configure the Regional Command relay', 'Verify multi-hub radio clarity'], 'regional_command', 'Explorer', null, undefined],
  [10, 'BEYOND THE CITY', 8, 'Track Sighting in the East', 'Discover overgrown, unpowered railway spurs branching near `X = 340` beyond the main line.', ['Scout the stalled railway siding east of town', 'Mark the dark Railway Restoration Complex'], 'railway_restoration', 'Explorer', null, undefined],
  [10, 'BEYOND THE CITY', 9, 'Convoy Readiness Drill', 'Test-drive your armored compound vehicle along the cleared highway perimeter.', ['Inspect highway convoy staging', 'Confirm vehicle fuel and armor'], 'garage', 'Armoury & Tactical', null, undefined],
  [10, 'BEYOND THE CITY', 10, 'Hailing ORION-9', 'Open hailing frequency to Commander Vance at ORION-9 Complex—requesting a summit.', ['Broadcast hailing code to ORION-9 `(220, -90)`', 'Receive clearance for Day 11 summit'], 'regional_network', 'All Friends', null, undefined],

  // ================= DAY 11 (M101 - M110): ORION-9 EXPEDITION =================
  [11, 'ORION-9 EXPEDITION', 1, 'Gates of ORION-9', 'Approach the ORION-9 Expedition Complex at `(220, -90)` as guards lower the perimeter barrier.', ['Travel to ORION-9 Expedition Complex `(220, -90)`', 'Check in at the outer security gate'], 'orion9_complex', 'All Friends', null, { title: 'ORION-9 Expedition', beat: 'Floodlights sweep over three expedition trucks, an armored command SUV, and sealed hazmat bays.' }],
  [11, 'ORION-9 EXPEDITION', 2, 'Meet Commander Vance', 'Confront Boss Commander Kaelen Vance in the Briefing Room and forge a survival alliance.', ['Enter the ORION-9 Command Briefing Room', 'Speak with Commander Kaelen Vance'], 'orion9_complex', 'Saviour', null, undefined],
  [11, 'ORION-9 EXPEDITION', 3, 'Team Alpha Briefing', 'Meet the 4 specialists of Recovery Team Alpha inside full contamination suits and respirators.', ['Inspect Team Alpha (4 specialists)', 'Review Alpha’s extraction zone assignment'], 'orion9_complex', 'Explorer', null, undefined],
  [11, 'ORION-9 EXPEDITION', 4, 'Team Beta Briefing', 'Meet the 4 specialists of Containment Team Beta checking seal valves and crystal canisters.', ['Inspect Team Beta (4 specialists)', 'Verify Beta’s containment seals'], 'orion9_complex', 'Doctor', null, undefined],
  [11, 'ORION-9 EXPEDITION', 5, 'Team Gamma Briefing', 'Meet the 4 tactical specialists of Team Gamma preparing suppression munitions and drones.', ['Inspect Team Gamma (4 specialists)', 'Review Gamma’s escort protocol'], 'orion9_complex', 'Armoury & Tactical', null, undefined],
  [11, 'ORION-9 EXPEDITION', 6, 'Fleet Inspection', 'Inspect the 3 specialized ORION-9 recovery trucks and the Boss Command SUV in the Vehicle Bay.', ['Inspect all 3 ORION-9 Expedition Trucks', 'Inspect Commander Vance’s Boss Command SUV'], 'orion9_complex', 'Armoury & Tactical', null, undefined],
  [11, 'ORION-9 EXPEDITION', 7, 'Suit Prep & Decontamination', 'Cycle the Suit Prep Lockers and Decontamination Airlock for crystal-grade atmospheric exposure.', ['Check the Suit Prep & Respirator Lockers', 'Pass through the Decontamination Airlock'], 'orion9_complex', 'Doctor', null, undefined],
  [11, 'ORION-9 EXPEDITION', 8, 'Monitoring & Comms Sync', 'Link Aurelion’s radar and Global Outbreak dashboards into the ORION-9 Comms & Monitoring Center.', ['Sync telemetry in the Monitoring Center', 'Lock onto the 5 field crystal beacons'], 'orion9_complex', 'Explorer', null, undefined],
  [11, 'ORION-9 EXPEDITION', 9, 'Expedition Launch Order', 'Commander Vance orders all 3 trucks and 12 specialists into convoy formation for five-site recovery.', ['Confirm convoy launch at ORION-9 staging pad', 'Take lead reconnaissance position'], 'orion9_complex', 'All Friends', null, { title: 'Convoy Roll-Out', beat: 'Twelve specialists, three hazmat trucks, and Vance’s SUV roll onto the apocalypse highway.' }],
  [11, 'ORION-9 EXPEDITION', 10, 'Night Camp at Crater Rim', 'Establish forward expedition camp overlooking Sector 4 before recovering Crystals 1–5 at dawn.', ['Verify field camp perimeter before dawn', 'Coordinate Teams Alpha, Beta & Gamma'], 'impact_site', 'All Friends', null, undefined],

  // ================= DAY 12 (M111 - M120): FIVE RECOVERED =================
  [12, 'FIVE RECOVERED', 1, 'Site One: Crater Core Shard', 'Descend toward Sector 4 Crater with Team Alpha to seal Crystal 1 inside a lead-lined canister.', ['Reach Recovery Site 1 at Sector 4 Crater Rim', 'Secure Crystal 1 with ORION-9 containment gear'], 'impact_site', 'Explorer', null, { title: 'Crystal One', beat: 'Sapphire plasma arcs as Team Alpha lowers Crystal 1 into an armored damper sleeve.' }],
  [12, 'FIVE RECOVERED', 2, 'Site Two: Fallen Beacon', 'Track Crystal 2 to the shattered highway trench and shield ORION-9 specialists during extraction.', ['Reach Recovery Site 2 near the Highway trench', 'Protect the extraction rig and seal Crystal 2'], 'highway', 'Saviour', null, undefined],
  [12, 'FIVE RECOVERED', 3, 'Site Three: Industrial Quarry', 'Recover Crystal 3 from a superheated slag pit inside the Industrial Zone.', ['Reach Recovery Site 3 in the Industrial Zone', 'Cool and extract Crystal 3'], 'industrial_zone', 'Armoury & Tactical', null, undefined],
  [12, 'FIVE RECOVERED', 4, 'Site Four: Wilderness Ridge', 'Ascend with Team Beta to recover Crystal 4 from a glowing crystalline tree-fall in the wilderness.', ['Reach Recovery Site 4 in the Eastern Wilderness', 'Extract Crystal 4 cleanly'], 'wilderness', 'Explorer', null, undefined],
  [12, 'FIVE RECOVERED', 5, 'Site Five: Valley Waterhead', 'Use hazmat filtration to retrieve Crystal 5 before runoff contaminates the valley reservoir.', ['Reach Recovery Site 5 near the Waterhead', 'Seal Crystal 5 in its cryo-canister'], 'water_facility', 'Doctor', null, undefined],
  [12, 'FIVE RECOVERED', 6, 'Five Canisters Accounted', 'Verify Crystals 1–5 are loaded aboard the three ORION-9 trucks—while keeping Crystal 6 secret at Aurelion.', ['Inspect the 3 loaded ORION-9 trucks', 'Verify Crystals 1–5 containment pressure'], 'orion9_complex', 'Armoury & Tactical', null, undefined],
  [12, 'FIVE RECOVERED', 7, 'Escort the Five-Crystal Convoy', 'Guard the ORION-9 trucks across the eastern ridge road against sound-drawn infected swarms.', ['Escort the ORION-9 trucks east along the ridge', 'Clear roadblock threats for Commander Vance'], 'military_base', 'Saviour', null, { title: 'Five Crystals Homeward', beat: 'Every siren draws the dead—yet five containment canisters push closer to the lab.' }],
  [12, 'FIVE RECOVERED', 8, 'Approach Outpost 7 Facility', 'Arrive outside the remote Crystal Research Facility at `(974, 1)` beside Ridge 954.', ['Reach the Crystal Research Facility gate `(974, 1)`', 'Check security clearance with Vance'], 'crystal_facility', 'Explorer', null, undefined],
  [12, 'FIVE RECOVERED', 9, 'Transfer Crystals 1–5', 'Unload and lock Crystals 1, 2, 3, 4, and 5 into the facility’s five prepared chambers—Crystal 6 stays at Aurelion.', ['Deliver Crystals 1–5 to the Facility loading bay', 'Confirm Crystals 1–5 docked (Crystal 6 stays home)'], 'crystal_facility', 'Doctor', null, undefined],
  [12, 'FIVE RECOVERED', 10, 'Facility Lockdown Seal', 'Activate the remote Crystal Research Facility vault perimeter for overnight stabilization.', ['Inspect the locked outer containment doors', 'Log Day 12 transfer completion'], 'crystal_facility', 'All Friends', null, undefined],

  // ================= DAY 13 (M121 - M130): CRYSTAL RESEARCH FACILITY =================
  [13, 'CRYSTAL RESEARCH FACILITY', 1, 'Reception & Clearance', 'Step into the Crystal Research Facility’s Reception & Security Control wing at `(974, 1)`.', ['Enter Crystal Research Facility Reception', 'Log biometric clearance at Security Desk'], 'crystal_facility', 'Player', null, { title: 'Inside the Crystal Vault', beat: 'Five armored chambers hum inside the remote facility—built for six, yet holding only five.' }],
  [13, 'CRYSTAL RESEARCH FACILITY', 2, 'Director’s Office', 'Search the Director’s Office and Command Centre for Dr. Morales’s emergency stabilization formula.', ['Inspect the Facility Director’s Office', 'Access the main Facility Command Centre'], 'crystal_facility', 'Explorer', null, undefined],
  [13, 'CRYSTAL RESEARCH FACILITY', 3, 'Chamber 1: Thermal Shard', 'Enter Crystal Chamber 1 and log Crystal 1’s thermal radiation output.', ['Inspect Crystal Chamber 1', 'Record Crystal 1 thermal readings'], 'crystal_facility', 'Doctor', null, undefined],
  [13, 'CRYSTAL RESEARCH FACILITY', 4, 'Chamber 2: Kinetic Shard', 'Enter Crystal Chamber 2 and calibrate dampeners around Crystal 2.', ['Inspect Crystal Chamber 2', 'Balance kinetic dampeners on Crystal 2'], 'crystal_facility', 'Armoury & Tactical', null, undefined],
  [13, 'CRYSTAL RESEARCH FACILITY', 5, 'Chamber 3: Bio-Mutagenic Shard', 'Enter Crystal Chamber 3 as Maya studies the pathogen carrier frequency from Crystal 3.', ['Inspect Crystal Chamber 3 with Maya', 'Sample pathogen harmonic spectrum'], 'crystal_facility', 'Doctor', null, undefined],
  [13, 'CRYSTAL RESEARCH FACILITY', 6, 'Chamber 4: Atmospheric Shard', 'Enter Crystal Chamber 4 and log electromagnetic distortion patterns.', ['Inspect Crystal Chamber 4', 'Record magnetic field harmonics'], 'crystal_facility', 'Explorer', null, undefined],
  [13, 'CRYSTAL RESEARCH FACILITY', 7, 'Chamber 5: Acoustic Shard', 'Enter Crystal Chamber 5 and verify all five recovered crystals sit in sealed isolation.', ['Inspect Crystal Chamber 5', 'Confirm Chambers 1–5 active and sealed'], 'crystal_facility', 'Saviour', null, undefined],
  [13, 'CRYSTAL RESEARCH FACILITY', 8, 'Labs, Decon & Medical Wing', 'Inspect the Decontamination Wing, Testing Labs, Medical Bay, and Cryo Sample Storage.', ['Tour Decon, Medical & Biology Testing Labs', 'Verify Cryo Sample Storage integrity'], 'research_complex', 'Doctor', null, undefined],
  [13, 'CRYSTAL RESEARCH FACILITY', 9, 'Power Room & Shelter', 'Check the Facility Power Room and Emergency Shelter beneath Outpost 7.', ['Inspect the Facility Power Room', 'Check the Emergency Shelter capacity'], 'crystal_facility', 'Armoury & Tactical', null, undefined],
  [13, 'CRYSTAL RESEARCH FACILITY', 10, 'The Missing Sixth Resonance', 'Telemetry terminals show Chambers 1–5 cannot complete the cure waveform without Crystal 6.', ['Check the Sixth Resonance Diagnostic Console', 'Confirm Chamber 6 is absent—linked to Aurelion'], 'crystal_facility', 'All Friends', null, { title: 'The Missing Key', beat: 'Five crystals form an open circuit; only Crystal 6 inside Aurelion can close the loop.' }],

  // ================= DAY 14 (M131 - M140): THE SIXTH CONNECTION =================
  [14, 'THE SIXTH CONNECTION', 1, 'Vance’s Demand', 'Commander Vance learns a 6th crystal exists—convince him Aurelion’s bedrock holds it safely.', ['Confront Vance at the Facility Command console', 'Show proof Crystal 6 cannot be moved'], 'crystal_facility', 'Saviour', null, undefined],
  [14, 'THE SIXTH CONNECTION', 2, 'Build the Telemetry Bridge', 'Pair the Crystal Research Facility’s dish with Nexus Command to stream Crystal 6 live.', ['Configure remote resonance uplink at Facility', 'Verify signal lock toward Aurelion'], 'crystal_facility', 'Explorer', null, undefined],
  [14, 'THE SIXTH CONNECTION', 3, 'Return to Aurelion’s Courtyard', 'Travel back inside the Aurelion compound to examine Crystal 6’s ground-level containment ring.', ['Return to Crystal 6 at Aurelion courtyard', 'Boot the field diagnostic console'], 'aurelion_crystal_site', 'Doctor', null, { title: 'Resonance Twin', beat: 'Sapphire light rises inside Aurelion as Crystals 1–5 answer from a kilometer away.' }],
  [14, 'THE SIXTH CONNECTION', 4, 'Test Frequency Phase A', 'Run Phase-A harmonic calibration at Crystal 6 while Maya monitors cellular neutralization.', ['Run Phase-A pulse at Crystal 6', 'Monitor pathogen suppression reading'], 'aurelion_crystal_site', 'Doctor', null, undefined],
  [14, 'THE SIXTH CONNECTION', 5, 'Harmonic Surge Warning', 'Feedback sparks across the courtyard containment ring—vent excess plasma from the node.', ['Stabilize Crystal 6 containment vents', 'Prevent thermal overload inside Aurelion'], 'aurelion_crystal_site', 'Armoury & Tactical', null, undefined],
  [14, 'THE SIXTH CONNECTION', 6, 'Synchronize Five + One', 'Verify remote telemetry linking Chambers 1–5 at the Facility to Crystal 6 inside Aurelion.', ['Confirm 5+1 harmonic lock in Nexus Command', 'Archive the Cure Frequency Blueprint'], 'command_center', 'Explorer', null, undefined],
  [14, 'THE SIXTH CONNECTION', 7, 'Cure Trial on Sample', 'Maya synthesizes a prototype neutralizing mist in Aurelion’s upper lab wing.', ['Check Maya’s lab terminal inside Aurelion', 'Confirm pathogen regression in test culture'], 'apartment', 'Doctor', null, undefined],
  [14, 'THE SIXTH CONNECTION', 8, 'The Distribution Problem', 'How do you move stabilization equipment & survivors to the isolated eastern settlement? Only the dead railway reaches it.', ['Consult Chloe on eastern logistics bottlenecks', 'Chart the stalled rail spur at X = 340'], 'command_center', 'All Friends', null, undefined],
  [14, 'THE SIXTH CONNECTION', 9, 'Inspect Central Station Switches', 'Walk Oakridge Station switches to trace why eastern commuter spurs went dead.', ['Check Oakridge Station Command Console', 'Locate the dead junction feed near X = 340'], 'railway_station', 'Explorer', null, undefined],
  [14, 'THE SIXTH CONNECTION', 10, 'Target: Railway Restoration', 'Prepare heavy tools and engineers for Day 15’s expedition to the Railway Restoration Complex.', ['Stage repair supplies at Aurelion Garage', 'Mark Railway Restoration Complex `(340, 112)`'], 'aurelion_crystal_site', 'All Friends', null, undefined],

  // ================= DAY 15 (M141 - M150): DEAD RAILWAY =================
  [15, 'DEAD RAILWAY', 1, 'Reach the Dead Yard', 'Arrive at the unpowered Railway Restoration Complex at `(340, 112)` beside Track Line F1.', ['Reach Railway Restoration Complex `(340, 112)`', 'Enter the main yard perimeter'], 'railway_restoration', 'Explorer', null, { title: 'Dead Railway', beat: 'Rusting overhead wires and silent steel rails stretch from an unlit locomotive shed.' }],
  [15, 'DEAD RAILWAY', 2, 'Meet Chief Engineer Kaito', 'Locate surviving railway Chief Engineer Kaito and his track crew barricaded inside the offices.', ['Locate Engineer Offices at the yard', 'Speak with Chief Engineer Kaito & crew'], 'railway_restoration', 'Saviour', null, undefined],
  [15, 'DEAD RAILWAY', 3, 'Inspect the Train Shed', 'Enter the massive covered Train Shed and examine the dormant service locomotive.', ['Enter the covered Train Shed', 'Inspect the stalled service locomotive'], 'railway_restoration', 'Armoury & Tactical', null, undefined],
  [15, 'DEAD RAILWAY', 4, 'Maintenance Workshop Check', 'Audit gantry cranes, hydraulic jacks, and welding rigs inside the Heavy Maintenance Workshop.', ['Inspect the Maintenance Workshop bay', 'Verify hydraulic jack & welder condition'], 'railway_restoration', 'Armoury & Tactical', null, undefined],
  [15, 'DEAD RAILWAY', 5, 'Clear the Track Yard', 'Remove derailed debris and concrete blocks obstructing the Track Repair Bay spur.', ['Reach the Track Repair Bay spur', 'Clear the track obstructions'], 'railway_restoration', 'Saviour', null, undefined],
  [15, 'DEAD RAILWAY', 6, 'Clear Infected from the Siding', 'Secure the dark testing tracks so Kaito’s engineering crew can work safely.', ['Patrol the outer testing track embankment', 'Eliminate threats near the siding'], 'railway_restoration', 'Armoury & Tactical', null, undefined],
  [15, 'DEAD RAILWAY', 7, 'Survey the Parts Warehouse', 'Inventory traction motors, brake shoes, and copper busbars inside the Spare Parts Warehouse.', ['Enter the Spare Parts & Material Storage', 'Check missing electrical relay components'], 'railway_restoration', 'Explorer', null, undefined],
  [15, 'DEAD RAILWAY', 8, 'Substation Failure Assessment', 'Examine the burnt-out Electrical Substation transformers feeding the complex and switches.', ['Inspect the Electrical Substation yard', 'Log damaged high-voltage relays'], 'railway_restoration', 'Armoury & Tactical', null, undefined],
  [15, 'DEAD RAILWAY', 9, 'Signal Tower Damage Report', 'Climb to the Signal Control Tower desk and check jammed track point relays.', ['Enter the Signal Control Tower', 'Inspect the offline interlock panel'], 'railway_restoration', 'Explorer', null, undefined],
  [15, 'DEAD RAILWAY', 10, 'Parts Run Authorization', 'Receive Kaito’s engineering shopping list for restoring full rail power tomorrow.', ['Confirm Kaito’s Day 16 restoration plan', 'Secure the yard gates for nightfall'], 'railway_restoration', 'All Friends', null, undefined],

  // ================= DAY 16 (M151 - M160): POWER RESTORATION =================
  [16, 'POWER RESTORATION', 1, 'Industrial Transformer Haul', 'Recover heavy copper coils and breaker relays from the Industrial Zone for the rail yard.', ['Visit Industrial Zone power annex', 'Collect high-voltage breaker relays'], 'industrial_zone', 'Armoury & Tactical', null, undefined],
  [16, 'POWER RESTORATION', 2, 'Generator Building Ignition', 'Install fuel feeds and start the diesel turbine inside the Railway Generator Building.', ['Reach the Railway Generator Building', 'Ignite the primary yard turbine generator'], 'railway_restoration', 'Armoury & Tactical', null, { title: 'Current Restored', beat: 'Turbines roar to life across the yard as yellow hazard beacons snap on down the rails.' }],
  [16, 'POWER RESTORATION', 3, 'Electrical Substation Rewire', 'Install the recovered relays inside the Electrical Substation to energize the track feeder grid.', ['Approach the Electrical Substation panel', 'Restore 25 kV catenary & yard power'], 'railway_restoration', 'Armoury & Tactical', null, undefined],
  [16, 'POWER RESTORATION', 4, 'Signal Tower Interlock', 'Bring the Signal Control Tower online so green/yellow/red block aspects function cleanly.', ['Return to the Signal Control Tower', 'Boot the automated block signal system'], 'railway_restoration', 'Explorer', null, undefined],
  [16, 'POWER RESTORATION', 5, 'Workshop Pantograph Calibration', 'Use Maintenance Workshop diagnostics to calibrate the locomotive pantograph and brakes.', ['Return to the Heavy Maintenance Workshop', 'Complete locomotive traction calibration'], 'railway_restoration', 'Armoury & Tactical', null, undefined],
  [16, 'POWER RESTORATION', 6, 'Track Continuity Walk', 'Test the restored switch frogs linking the Train Shed spur to Main Track Line F1.', ['Inspect the Track Repair Bay switch points', 'Verify green signal lock to Main Line F1'], 'railway_restoration', 'Explorer', null, undefined],
  [16, 'POWER RESTORATION', 7, 'Engineering Crew Check', 'Confirm all railway engineers and safety wardens are cleared for live rolling trials.', ['Check in with Chief Engineer Kaito', 'Verify crew clearance along Track 1'], 'railway_restoration', 'Doctor', null, undefined],
  [16, 'POWER RESTORATION', 8, 'Testing Track Trial Run', 'Run diagnostic telemetry on the dedicated Testing Track beside the Train Shed.', ['Inspect the Testing Track telemetry post', 'Start the unmanned AI locomotive roll test'], 'railway_restoration', 'Explorer', null, undefined],
  [16, 'POWER RESTORATION', 9, 'Sync with Nexus Command', 'Link the newly energized Restoration Yard directly to Nexus Railway Command Centre.', ['Verify yard uplink inside Nexus Command', 'Confirm Line F1 & B1 corridor integrity'], 'command_center', 'All Friends', null, undefined],
  [16, 'POWER RESTORATION', 10, 'All Lights Green', 'Watch signals turn green along the electrified mainline—First Departure awaits tomorrow.', ['Observe active block signals at Oakridge Yard', 'Prepare cargo & medical crates for departure'], 'railway_restoration', 'All Friends', null, { title: 'Green Aspect', beat: 'For the first time since Day 2, every signal gantry down the valley glows steady emerald.' }],

  // ================= DAY 17 (M161 - M170): FIRST DEPARTURE =================
  [17, 'FIRST DEPARTURE', 1, 'Load Relief Cargo', 'Pack medical prophylaxis, water drums, and spare batteries onto the restored train siding.', ['Gather medical kits from parts storage', 'Load relief cargo at the Train Shed platform'], 'railway_restoration', 'Doctor', null, undefined],
  [17, 'FIRST DEPARTURE', 2, 'Final Yard Sign-Off', 'Receive final departure clearance from Chief Engineer Kaito before walking to Central Station.', ['Get Kaito’s departure clearance', 'Verify signal lock at Oakridge Yard'], 'railway_restoration', 'Saviour', null, undefined],
  [17, 'FIRST DEPARTURE', 3, 'Oakridge Platform Boarding Call', 'Hear the automated AI announcement welcoming passengers for the First Restored Eastbound Run.', ['Reach Oakridge Central Station Platform 1', 'Check the live AI departure board'], 'railway_station', 'Explorer', null, undefined],
  [17, 'FIRST DEPARTURE', 4, 'First Departure Aboard', 'Board the restored AI-driven passenger train alongside Marcus, Chloe, Maya, and Rohan.', ['Board the stopped AI passenger train', 'Take seats in the passenger or lounge coach'], 'train', 'All Friends', 'passenger', { title: 'First Departure', beat: 'Steel wheels sing cleanly down the restored rails as the Sanctuary Express rolls east.' }],
  [17, 'FIRST DEPARTURE', 5, 'Coach Welfare Check', 'Walk through the five connected compartments checking frightened civilian passengers.', ['Walk through Passenger & Dining carriages', 'Assist passengers with Dr. Maya'], 'train', 'Doctor', 'passenger', undefined],
  [17, 'FIRST DEPARTURE', 6, 'Monitor AI Cab Telemetry', 'Visit the front cab observer seat to watch the autonomous AI pilot navigate restored blocks.', ['Visit the locomotive cab observer post', 'Verify green block signal progression'], 'train', 'Armoury & Tactical', 'passenger', undefined],
  [17, 'FIRST DEPARTURE', 7, 'Pass the Restoration Complex', 'Watch Kaito’s lit Train Shed and Substation salute the passing express along Track F1.', ['Observe the lit Restoration Yard from the train', 'Record corridor clearance with Chloe'], 'train', 'Explorer', 'passenger', undefined],
  [17, 'FIRST DEPARTURE', 8, 'Eastern Terminal Arrival', 'Disembark safely at the eastern arrival station closest to the outer valley settlement.', ['Remain aboard until the eastern stop', 'Disembark onto the eastern platform'], 'arrival_point', 'Saviour', null, undefined],
  [17, 'FIRST DEPARTURE', 9, 'Unload Relief Convoy', 'Transfer rail relief crates onto ORION-9 and sanctuary vehicles waiting at the siding.', ['Verify unloaded relief supplies', 'Form the eastern relief escort'], 'arrival_point', 'Armoury & Tactical', null, undefined],
  [17, 'FIRST DEPARTURE', 10, 'Horizon Signals Ahead', 'Pick up urgent flare smoke rising from the Lost Settlement east of the ridge.', ['Spot distress flares near `(1120, 80)`', 'March toward the Lost Settlement at dawn'], 'settlement', 'All Friends', null, undefined],

  // ================= DAY 18 (M171 - M180): THE LOST SETTLEMENT =================
  [18, 'THE LOST SETTLEMENT', 1, 'Gates of the Lost Settlement', 'Arrive at the besieged Survivor Settlement `(1120, 80)` with rail-delivered aid.', ['Reach the Lost Settlement outer barricade', 'Hail the settlement watch commander'], 'settlement', 'Saviour', null, { title: 'The Lost Settlement', beat: 'Smoke curls over timber palisades at 1120 East—dozens of survivors clinging to hope.' }],
  [18, 'THE LOST SETTLEMENT', 2, 'Breach the East Approach', 'Clear infected pinning down the settlement’s eastern water gate.', ['Clear infected blocking the settlement gate', 'Escort outer sentries inside'], 'settlement', 'Armoury & Tactical', null, undefined],
  [18, 'THE LOST SETTLEMENT', 3, 'Administer Crystal Prophylaxis', 'Maya distributes Crystal-6-stabilized serum and first-aid packs to feverish settlers.', ['Set up triage with Maya at the settlement', 'Treat the sick settlers'], 'settlement', 'Doctor', null, undefined],
  [18, 'THE LOST SETTLEMENT', 4, 'Restart Settlement Pump', 'Repair the settlement’s solar water cistern and battery bank.', ['Inspect the settlement water cistern', 'Restore clean water & power'], 'settlement', 'Saviour', null, undefined],
  [18, 'THE LOST SETTLEMENT', 5, 'Scout the Valley Perimeter', 'Chloe maps a safe shuttle road connecting the settlement to the eastern rail terminal.', ['Sweep the settlement northern fence', 'Confirm the rail shuttle corridor'], 'settlement', 'Explorer', null, undefined],
  [18, 'THE LOST SETTLEMENT', 6, 'Deliver ORION-9 Aid', 'Coordinate an ORION-9 supply drop with Team Beta to fortify the settlement walls.', ['Meet Team Beta courier at the yard', 'Deploy reinforced barricade supplies'], 'settlement', 'Armoury & Tactical', null, undefined],
  [18, 'THE LOST SETTLEMENT', 7, 'Regional Radio Link', 'Bring the Lost Settlement online on the Oakridge Emergency Radio & Global Media dashboard.', ['Tune the settlement radio transceiver', 'Broadcast survivor roll-call to Oakridge'], 'radio_station', 'Explorer', null, undefined],
  [18, 'THE LOST SETTLEMENT', 8, 'Connect All Four Hubs', 'Confirm Aurelion, ORION-9, Crystal Research Facility, and the Settlement form a unified lifeline.', ['Check the regional lifeline link map', 'Confirm convoy & train schedules'], 'regional_network', 'All Friends', null, undefined],
  [18, 'THE LOST SETTLEMENT', 9, 'Crimson Eclipse Warning', 'Discovery Science forecasts a catastrophic Blood Moon resonance surge before midnight tomorrow.', ['Review weather & Blood Moon alert', 'Prepare to return to Oakridge & Aurelion'], 'settlement', 'Doctor', null, undefined],
  [18, 'THE LOST SETTLEMENT', 10, 'Express Return to Aurelion', 'Take the restored lifeline route home to brace for the Long Night.', ['Depart back toward Aurelion Estate', 'Alert Marcus and Rohan for full defense'], 'sanctuary', 'All Friends', null, undefined],

  // ================= DAY 19 (M181 - M190): THE LONG NIGHT =================
  [19, 'THE LONG NIGHT', 1, 'Blood Moon Rising', 'A crimson moon rises early as seismic pulses from Crystals 1–6 draw every horde in the basin.', ['Inspect sky telemetry from Aurelion roof/courtyard', 'Sound Battle Stations across the compound'], 'sanctuary', 'All Friends', null, { title: 'The Long Night', beat: 'Crimson moonlight floods the valley as thousands of infected surge toward the harmonic beacons.' }],
  [19, 'THE LONG NIGHT', 2, 'Guard the Sixth Crystal', 'Hold the ground-level containment ring around Crystal 6 inside Aurelion’s east courtyard.', ['Station defenders beside Crystal 6', 'Keep the containment ring powered'], 'aurelion_crystal_site', 'Armoury & Tactical', null, undefined],
  [19, 'THE LONG NIGHT', 3, 'Reload Compound Turrets', 'Check turret ammunition and structural integrity across all 20 Aurelion perimeter towers.', ['Open Security Command Center', 'Confirm all 20 turrets supplied & tracking'], 'apartment', 'Armoury & Tactical', null, undefined],
  [19, 'THE LONG NIGHT', 4, 'Defend Gates 1 through 5', 'Repel infected waves battering the motorized south gate and northern vehicle gates.', ['Patrol South Gate 1 & Vehicle Gates 4–5', 'Hold the compound wall line'], 'sanctuary', 'Saviour', null, undefined],
  [19, 'THE LONG NIGHT', 5, 'Facility Chambers Under Pressure', 'Respond to Vance’s distress call—stabilize Chambers 1–5 at the Crystal Research Facility.', ['Check Crystal Research Facility chamber locks', 'Cool overheated containment relays'], 'crystal_facility', 'Doctor', null, undefined],
  [19, 'THE LONG NIGHT', 6, 'ORION-9 Rearguard', 'Back up ORION-9 Teams Alpha, Beta & Gamma holding the ridge pass between bases.', ['Check ORION-9 forward perimeter line', 'Coordinate fire support with Team Gamma'], 'orion9_complex', 'Armoury & Tactical', null, undefined],
  [19, 'THE LONG NIGHT', 7, 'Railway Corridor Signal Lock', 'Keep the Railway Restoration Complex generators running through the storm blackout.', ['Verify Railway Generator Building online', 'Maintain green emergency evacuation tracks'], 'railway_restoration', 'Explorer', null, undefined],
  [19, 'THE LONG NIGHT', 8, 'Triage in the Bunker', 'Assist Dr. Maya treating exhausted defenders and settlers inside Shelter 09 & Clinic.', ['Check Shelter 09 medical cabinet & bunks', 'Distribute rations and bandages'], 'apartment', 'Doctor', null, undefined],
  [19, 'THE LONG NIGHT', 9, 'The Five Together', 'Stand shoulder to shoulder with Marcus, Chloe, Maya, and Rohan through the darkest hour.', ['Speak with Marcus, Chloe, Maya, and Rohan', 'Hold through the midnight crest'], 'sanctuary', 'All Friends', null, { title: 'Hold Until Light', beat: 'Five friends who began with coffee in a peaceful town now anchor the fate of humanity.' }],
  [19, 'THE LONG NIGHT', 10, 'First Pale Dawn', 'The Blood Moon fades—every compound, lab, and rail hub still stands as morning breaks.', ['Verify outer perimeter clear at dawn', 'Gather everyone for the final harmonic activation'], 'sanctuary', 'All Friends', null, undefined],

  // ================= DAY 20 (M191 - M200): REBIRTH =================
  [20, 'REBIRTH', 1, 'The Final Dawn Assembly', 'Assemble the four friends, Commander Vance, and Chief Engineer Kaito for Day 20.', ['Meet your friends in Aurelion courtyard', 'Review final resonance launch readiness'], 'sanctuary', 'All Friends', null, { title: 'Dawn of Rebirth', beat: 'Twenty days of fire, loss, and defiance end where hope can finally bloom.' }],
  [20, 'REBIRTH', 2, 'Charge Chambers 1–5', 'Lock Crystals 1–5 into synchronous harmonic output inside the remote Crystal Research Facility.', ['Visit Crystal Research Facility Command', 'Initiate synchronized Crystal 1–5 charge'], 'crystal_facility', 'Doctor', null, undefined],
  [20, 'REBIRTH', 3, 'Prepare Crystal 6 Key', 'Return inside Aurelion’s courtyard and unlock the master harmonic key on Crystal 6.', ['Return to Crystal 6 inside Aurelion', 'Arm the ground-level harmonic key'], 'aurelion_crystal_site', 'Explorer', null, undefined],
  [20, 'REBIRTH', 4, 'Media Broadcast Amplification', 'Use Oakridge Media Tower & Nexus antennas to carry the harmonic counter-wave basin-wide.', ['Activate the Media Tower broadcast relay', 'Confirm all six Oakridge channels carry the tone'], 'radio_station', 'Explorer', null, undefined],
  [20, 'REBIRTH', 5, 'Railborne Cure Dispatch', 'Dispatch restored AI express trains loaded with medical prophylaxis toward distant settlements.', ['Verify First Express dispatch at Oakridge Station', 'Confirm green rail network worldwide'], 'railway_station', 'Saviour', null, undefined],
  [20, 'REBIRTH', 6, 'ORION-9 Perimeter Shield', 'Coordinate Vance’s 12 specialists and 3 trucks to hold the crater rim during pulse ignition.', ['Verify ORION-9 perimeter hold at Sector 4', 'Clear any remaining feral packs'], 'orion9_complex', 'Armoury & Tactical', null, undefined],
  [20, 'REBIRTH', 7, 'Final Alignment Check', 'Inspect the twin resonance telemetry inside Nexus Command—all six crystals aligned at 100%.', ['Verify 6/6 resonance lock in Nexus Command', 'Prepare for humanity’s defining choice'], 'command_center', 'Doctor', null, undefined],
  [20, 'REBIRTH', 8, 'Choose Humanity’s Future', 'Choose how the reborn coalition guides civilization forward in the Chronicle Ending panel.', ['Review the three Rebirth paths in Journal [J]', 'Confirm humanity’s future directive'], 'regional_network', 'All Friends', null, undefined],
  [20, 'REBIRTH', 9, 'The Rebirth Pulse', 'Trigger the unified resonance pulse from Crystal 6 inside Aurelion—cleansing the valley.', ['Ignite the Crystal 6 Rebirth Pulse inside Aurelion', 'Watch the sapphire shockwave sweep the sky'], 'aurelion_crystal_site', 'All Friends', null, { title: 'The Rebirth Pulse', beat: 'Sapphire light rises from Aurelion to join five distant spires—the storm breaks forever.' }],
  [20, 'REBIRTH', 10, 'Last Sanctuary: Rebirth', 'Celebrate humanity’s survival and unlock permanent Reborn Free Exploration across the open world.', ['Witness the Rebirth Finale with your friends', 'Continue exploring your living reborn world'], 'sanctuary', 'All Friends', null, { title: 'LAST SANCTUARY: REBIRTH', beat: 'Completed missions and structures remain yours forever—the world has been reborn.' }],
];

export const LAST_SANCTUARY_CAMPAIGN: CampaignEvent[] = RAW_MISSIONS.map((tuple, index) => {
  const [day, dayTitle, event, title, summary, objectives, location, friendFocus, railwayPlayerRole, cinematic] = tuple;
  const mission = index + 1;
  const id = `LS_D${day}_${event.toString().padStart(2, '0')}`;
  const prevId = index > 0 ? `LS_D${RAW_MISSIONS[index - 1][0]}_${RAW_MISSIONS[index - 1][2].toString().padStart(2, '0')}` : null;
  return {
    id,
    day,
    dayTitle,
    event,
    mission,
    title,
    summary,
    objectives,
    location,
    railwayPlayerRole,
    railwayControl: railwayPlayerRole ? 'AI-only' : null,
    unlocksAfter: prevId,
    friendFocus,
    ...(cinematic ? { cinematic } : {}),
  };
});

export function validateCampaign(): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (let idx = 0; idx < LAST_SANCTUARY_CAMPAIGN.length; idx++) {
    const event = LAST_SANCTUARY_CAMPAIGN[idx];
    if (ids.has(event.id)) errors.push(`Duplicate mission id: ${event.id}`);
    ids.add(event.id);
    if (event.mission !== idx + 1) errors.push(`Non-sequential mission number at ${event.id}: ${event.mission}`);
    if (!event.objectives.length) errors.push(`Mission has no objectives: ${event.id}`);
    if (event.day < 1 || event.day > CAMPAIGN_DAY_COUNT) errors.push(`Invalid day: ${event.id}`);
  }
  if (LAST_SANCTUARY_CAMPAIGN.length !== CAMPAIGN_EVENT_COUNT) {
    errors.push(`Expected ${CAMPAIGN_EVENT_COUNT} missions, found ${LAST_SANCTUARY_CAMPAIGN.length}`);
  }
  for (let day = 1; day <= CAMPAIGN_DAY_COUNT; day++) {
    const count = LAST_SANCTUARY_CAMPAIGN.filter((event) => event.day === day).length;
    if (count !== CAMPAIGN_EVENTS_PER_DAY) {
      errors.push(`Day ${day} has ${count} missions (expected ${CAMPAIGN_EVENTS_PER_DAY})`);
    }
  }
  return errors;
}
