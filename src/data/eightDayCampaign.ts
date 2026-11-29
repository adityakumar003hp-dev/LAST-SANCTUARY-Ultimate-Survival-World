/**
 * Compatibility bridge for older imports. The canonical campaign is the
 * 20-day / 200-mission LAST SANCTUARY: REBIRTH catalogue.
 */
import {
  LAST_SANCTUARY_CAMPAIGN,
  CAMPAIGN_DAY_COUNT,
  CAMPAIGN_EVENTS_PER_DAY,
  CAMPAIGN_EVENT_COUNT,
  validateCampaign,
  type CampaignLocation,
} from './lastSanctuaryCampaign';

export type EightDayLocation = CampaignLocation;
export type EightDayMission = {
  id: string;
  day: number;
  title: string;
  summary: string;
  objectives: string[];
  location: EightDayLocation;
  railwayRequired: boolean;
  unlockAfter?: string;
};

export const TWELVE_DAY_CAMPAIGN_TITLE = 'LAST SANCTUARY: REBIRTH';
export const TWELVE_DAY_CAMPAIGN_TAGLINE = 'Twenty days to rebuild humanity. Infinite exploration beyond Mission 200.';
export const TWELVE_DAY_CAMPAIGN: EightDayMission[] = LAST_SANCTUARY_CAMPAIGN.map((event) => ({
  id: event.id,
  day: event.day,
  title: event.title,
  summary: event.summary,
  objectives: event.objectives,
  location: event.location,
  railwayRequired: event.railwayControl === 'AI-only',
  unlockAfter: event.unlocksAfter ?? undefined,
}));
export const TWELVE_DAY_CAMPAIGN_TOTAL_DAYS = CAMPAIGN_DAY_COUNT;
export const TWELVE_DAY_CAMPAIGN_MISSIONS_PER_DAY = CAMPAIGN_EVENTS_PER_DAY;
export const TWELVE_DAY_CAMPAIGN_TOTAL_MISSIONS = CAMPAIGN_EVENT_COUNT;

/** Legacy export names remain available to avoid breaking older integrations. */
export const TEN_DAY_CAMPAIGN_TITLE = TWELVE_DAY_CAMPAIGN_TITLE;
export const TEN_DAY_CAMPAIGN_TAGLINE = TWELVE_DAY_CAMPAIGN_TAGLINE;
export const TEN_DAY_CAMPAIGN = TWELVE_DAY_CAMPAIGN;
export const TEN_DAY_CAMPAIGN_TOTAL_DAYS = TWELVE_DAY_CAMPAIGN_TOTAL_DAYS;
export const TEN_DAY_CAMPAIGN_MISSIONS_PER_DAY = TWELVE_DAY_CAMPAIGN_MISSIONS_PER_DAY;
export const TEN_DAY_CAMPAIGN_TOTAL_MISSIONS = TWELVE_DAY_CAMPAIGN_TOTAL_MISSIONS;
export const EIGHT_DAY_CAMPAIGN_TITLE = TWELVE_DAY_CAMPAIGN_TITLE;
export const EIGHT_DAY_CAMPAIGN_TAGLINE = TWELVE_DAY_CAMPAIGN_TAGLINE;
export const EIGHT_DAY_CAMPAIGN = TWELVE_DAY_CAMPAIGN;
export const EIGHT_DAY_CAMPAIGN_TOTAL_DAYS = TWELVE_DAY_CAMPAIGN_TOTAL_DAYS;
export const EIGHT_DAY_CAMPAIGN_MISSIONS_PER_DAY = TWELVE_DAY_CAMPAIGN_MISSIONS_PER_DAY;
export const EIGHT_DAY_CAMPAIGN_TOTAL_MISSIONS = TWELVE_DAY_CAMPAIGN_TOTAL_MISSIONS;

export const validateTwelveDayCampaign = validateCampaign;
export const validateEightDayCampaign = validateCampaign;
