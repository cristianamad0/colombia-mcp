/**
 * Monthly social security and payroll contributions of one worker ("aportes a seguridad social y
 * parafiscales"), as they go into PILA. Same rules and rounding as `Contributions` in the Java
 * library prestaciones-colombia: exact integer arithmetic, the IBC rounded up to the peso and each
 * PILA value up to the next multiple of 100; the worker's part rounded half up to the peso and the
 * employer paying the rest.
 */
import { toCents, formatPesos } from "./prestaciones.js";
import { wageParameters } from "./wages.js";

export type Subsystem =
  | "HEALTH"
  | "PENSION"
  | "SOLIDARITY_FUND"
  | "SUBSISTENCE_FUND"
  | "OCCUPATIONAL_RISK"
  | "FAMILY_COMPENSATION"
  | "ICBF"
  | "SENA";

export const SUBSYSTEM_LABELS: Record<Subsystem, string> = {
  HEALTH: "Salud",
  PENSION: "Pensión",
  SOLIDARITY_FUND: "FSP, subcuenta de solidaridad",
  SUBSISTENCE_FUND: "FSP, subcuenta de subsistencia",
  OCCUPATIONAL_RISK: "Riesgos laborales (ARL)",
  FAMILY_COMPENSATION: "Caja de compensación familiar",
  ICBF: "ICBF",
  SENA: "SENA",
};

export type RiskClass = "I" | "II" | "III" | "IV" | "V";

/** Initial ARL rate of each risk class, in thousandths of a percent (Decreto 1772 de 1994, art. 13). */
const RISK_RATES: Record<RiskClass, bigint> = { I: 522n, II: 1044n, III: 2436n, IV: 4350n, V: 6960n };

/** First month this version refuses: Ley 2381 de 2024 changes the solidarity fund from April 2027. */
export const PENSION_REFORM_PERIOD = "2027-04";

export interface Contribution {
  subsystem: Subsystem;
  label: string;
  /** IBC or payroll base, in pesos. */
  base: number;
  /** Worker's rate, as a percentage (4 for 4 %). */
  workerRate: number;
  /** Employer's rate, as a percentage. */
  employerRate: number;
  /** Deducted from the worker's pay. */
  worker: number;
  /** Paid by the employer, rounding included. */
  employer: number;
  /** PILA value: worker + employer. */
  total: number;
  /** How it was worked out, in Spanish. */
  detail: string;
}

export interface ContributionsInput {
  /** Monthly salary of the contract, for 30 days, without transport allowance. */
  monthlySalary: string | number;
  year: number;
  /** 1 to 12. */
  month: number;
  /** Days paid in the month, 1 to 30. Default 30. */
  days?: number;
  /** Overtime, surcharges and commissions paid this month. */
  variablePay?: string | number;
  /** Payments agreed as non-salary that pay for the work (Ley 1393 de 2010, 40 % rule). */
  nonSalaryPayments?: string | number;
  /** Integral salary: both bases are 70 %; at least 13 minimum wages. */
  integralSalary?: boolean;
  /** ARL risk class, I by default. */
  riskClass?: RiskClass;
  /** ARL rate actually paid, as a percentage with up to 3 decimals, instead of the class's initial one. */
  occupationalRiskRate?: string | number;
  /** Art. 114-1 ET: no employer health 8,5 %, ICBF or SENA for workers under 10 minimum wages. */
  exemptEmployer?: boolean;
  /** Already pensioned: no pension or solidarity fund. */
  pensioner?: boolean;
}

export interface Contributions {
  period: string;
  days: number;
  /** IBC of health, pensions, the solidarity fund and ARL. */
  socialSecurityBase: number;
  /** Base of the family compensation fund, ICBF and SENA. */
  payrollBase: number;
  exemptionApplied: boolean;
  items: Contribution[];
  worker: number;
  employer: number;
  total: number;
}

/** Parses a percentage with at most 3 decimals into thousandths of a percent. */
function toMilliPercent(value: string | number, name: string): bigint {
  const text = typeof value === "number" ? String(value) : value.trim();
  const match = /^(\d+)(?:\.(\d{1,3}))?$/.exec(text);
  if (!match) throw new Error(`${name} must be a percentage with at most three decimals: "${text}"`);
  return BigInt(match[1]!) * 1000n + BigInt((match[2] ?? "").padEnd(3, "0") || "0");
}

function ceilDiv(numerator: bigint, denominator: bigint): bigint {
  return (numerator + denominator - 1n) / denominator;
}

