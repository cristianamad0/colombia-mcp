/**
 * Public holidays of Colombia (Ley 51 de 1983 "Ley Emiliani" and Ley 2578 de 2026) and business
 * days. Same rules as the Java library festivos-colombia.
 */

export type HolidayRule = "FIXED" | "NEXT_MONDAY" | "EASTER" | "EASTER_NEXT_MONDAY";

export interface Holiday {
  /** Day off, ISO date (YYYY-MM-DD). */
  date: string;
  /** Name in Spanish. */
  name: string;
  /** Date of the celebration; differs from `date` when moved to Monday. */
  celebrationDate: string;
  rule: HolidayRule;
  moved: boolean;
}

export const MIN_YEAR = 1984;
export const MAX_YEAR = 9999;
const CHIQUINQUIRA_SINCE = 2026;

const cache = new Map<number, Holiday[]>();

/** Parses YYYY-MM-DD into a UTC date at midnight. */
export function parseDate(text: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) {
    throw new Error(`Invalid date "${text}", expected YYYY-MM-DD`);
  }
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (formatDate(date) !== text) {
    throw new Error(`Invalid date "${text}"`);
  }
  return date;
}

/** Formats a UTC date as YYYY-MM-DD. */
export function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

function toMonday(date: Date): Date {
  const dow = date.getUTCDay(); // 0 Sunday … 6 Saturday
  const shift = (8 - dow) % 7; // Monday stays
  return addDays(date, shift);
}

/** Easter Sunday (anonymous Gregorian algorithm). */
export function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

function checkYear(year: number): void {
  if (!Number.isInteger(year) || year < MIN_YEAR || year > MAX_YEAR) {
    throw new Error(`Year must be an integer between ${MIN_YEAR} and ${MAX_YEAR}`);
  }
}

/** All holidays of a year, in date order (two may share a date). */
export function holidaysOf(year: number): Holiday[] {
  checkYear(year);
  const cached = cache.get(year);
  if (cached) {
    return cached;
  }
  const list: Holiday[] = [];
  const add = (date: Date, name: string, celebration: Date, rule: HolidayRule) =>
    list.push({
      date: formatDate(date),
      name,
      celebrationDate: formatDate(celebration),
      rule,
      moved: date.getTime() !== celebration.getTime(),
    });
  const fixed = (month: number, day: number, name: string) => {
    const d = new Date(Date.UTC(year, month - 1, day));
    add(d, name, d, "FIXED");
  };
  const nextMonday = (month: number, day: number, name: string) => {
    const d = new Date(Date.UTC(year, month - 1, day));
    add(toMonday(d), name, d, "NEXT_MONDAY");
  };
  const easter = easterSunday(year);
  const easterBased = (offset: number, name: string, moved: boolean) => {
    const d = addDays(easter, offset);
    add(moved ? toMonday(d) : d, name, d, moved ? "EASTER_NEXT_MONDAY" : "EASTER");
  };

  fixed(1, 1, "Año Nuevo");
  nextMonday(1, 6, "Día de los Reyes Magos");
  nextMonday(3, 19, "Día de San José");
  easterBased(-3, "Jueves Santo", false);
  easterBased(-2, "Viernes Santo", false);
  easterBased(39, "Ascensión del Señor", true);
  easterBased(60, "Corpus Christi", true);
  easterBased(68, "Sagrado Corazón de Jesús", true);
  fixed(5, 1, "Día del Trabajo");
  nextMonday(6, 29, "San Pedro y San Pablo");
  if (year >= CHIQUINQUIRA_SINCE) {
    nextMonday(7, 9, "Nuestra Señora del Rosario de Chiquinquirá");
  }
  fixed(7, 20, "Día de la Independencia");
  fixed(8, 7, "Batalla de Boyacá");
  nextMonday(8, 15, "Asunción de la Virgen");
  nextMonday(10, 12, "Día de la Raza");
  nextMonday(11, 1, "Día de Todos los Santos");
  nextMonday(11, 11, "Independencia de Cartagena");
  fixed(12, 8, "Día de la Inmaculada Concepción");
  fixed(12, 25, "Navidad");

  list.sort((x, y) => (x.date === y.date ? x.name.localeCompare(y.name) : x.date < y.date ? -1 : 1));
  cache.set(year, list);
  return list;
}

/** Holidays on a date (usually zero or one). */
export function holidaysOn(date: string): Holiday[] {
  const d = parseDate(date);
  return holidaysOf(d.getUTCFullYear()).filter((h) => h.date === date);
}

export function isHoliday(date: string): boolean {
  return holidaysOn(date).length > 0;
}

/** Next holidays on or after a date, crossing into following years. */
export function upcomingHolidays(from: string, count: number): Holiday[] {
  const start = parseDate(from);
  const result: Holiday[] = [];
  for (let year = start.getUTCFullYear(); year <= MAX_YEAR && result.length < count; year++) {
    for (const h of holidaysOf(year)) {
      if (h.date >= from && result.length < count) {
        result.push(h);
      }
    }
  }
  return result;
}

/** Monday to Friday and not a holiday, unless `nonWorkingDays` (0 = Sunday … 6 = Saturday) says otherwise. */
export function isBusinessDay(date: string, nonWorkingDays: number[] = [0, 6]): boolean {
  const d = parseDate(date);
  return !nonWorkingDays.includes(d.getUTCDay()) && !isHoliday(date);
}

/** Adds business days; the start date is not counted; negative goes back. */
export function addBusinessDays(date: string, days: number, nonWorkingDays: number[] = [0, 6]): string {
  if (!Number.isInteger(days)) {
    throw new Error("days must be an integer");
  }
  if (new Set(nonWorkingDays).size >= 7) {
    throw new Error("nonWorkingDays must leave at least one working weekday");
  }
  const step = days >= 0 ? 1 : -1;
  let remaining = Math.abs(days);
  let current = parseDate(date);
  while (remaining > 0) {
    current = addDays(current, step);
    if (isBusinessDay(formatDate(current), nonWorkingDays)) {
      remaining--;
    }
  }
  return formatDate(current);
}

/** Business days from `start` (included) to `end` (excluded); negative if end is before start. */
export function businessDaysBetween(start: string, end: string): number {
  if (end < start) {
    return -businessDaysBetween(end, start);
  }
  let count = 0;
  for (let d = parseDate(start); formatDate(d) < end; d = addDays(d, 1)) {
    if (isBusinessDay(formatDate(d))) {
      count++;
    }
  }
  return count;
}
