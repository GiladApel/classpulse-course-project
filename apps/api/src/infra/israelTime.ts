const TZ = 'Asia/Jerusalem';
const date = new Intl.DateTimeFormat('en-CA', { timeZone: TZ });
const time = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });

/** The calendar day where the class is, as YYYY-MM-DD; the server's own clock runs in UTC. */
export const dayOf = (at: Date): string => date.format(at);

/** The day `n` calendar days after `day`; also right when the clock changes and a day has 23 or 25 hours. */
export const addDays = (day: string, n: number): string => {
  const at = new Date(`${day}T00:00:00Z`);
  at.setUTCDate(at.getUTCDate() + n);
  return at.toISOString().slice(0, 10);
};

/** Weekday (0 = Sunday) and minutes since midnight where the class is. */
export function weekTime(at: Date): { weekday: number; minutes: number } {
  const [hours, minutes] = time.format(at).split(':').map(Number);
  return { weekday: new Date(`${dayOf(at)}T12:00:00Z`).getUTCDay(), minutes: (hours % 24) * 60 + minutes };
}