function roundDiv(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

function percentText(milli: bigint): string {
  const whole = milli / 1000n;
  const rest = (milli % 1000n).toString().padStart(3, "0").replace(/0+$/, "");
  return rest ? `${whole},${rest}` : `${whole}`;
}

function line(subsystem: Subsystem, base: bigint, worker: bigint, employer: bigint, detail: string): Contribution {
  // Rates are in thousandths of a percent: value = base × rate / 100 000.
  const total = ceilDiv(base * (worker + employer), 10_000_000n) * 100n;
  const workerPart = roundDiv(base * worker, 100_000n);
  return {
    subsystem,
    label: SUBSYSTEM_LABELS[subsystem],
    base: Number(base),
    workerRate: Number(worker) / 1000,
    employerRate: Number(employer) / 1000,
    worker: Number(workerPart),
    employer: Number(total - workerPart),
    total: Number(total),
    detail,
  };
}

/** Extra subsistence percentage from 16 minimum wages (Ley 100 de 1993, art. 27). */
function solidarityExtra(ibc30: bigint, minimumForDays: bigint): bigint {
  if (ibc30 > minimumForDays * 20n) return 1000n;
  if (ibc30 >= minimumForDays * 19n) return 800n;
  if (ibc30 >= minimumForDays * 18n) return 600n;
  if (ibc30 >= minimumForDays * 17n) return 400n;
  if (ibc30 >= minimumForDays * 16n) return 200n;
  return 0n;
}

/** Works out the contributions of one worker for one month. */
export function contributions(input: ContributionsInput): Contributions {
  const { year, month } = input;
  if (!Number.isInteger(month) || month < 1 || month > 12) throw new Error(`month must be 1 to 12: ${month}`);
  const period = `${year}-${String(month).padStart(2, "0")}`;
  if (period >= PENSION_REFORM_PERIOD) {
    throw new Error(
      "These are the contribution rules of Ley 100 de 1993, valid up to March 2027; Ley 2381 de 2024 changes them from April 2027.",
    );
  }
  const days = input.days ?? 30;
  if (!Number.isInteger(days) || days < 1 || days > 30) throw new Error(`days must be between 1 and 30: ${days}`);
  const w = wageParameters(year);
  const minimum = BigInt(w.minimumWage);
  const salary = toCents(input.monthlySalary, "monthlySalary");
  if (salary === 0n) throw new Error("monthlySalary must be positive");
  const variable = toCents(input.variablePay ?? 0, "variablePay");
  const nonSalary = toCents(input.nonSalaryPayments ?? 0, "nonSalaryPayments");
  if (input.integralSalary && salary < minimum * 1300n) {
    throw new Error(
      `An integral salary must be at least 13 minimum wages (${formatPesos(minimum * 1300n)} in ${year})`,
    );
  }
  const d = BigInt(days);

  // Cents × 30 days × 10 (for the 70 % of an integral salary), so everything stays exact.
  const salary30 = salary * d + variable * 30n;
  const nonSalary30 = nonSalary * 30n;
  const salaryPart = input.integralSalary ? salary30 * 7n : salary30 * 10n;
  const excess = nonSalary30 * 10n - 4n * (salary30 + nonSalary30);
  const raw = salaryPart + (excess > 0n ? excess : 0n);
  const floor = minimum * 100n * d * 10n;
  const cap = minimum * 100n * 25n * 30n * 10n;
  const clamped = raw < floor ? floor : raw > cap ? cap : raw;
  const ibc = ceilDiv(clamped, 30_000n); // pesos, rounded up
  const payroll = ceilDiv(salaryPart, 30_000n);

  const exemptionApplied = Boolean(input.exemptEmployer) && salary + variable < minimum * 1000n;

  const items: Contribution[] = [];
  const ibcText = formatPesos(ibc * 100n);
  items.push(
    exemptionApplied
      ? line("HEALTH", ibc, 4000n, 0n, `${ibcText} × 4 %; el empleador no paga su 8,5 % (art. 114-1 ET)`)
      : line("HEALTH", ibc, 4000n, 8500n, `${ibcText} × 12,5 % (8,5 % empleador, 4 % trabajador)`),
  );
  if (!input.pensioner) {
    items.push(line("PENSION", ibc, 4000n, 12000n, `${ibcText} × 16 % (12 % empleador, 4 % trabajador)`));
    const ibc30 = ibc * 30n;
    const minimumForDays = minimum * d;
    if (ibc30 >= minimumForDays * 4n) {
      const extra = solidarityExtra(ibc30, minimumForDays);
      items.push(line("SOLIDARITY_FUND", ibc, 500n, 0n, `${ibcText} × 0,5 % (ingreso de 4 SMMLV o más)`));
      const subsistence = 500n + extra;
      items.push(
        line(
          "SUBSISTENCE_FUND",
          ibc,
          subsistence,
          0n,
          `${ibcText} × ${percentText(subsistence)} %${extra > 0n ? " (ingreso de 16 SMMLV o más)" : ""}`,
        ),
      );
    }
  }
  const riskClass = input.riskClass ?? "I";
  if (!(riskClass in RISK_RATES)) throw new Error(`riskClass must be I, II, III, IV or V: ${riskClass}`);
  let arl = RISK_RATES[riskClass];
  let arlNote = `clase ${riskClass}`;
  if (input.occupationalRiskRate !== undefined) {
    arl = toMilliPercent(input.occupationalRiskRate, "occupationalRiskRate");
    if (arl === 0n || arl > 8700n) throw new Error("The ARL rate must be above 0 and at most 8.7 %");
    arlNote = "tarifa de la ARL";
  }
  items.push(line("OCCUPATIONAL_RISK", ibc, 0n, arl, `${ibcText} × ${percentText(arl)} % (${arlNote})`));
  const payrollText = formatPesos(payroll * 100n);
  items.push(line("FAMILY_COMPENSATION", payroll, 0n, 4000n, `${payrollText} × 4 %`));
  if (!exemptionApplied) {
    items.push(line("ICBF", payroll, 0n, 3000n, `${payrollText} × 3 %`));
    items.push(line("SENA", payroll, 0n, 2000n, `${payrollText} × 2 %`));
  }
  return {
    period,
    days,
    socialSecurityBase: Number(ibc),
    payrollBase: Number(payroll),
    exemptionApplied,
    items,
    worker: items.reduce((sum, i) => sum + i.worker, 0),
    employer: items.reduce((sum, i) => sum + i.employer, 0),
    total: items.reduce((sum, i) => sum + i.total, 0),
  };
}
