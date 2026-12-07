/**
 * Colombian social benefits ("prestaciones sociales") and final settlement ("liquidación"). Same
 * rules and rounding as the Java library prestaciones-colombia: 30-day months, exact arithmetic
 * and one rounding to whole pesos (half up) per item.
 */
import { parseDate } from "./holidays.js";
import { WAGES, wageParameters, type WageParameters } from "./wages.js";

/* ---------- exact money ---------- */

/** Parses an amount with at most two decimals into cents. */
export function toCents(value: string | number, name = "amount"): bigint {
  const text = typeof value === "number" ? String(value) : value.trim();
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) {
    throw new Error(`${name} must be a non-negative amount with at most two decimals: "${text}"`);
  }
  return BigInt(match[1]!) * 100n + BigInt((match[2] ?? "").padEnd(2, "0") || "0");
}

/** numerator / denominator rounded half up, for non-negative values. */
function roundDiv(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

function pesos(value: bigint): number {
  return Number(value);
}

/** Formats pesos the Colombian way: 1.750.905 or 1.750.905,5. */
export function formatPesos(cents: bigint): string {
  const whole = (cents / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const rest = cents % 100n;
  if (rest === 0n) return whole;
  return `${whole},${rest.toString().padStart(2, "0").replace(/0$/, "")}`;
}

function nonNegativeInt(value: number, name: string): number {
  if (!Number.isInteger(value) || value < 0) throw new Error(`${name} must be a non-negative whole number`);
  return value;
}

/* ---------- days with 30-day months ---------- */

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function day30(year: number, month: number, day: number): number {
  return day === daysInMonth(year, month) ? 30 : Math.min(day, 30);
}

function ymd(date: string): [number, number, number] {
  parseDate(date);
  return [Number(date.slice(0, 4)), Number(date.slice(5, 7)), Number(date.slice(8, 10))];
}

/** Inclusive days between two dates with 30-day months (day 31 = 30; last day of February = 30). */
export function days360(start: string, end: string): number {
  if (end < start) throw new Error(`The end ${end} is before the start ${start}`);
  const [y1, m1, d1] = ymd(start);
  const [y2, m2, d2] = ymd(end);
  return (y2 - y1) * 360 + (m2 - m1) * 30 + (day30(y2, m2, d2) - day30(y1, m1, d1)) + 1;
}

function overlap360(start1: string, end1: string, start2: string, end2: string): number {
  const start = start1 > start2 ? start1 : start2;
  const end = end1 < end2 ? end1 : end2;
  return end < start ? 0 : days360(start, end);
}

function nextDay(date: string): string {
  const d = parseDate(date);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/* ---------- formulas ---------- */

/** Cesantías: base × days / 360, whole pesos. */
export function severance(monthlyBase: string | number, days: number): number {
  return pesos(roundDiv(toCents(monthlyBase, "monthlyBase") * BigInt(nonNegativeInt(days, "days")), 36_000n));
}

/** Interest on cesantías: cesantías × days × 12 % / 360, whole pesos. */
export function severanceInterest(severancePesos: string | number, days: number): number {
  return pesos(roundDiv(toCents(severancePesos, "severance") * BigInt(nonNegativeInt(days, "days")) * 12n, 3_600_000n));
}

/** Prima de servicios: base × days / 360, whole pesos. */
export function serviceBonus(monthlyBase: string | number, days: number): number {
  return severance(monthlyBase, days);
}

/** Vacation pay: salary × (workedDays / 24 − daysTaken) / 30, whole pesos; zero if nothing pending. */
export function vacationPay(monthlySalary: string | number, workedDays: number, daysTaken: string | number = 0): number {
  const salary = toCents(monthlySalary, "monthlySalary");
  // (workedDays − 24 × taken) in hundredths of a day
  const pendingTimes24 = BigInt(nonNegativeInt(workedDays, "workedDays")) * 100n - 24n * toCents(daysTaken, "daysTaken");
  if (pendingTimes24 <= 0n) return 0;
  return pesos(roundDiv(salary * pendingTimes24, 720n * 100n * 100n));
}

/** Pay for a known number of pending vacation days: salary / 30 × days. */
export function pendingVacationPay(monthlySalary: string | number, pendingDays: string | number): number {
  return pesos(roundDiv(toCents(monthlySalary, "monthlySalary") * toCents(pendingDays, "pendingDays"), 30n * 100n * 100n));
}

/** monthly / 30 × days, whole pesos. */
export function forDays(monthlyAmount: string | number, days: number): number {
  return pesos(roundDiv(toCents(monthlyAmount, "monthlyAmount") * BigInt(nonNegativeInt(days, "days")), 3_000n));
}

/** Business days of vacation earned: workedDays × 15 / 360, two decimals. */
export function vacationDaysEarned(workedDays: number): number {
  return Number(roundDiv(BigInt(nonNegativeInt(workedDays, "workedDays")) * 100n, 24n)) / 100;
}

/* ---------- dismissal compensation (art. 64 CST) ---------- */

export type Contract =
  | { type: "indefinite" }
  | { type: "fixed_term"; agreedEnd: string }
  | { type: "work_or_labor"; remainingDays: number };

export type CompensationRule =
  | "INDEFINITE_UNDER_10_MINIMUM_WAGES"
  | "INDEFINITE_10_MINIMUM_WAGES_OR_MORE"
  | "INDEFINITE_LEY_50_TRANSITION"
  | "FIXED_TERM"
  | "WORK_OR_LABOR";

export interface DismissalCompensation {
  rule: CompensationRule;
  serviceDays: number;
  /** Days of salary owed, two decimals. */
  days: number;
  amount: number;
}

export const LEY_50_TRANSITION_HIRED_BY = "1992-12-27";

const RULE_NAMES: Record<CompensationRule, string> = {
  INDEFINITE_UNDER_10_MINIMUM_WAGES: "art. 64 CST, menos de 10 SMMLV",
  INDEFINITE_10_MINIMUM_WAGES_OR_MORE: "art. 64 CST, 10 SMMLV o más",
  INDEFINITE_LEY_50_TRANSITION: "transición de la Ley 789 de 2002, tabla de la Ley 50 de 1990",
  FIXED_TERM: "término fijo, tiempo que faltaba",
  WORK_OR_LABOR: "obra o labor, mínimo 15 días",
};

function compensationCents(
  contract: Contract,
  hireDate: string,
  endDate: string,
  salary: bigint,
  wages: WageParameters | undefined,
): { rule: CompensationRule; serviceDays: number; daysTimes100: bigint; amount: bigint } {
  const serviceDays = days360(hireDate, endDate);
  const byDays = (rule: CompensationRule, days: number) => ({
    rule,
    serviceDays,
    daysTimes100: BigInt(days) * 100n,
    amount: roundDiv(salary * BigInt(days), 3_000n),
  });
  if (contract.type === "fixed_term") {
    parseDate(contract.agreedEnd);
    const left = contract.agreedEnd > endDate ? days360(nextDay(endDate), contract.agreedEnd) : 0;
    return byDays("FIXED_TERM", left);
  }
  if (contract.type === "work_or_labor") {
    return byDays("WORK_OR_LABOR", Math.max(nonNegativeInt(contract.remainingDays, "remainingDays"), 15));
  }
  let rule: CompensationRule;
  let firstYear: number;
  let perYear: number;
  if (hireDate <= LEY_50_TRANSITION_HIRED_BY) {
    [rule, firstYear, perYear] = ["INDEFINITE_LEY_50_TRANSITION", 45, 40];
  } else {
    const w = wages ?? wageParameters(Number(endDate.slice(0, 4)));
    if (salary < BigInt(w.minimumWage) * 1000n) {
      [rule, firstYear, perYear] = ["INDEFINITE_UNDER_10_MINIMUM_WAGES", 30, 20];
    } else {
      [rule, firstYear, perYear] = ["INDEFINITE_10_MINIMUM_WAGES_OR_MORE", 20, 15];
    }
  }
  const daysTimes360 = BigInt(firstYear * 360 + perYear * Math.max(0, serviceDays - 360));
  return {
    rule,
    serviceDays,
    daysTimes100: roundDiv(daysTimes360 * 100n, 360n),
    amount: roundDiv(salary * daysTimes360, 1_080_000n),
  };
}

/** Compensation for dismissal without just cause (art. 64 CST, Ley 789 de 2002). */
export function dismissalCompensation(
  contract: Contract,
  hireDate: string,
  endDate: string,
  monthlySalary: string | number,
  wages?: WageParameters,
): DismissalCompensation {
  if (endDate < hireDate) throw new Error(`The end ${endDate} is before the hire ${hireDate}`);
  const c = compensationCents(contract, hireDate, endDate, toCents(monthlySalary, "monthlySalary"), wages);
  return { rule: c.rule, serviceDays: c.serviceDays, days: Number(c.daysTimes100) / 100, amount: pesos(c.amount) };
}

/* ---------- provisions ---------- */

export interface Provisions {
  severance: number;
  severanceInterest: number;
  serviceBonus: number;
  vacation: number;
  total: number;
}

/** Monthly provisions: cesantías 1/12, interest 1 %, prima 1/12 of the base; vacations 1/24 of the salary. */
export function monthlyProvisions(
  monthlySalary: string | number,
  options: { averageVariablePay?: string | number; transportAllowance?: string | number; integralSalary?: boolean; year?: number } = {},
): Provisions {
  const salary = toCents(monthlySalary, "monthlySalary");
  const vacation = pesos(roundDiv(salary, 2_400n));
  if (options.integralSalary) {
    return { severance: 0, severanceInterest: 0, serviceBonus: 0, vacation, total: vacation };
  }
  let transport: bigint;
  if (options.transportAllowance !== undefined) {
    transport = toCents(options.transportAllowance, "transportAllowance");
  } else if (options.year !== undefined) {
    const w = wageParameters(options.year);
    transport = salary <= BigInt(w.minimumWage) * 200n ? BigInt(w.transportAllowance) * 100n : 0n;
  } else {
    transport = 0n;
  }
  const base = salary + toCents(options.averageVariablePay ?? 0, "averageVariablePay") + transport;
  const severanceP = pesos(roundDiv(base, 1_200n));
  const interest = pesos(roundDiv(base, 10_000n));
  return {
    severance: severanceP,
    severanceInterest: interest,
    serviceBonus: severanceP,
    vacation,
    total: severanceP * 2 + interest + vacation,
  };
}

/* ---------- settlement ---------- */

export type Concept =
  | "UNPAID_SALARY"
  | "UNPAID_TRANSPORT_ALLOWANCE"
  | "SEVERANCE"
  | "SEVERANCE_INTEREST"
  | "SERVICE_BONUS"
  | "VACATION"
  | "DISMISSAL_COMPENSATION";

export const CONCEPT_LABELS: Record<Concept, string> = {
  UNPAID_SALARY: "Salario pendiente",
  UNPAID_TRANSPORT_ALLOWANCE: "Auxilio de transporte pendiente",
  SEVERANCE: "Cesantías",
  SEVERANCE_INTEREST: "Intereses sobre cesantías",
  SERVICE_BONUS: "Prima de servicios",
  VACATION: "Vacaciones",
  DISMISSAL_COMPENSATION: "Indemnización por despido sin justa causa",
};

export interface SettlementItem {
  concept: Concept;
  label: string;
  from: string;
  to: string;
  days: number;
  base: number;
  amount: number;
  detail: string;
}

export interface SettlementInput {
  hireDate: string;
  endDate: string;
  monthlySalary: string | number;
  averageVariablePay?: string | number;
  averageVariablePayForVacation?: string | number;
  integralSalary?: boolean;
  transportAllowance?: string | number;
  wages?: { minimumWage: number; transportAllowance: number };
  severanceFrom?: string;
  serviceBonusFrom?: string;
  vacationDaysTaken?: string | number;
  pendingVacationDays?: string | number;
  unpaidLeave?: Array<{ from: string; to: string }>;
  unpaidSalarySince?: string;
  dismissedWithoutJustCause?: Contract;
}

export interface Settlement {
  hireDate: string;
  endDate: string;
  monthlyTransportAllowance: number;
  items: SettlementItem[];
  total: number;
}

function decimalComma(value: string | number): string {
  const text = typeof value === "number" ? String(value) : value.trim();
  return text.replace(".", ",");
}

/** Final settlement of an employment contract. Same rules as prestaciones-colombia's Settlement. */
export function settlement(input: SettlementInput): Settlement {
  const { hireDate, endDate } = input;
  parseDate(hireDate);
  parseDate(endDate);
  if (endDate < hireDate) throw new Error(`The end ${endDate} is before the hire ${hireDate}`);
  const integral = input.integralSalary === true;
  const monthly = toCents(input.monthlySalary, "monthlySalary");
  const year = Number(endDate.slice(0, 4));
  const known: WageParameters | undefined = input.wages
    ? { year, minimumWage: input.wages.minimumWage, transportAllowance: input.wages.transportAllowance }
    : WAGES[year];

  if (integral && known && monthly < BigInt(known.minimumWage) * 1300n) {
    throw new Error(
      `An integral salary must be at least 13 minimum wages (${formatPesos(BigInt(known.minimumWage) * 1300n)} in ${known.year})`,
    );
  }

  let transport: bigint;
  if (integral) {
    transport = 0n;
  } else if (input.transportAllowance !== undefined) {
    transport = toCents(input.transportAllowance, "transportAllowance");
  } else {
    const w = known ?? wageParameters(year);
    transport = monthly <= BigInt(w.minimumWage) * 200n ? BigInt(w.transportAllowance) * 100n : 0n;
  }
  const variable = integral ? 0n : toCents(input.averageVariablePay ?? 0, "averageVariablePay");
  const salary = monthly + variable;
  const benefitsBase = salary + transport;
  const vacationBase = integral ? monthly : monthly + toCents(input.averageVariablePayForVacation ?? 0, "averageVariablePayForVacation");

  const leaves = (input.unpaidLeave ?? [])
    .map((l) => {
      parseDate(l.from);
      parseDate(l.to);
      if (l.to < l.from) throw new Error(`Leave ends ${l.to} before it starts ${l.from}`);
      return { from: l.from, to: l.to };
    })
    .sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
  const merged: Array<{ from: string; to: string }> = [];
  for (const leave of leaves) {
    const last = merged[merged.length - 1];
    if (last && leave.from <= nextDay(last.to)) {
      if (leave.to > last.to) last.to = leave.to;
    } else {
      merged.push({ ...leave });
    }
  }
  const worked = (from: string, to: string) =>
    Math.max(0, days360(from, to) - merged.reduce((sum, l) => sum + overlap360(from, to, l.from, l.to), 0));
  const inside = (date: string, name: string) => {
    parseDate(date);
    if (date < hireDate || date > endDate) throw new Error(`${name} ${date} must be between ${hireDate} and ${endDate}`);
    return date;
  };
  const later = (a: string, b: string) => (a > b ? a : b);

  const items: SettlementItem[] = [];
  const add = (concept: Concept, from: string, days: number, base: bigint, amount: bigint, detail: string) =>
    items.push({ concept, label: CONCEPT_LABELS[concept], from, to: endDate, days, base: Number(base) / 100, amount: pesos(amount), detail });

  if (input.unpaidSalarySince !== undefined) {
    const from = inside(input.unpaidSalarySince, "unpaidSalarySince");
    const days = worked(from, endDate);
    add("UNPAID_SALARY", from, days, monthly, roundDiv(monthly * BigInt(days), 3_000n), `${formatPesos(monthly)} / 30 × ${days} días`);
    if (transport > 0n) {
      add("UNPAID_TRANSPORT_ALLOWANCE", from, days, transport, roundDiv(transport * BigInt(days), 3_000n), `${formatPesos(transport)} / 30 × ${days} días`);
    }
  }

  if (!integral) {
    const from = input.severanceFrom !== undefined ? inside(input.severanceFrom, "severanceFrom") : later(hireDate, `${year}-01-01`);
    const days = worked(from, endDate);
    const sev = roundDiv(benefitsBase * BigInt(days), 36_000n);
    add("SEVERANCE", from, days, benefitsBase, sev, `${formatPesos(benefitsBase)} × ${days} / 360`);
    add("SEVERANCE_INTEREST", from, days, sev * 100n, roundDiv(sev * BigInt(days) * 12n, 36_000n), `${formatPesos(sev * 100n)} × ${days} × 12 % / 360`);

    const semester = `${year}-${Number(endDate.slice(5, 7)) <= 6 ? "01" : "07"}-01`;
    const bonusFrom = input.serviceBonusFrom !== undefined ? inside(input.serviceBonusFrom, "serviceBonusFrom") : later(hireDate, semester);
    const bonusDays = worked(bonusFrom, endDate);
    add("SERVICE_BONUS", bonusFrom, bonusDays, benefitsBase, roundDiv(benefitsBase * BigInt(bonusDays), 36_000n), `${formatPesos(benefitsBase)} × ${bonusDays} / 360`);
  }

  const workedDays = worked(hireDate, endDate);
  if (input.pendingVacationDays !== undefined) {
    const pending = toCents(input.pendingVacationDays, "pendingVacationDays");
    add("VACATION", hireDate, workedDays, vacationBase, roundDiv(vacationBase * pending, 300_000n),
      `${formatPesos(vacationBase)} / 30 × ${decimalComma(input.pendingVacationDays)} días hábiles pendientes`);
  } else {
    const taken = input.vacationDaysTaken ?? 0;
    const pendingTimes24 = BigInt(workedDays) * 100n - 24n * toCents(taken, "vacationDaysTaken");
    const amount = pendingTimes24 > 0n ? roundDiv(vacationBase * pendingTimes24, 7_200_000n) : 0n;
    const earned = Number(roundDiv(BigInt(workedDays) * 100n, 24n)) / 100;
    add("VACATION", hireDate, workedDays, vacationBase, amount,
      `${formatPesos(vacationBase)} × (${workedDays} / 24 − ${decimalComma(taken)}) / 30; causados ${twoDecimals(earned)} días hábiles`);
  }

  if (input.dismissedWithoutJustCause) {
    const c = compensationCents(input.dismissedWithoutJustCause, hireDate, endDate, salary, known);
    items.push({
      concept: "DISMISSAL_COMPENSATION",
      label: CONCEPT_LABELS.DISMISSAL_COMPENSATION,
      from: hireDate,
      to: endDate,
      days: c.serviceDays,
      base: Number(salary) / 100,
      amount: pesos(c.amount),
      detail: `${formatPesos(salary)} / 30 × ${twoDecimals(Number(c.daysTimes100) / 100)} días (${RULE_NAMES[c.rule]})`,
    });
  }

  return {
    hireDate,
    endDate,
    monthlyTransportAllowance: Number(transport) / 100,
    items,
    total: items.reduce((sum, item) => sum + item.amount, 0),
  };
}

function twoDecimals(value: number): string {
  return value.toFixed(2).replace(".", ",");
}
