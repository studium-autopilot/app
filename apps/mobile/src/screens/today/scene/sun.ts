/** Where the sun and the moon stand over Tübingen: enough astronomy to light a picture (within about a degree). */

const LATITUDE = 48.52;
const LONGITUDE = 9.06;
const DAY_MS = 86_400_000;
/** 1 January 2000, 12:00 UTC, in days since 1970. */
const J2000 = 10957.5;
/** A new moon: 6 January 2000, 18:14 UTC. */
const NEW_MOON = 10962.76;
const MOON_MONTH = 29.530588;

const rad = (degrees: number) => (degrees * Math.PI) / 180;
const deg = (radians: number) => (radians * 180) / Math.PI;
const turn = (value: number, whole: number) => ((value % whole) + whole) % whole;

export interface Sun {
  /** Degrees above the horizon. */
  altitude: number;
  /** Before its highest point of the day. */
  rising: boolean;
  /** Degrees it has turned past its highest point, −180 to 180. */
  hourAngle: number;
}

/** The sun at an instant (`ms` since 1970, UTC). */
export function sunAt(ms: number): Sun {
  const days = ms / DAY_MS - J2000;
  const anomaly = rad(357.529 + 0.98560028 * days);
  const mean = 280.459 + 0.98564736 * days;
  const longitude = rad(mean + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly));
  const tilt = rad(23.439);
  const declination = Math.asin(Math.sin(tilt) * Math.sin(longitude));
  const ascension = deg(Math.atan2(Math.cos(tilt) * Math.sin(longitude), Math.cos(longitude)));
  const sidereal = 280.46062 + 360.98564737 * days + LONGITUDE;
  const hourAngle = turn(sidereal - ascension + 180, 360) - 180;
  const height =
    Math.sin(rad(LATITUDE)) * Math.sin(declination) +
    Math.cos(rad(LATITUDE)) * Math.cos(declination) * Math.cos(rad(hourAngle));
  return { altitude: deg(Math.asin(height)), rising: hourAngle < 0, hourAngle };
}

/** The moon's age as a share of its month: 0 new, 0.25 first quarter (lit on the right), 0.5 full. */
export function moonPhase(ms: number): number {
  return turn(ms / DAY_MS - NEW_MOON, MOON_MONTH) / MOON_MONTH;
}
