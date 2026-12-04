/**
 * Colombian overtime and night/Sunday/holiday surcharges with the rules in force on each date
 * (Ley 2101 de 2021, Ley 2466 de 2025). Same rules as the Java library recargos-colombia.
 * Times are Colombian local time written as "YYYY-MM-DDTHH:mm".
 */
import { formatDate, isHoliday, parseDate } from "./holidays.js";

export const FIRST_SUPPORTED_DATE = "2023-01-01";
export const NIGHT_SURCHARGE = 0.35;
export const DAY_OVERTIME_SURCHARGE = 0.25;
export const NIGHT_OVERTIME_SURCHARGE = 0.75;
const NIGHT_END_MINUTE = 6 * 60;

export interface LaborRules {
  date: string;
  maxWeeklyHours: number;
  monthlyHoursDivisor: number;
  nightStart: string;
  nightEnd: string;
  sundayHolidaySurcharge: number;
}

export function laborRules(date: string): LaborRules {
  parseDate(date);
  if (date < FIRST_SUPPORTED_DATE) throw new Error(`Dates before ${FIRST_SUPPORTED_DATE} are not supported`);
  const weekly =
    date < "2023-07-15" ? 48 : date < "2024-07-15" ? 47 : date < "2025-07-15" ? 46 : date < "2026-07-15" ? 44 : 42;
  const nightStart = date < "2025-12-25" ? "21:00" : "19:00";
  const sunday = date < "2025-07-01" ? 0.75 : date < "2026-07-01" ? 0.8 : date < "2027-07-01" ? 0.9 : 1.0;
  return {
    date,
    maxWeeklyHours: weekly,
    monthlyHoursDivisor: weekly * 5,
    nightStart,
    nightEnd: "06:00",
    sundayHolidaySurcharge: sunday,
  };
}

export type HourType =
  | "ORDINARY_DAY"
  | "ORDINARY_NIGHT"
  | "SUNDAY_HOLIDAY_DAY"
  | "SUNDAY_HOLIDAY_NIGHT"
  | "OVERTIME_DAY"
  | "OVERTIME_NIGHT"
  | "OVERTIME_SUNDAY_HOLIDAY_DAY"
  | "OVERTIME_SUNDAY_HOLIDAY_NIGHT";

export function hourType(night: boolean, sunday: boolean, overtime: boolean): HourType {
  if (overtime) {
    if (sunday) return night ? "OVERTIME_SUNDAY_HOLIDAY_NIGHT" : "OVERTIME_SUNDAY_HOLIDAY_DAY";
    return night ? "OVERTIME_NIGHT" : "OVERTIME_DAY";
  }
  if (sunday) return night ? "SUNDAY_HOLIDAY_NIGHT" : "SUNDAY_HOLIDAY_DAY";
  return night ? "ORDINARY_NIGHT" : "ORDINARY_DAY";
}

export function surcharge(type: HourType, rules: LaborRules): number {
  const overtime = type.startsWith("OVERTIME");
  const night = type.endsWith("NIGHT");
  const sunday = type.includes("SUNDAY");
  const base = overtime ? (night ? NIGHT_OVERTIME_SURCHARGE : DAY_OVERTIME_SURCHARGE) : night ? NIGHT_SURCHARGE : 0;
  return round4(sunday ? base + rules.sundayHolidaySurcharge : base);
}

function round4(x: number): number {
  return Math.round(x * 10_000) / 10_000;
}

export interface WorkPeriod {
  start: string;
  end: string;
}

export interface Segment {
  start: string;
  end: string;
  type: HourType;
  hours: number;
}

/** Minutes since epoch for a local "YYYY-MM-DDTHH:mm" (treated as UTC; Colombia has no DST). */
function toMinutes(text: string): number {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(text);
  if (!match) throw new Error(`Invalid date-time "${text}", expected YYYY-MM-DDTHH:mm`);
  const day = parseDate(match[1] as string).getTime() / 60_000;
  const h = Number(match[2]);
  const m = Number(match[3]);
  if (h > 23 || m > 59) throw new Error(`Invalid time in "${text}"`);
  return day + h * 60 + m;
}

function fromMinutes(minutes: number): string {
  return new Date(minutes * 60_000).toISOString().slice(0, 16);
}

function dateOf(minutes: number): string {
  return formatDate(new Date(Math.floor(minutes / 1440) * 1440 * 60_000));
}

function minuteOfDay(minutes: number): number {
  return ((minutes % 1440) + 1440) % 1440;
}

function parseHm(hm: string): number {
  const [h, m] = hm.split(":");
  return Number(h) * 60 + Number(m);
}

/**
 * Splits periods into segments by night/day, Sunday-or-holiday and ordinary/overtime.
 * `ordinaryHours` of work (chronologically) are ordinary; the rest is overtime.
 */
export function classifyShift(
  periods: WorkPeriod[],
  ordinaryHours: number,
  holiday: (date: string) => boolean = isHoliday,
): Segment[] {
  if (ordinaryHours < 0) throw new Error("ordinaryHours must not be negative");
  const ranges = periods
    .map((p) => ({ from: toMinutes(p.start), to: toMinutes(p.end) }))
    .sort((a, b) => a.from - b.from);
  for (const r of ranges) if (r.to <= r.from) throw new Error("end must be after start");
  for (let i = 1; i < ranges.length; i++) {
    if ((ranges[i] as { from: number }).from < (ranges[i - 1] as { to: number }).to) {
      throw new Error("Work periods overlap");
    }
  }
  let ordinaryLeft = Math.round(ordinaryHours * 60);
  const segments: Segment[] = [];
  const push = (from: number, to: number, night: boolean, sunday: boolean, overtime: boolean) =>
    segments.push({
      start: fromMinutes(from),
      end: fromMinutes(to),
      type: hourType(night, sunday, overtime),
      hours: (to - from) / 60,
    });

  for (const { from, to } of ranges) {
    const cuts = new Set<number>([from, to]);
    for (let day = Math.floor(from / 1440); day <= Math.floor(to / 1440); day++) {
      const rules = laborRules(dateOf(day * 1440));
      for (const point of [day * 1440, day * 1440 + NIGHT_END_MINUTE, day * 1440 + parseHm(rules.nightStart)]) {
        if (point > from && point < to) cuts.add(point);
      }
    }
    const sorted = [...cuts].sort((a, b) => a - b);
    for (let i = 0; i + 1 < sorted.length; i++) {
      const a = sorted[i] as number;
      const b = sorted[i + 1] as number;
      const date = dateOf(a);
      const rules = laborRules(date);
      const mod = minuteOfDay(a);
      const night = mod >= parseHm(rules.nightStart) || mod < NIGHT_END_MINUTE;
      const weekday = new Date(a * 60_000).getUTCDay();
      const sunday = weekday === 0 || holiday(date);
      const length = b - a;
      if (ordinaryLeft >= length) {
        push(a, b, night, sunday, false);
        ordinaryLeft -= length;
      } else if (ordinaryLeft === 0) {
        push(a, b, night, sunday, true);
      } else {
        push(a, a + ordinaryLeft, night, sunday, false);
        push(a + ordinaryLeft, b, night, sunday, true);
        ordinaryLeft = 0;
      }
    }
  }
  return segments;
}

export interface ShiftPay {
  hoursByType: Partial<Record<HourType, number>>;
  surchargeOnOrdinaryHours: number;
  overtimePay: number;
  additionalPay: number;
  valueOfAllHours: number;
}

/** Ordinary hours add only their surcharge; overtime is paid in full (1 + surcharge). */
export function payShift(segments: Segment[], monthlySalary: number): ShiftPay {
  if (monthlySalary < 0) throw new Error("monthlySalary must not be negative");
  const hoursByType: Partial<Record<HourType, number>> = {};
  let surcharges = 0;
  let overtime = 0;
  let all = 0;
  for (const s of segments) {
    const rules = laborRules(s.start.slice(0, 10));
    const rate = monthlySalary / rules.monthlyHoursDivisor;
    const pct = surcharge(s.type, rules);
    const base = rate * s.hours;
    hoursByType[s.type] = (hoursByType[s.type] ?? 0) + s.hours;
    all += base * (1 + pct);
    if (s.type.startsWith("OVERTIME")) overtime += base * (1 + pct);
    else surcharges += base * pct;
  }
  return {
    hoursByType,
    surchargeOnOrdinaryHours: cents(surcharges),
    overtimePay: cents(overtime),
    additionalPay: cents(surcharges + overtime),
    valueOfAllHours: cents(all),
  };
}

function cents(x: number): number {
  return Math.round((x + Number.EPSILON) * 100) / 100;
}

/** Monthly minimum wage (SMMLV) of the years already decreed. */
export const MINIMUM_WAGE: Record<number, number> = {
  2023: 1_160_000,
  2024: 1_300_000,
  2025: 1_423_500,
  2026: 1_750_905,
};
