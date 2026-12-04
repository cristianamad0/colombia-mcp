/**
 * Numbers and Colombian peso amounts in Spanish words (RAE grammar, long scale). Same rules as the
 * Java library valor-en-letras. Works on integers as bigint to stay exact up to 10^18 - 1.
 */

const UNITS = [
  "cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve",
  "diez", "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho",
  "diecinueve", "veinte", "veintiuno", "veintidós", "veintitrés", "veinticuatro", "veinticinco",
  "veintiséis", "veintisiete", "veintiocho", "veintinueve",
];
const TENS = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
const HUNDREDS = [
  "", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos",
  "setecientos", "ochocientos", "novecientos",
];

export const MAX = 999_999_999_999_999_999n;
const MILLION = 1_000_000n;
const BILLION = 1_000_000_000_000n;

function belowHundred(n: number, beforeNoun: boolean): string {
  if (n < 30) {
    if (beforeNoun && n === 1) return "un";
    if (beforeNoun && n === 21) return "veintiún";
    return UNITS[n] as string;
  }
  const tens = Math.floor(n / 10);
  const unit = n % 10;
  if (unit === 0) return TENS[tens] as string;
  return `${TENS[tens]} y ${beforeNoun && unit === 1 ? "un" : UNITS[unit]}`;
}

function belowThousand(n: number, beforeNoun: boolean): string {
  if (n === 100) return "cien";
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  if (hundreds === 0) return belowHundred(rest, beforeNoun);
  if (rest === 0) return HUNDREDS[hundreds] as string;
  return `${HUNDREDS[hundreds]} ${belowHundred(rest, beforeNoun)}`;
}

function belowMillion(n: number, beforeNoun: boolean): string {
  const thousands = Math.floor(n / 1000);
  const rest = n % 1000;
  const parts: string[] = [];
  if (thousands > 0) parts.push(thousands === 1 ? "mil" : `${belowThousand(thousands, true)} mil`);
  if (rest > 0) parts.push(belowThousand(rest, beforeNoun));
  return parts.join(" ");
}

function write(n: bigint, beforeNoun: boolean): string {
  if (n < -MAX || n > MAX) throw new Error("Number out of range");
  if (n === 0n) return "cero";
  if (n < 0n) return `menos ${write(-n, beforeNoun)}`;
  const billions = Number(n / BILLION);
  const millions = Number((n % BILLION) / MILLION);
  const rest = Number(n % MILLION);
  const parts: string[] = [];
  if (billions > 0) parts.push(billions === 1 ? "un billón" : `${belowMillion(billions, true)} billones`);
  if (millions > 0) parts.push(millions === 1 ? "un millón" : `${belowMillion(millions, true)} millones`);
  if (rest > 0) parts.push(belowMillion(rest, beforeNoun));
  return parts.join(" ");
}

/** "veintiuno", "mil doscientos treinta y cuatro". */
export function numberToWords(n: bigint | number): string {
  return write(toBigInt(n), false);
}

/** Before a masculine noun: "veintiún", "ciento un". */
export function numberToWordsBeforeNoun(n: bigint | number): string {
  return write(toBigInt(n), true);
}

function toBigInt(n: bigint | number): bigint {
  if (typeof n === "bigint") return n;
  if (!Number.isSafeInteger(n)) throw new Error("Use a safe integer or a bigint");
  return BigInt(n);
}

export type LetterCase = "lower" | "capitalized" | "upper";

export interface MoneyOptions {
  letterCase?: LetterCase;
  suffix?: string;
  centsAsFraction?: boolean;
  amountInFigures?: boolean;
}

export const NOTARIAL: MoneyOptions = { letterCase: "upper", suffix: "M/CTE", amountInFigures: true };

/**
 * Writes an amount of pesos given as text with up to two decimals ("2500000", "1250.50").
 * Text avoids binary rounding of decimal amounts.
 */
export function pesosToWords(amount: string | number, options: MoneyOptions = {}): string {
  const text = typeof amount === "number" ? amount.toString() : amount.trim();
  const match = /^(-)?(\d+)(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) {
    throw new Error(`Invalid amount "${text}": use digits with up to two decimals, e.g. 1250.50`);
  }
  const negative = match[1] === "-";
  const pesos = BigInt(match[2] as string);
  const cents = match[3] ? Number((match[3] + "0").slice(0, 2)) : 0;
  if (pesos > MAX) throw new Error("Amount out of range");

  let words: string;
  if (pesos === 0n) {
    words = "cero pesos";
  } else if (pesos === 1n) {
    words = "un peso";
  } else {
    const number = numberToWordsBeforeNoun(pesos);
    const endsInMillions = /(millón|millones|billón|billones)$/.test(number);
    words = `${number}${endsInMillions ? " de pesos" : " pesos"}`;
  }
  if (negative && (pesos > 0n || cents > 0)) words = `menos ${words}`;
  if (cents > 0) {
    words += options.centsAsFraction
      ? ` con ${String(cents).padStart(2, "0")}/100`
      : ` con ${numberToWordsBeforeNoun(cents)} ${cents === 1 ? "centavo" : "centavos"}`;
  }
  switch (options.letterCase ?? "lower") {
    case "upper":
      words = words.toLocaleUpperCase("es-CO");
      break;
    case "capitalized":
      words = words.charAt(0).toLocaleUpperCase("es-CO") + words.slice(1);
      break;
    default:
      break;
  }
  if (options.suffix && options.suffix.trim()) words += ` ${options.suffix.trim()}`;
  if (options.amountInFigures) {
    const grouped = pesos.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    const centsText = cents === 0 ? "oo" : String(cents).padStart(2, "0");
    words += ` (${negative ? "-$" : "$"}${grouped},${centsText})`;
  }
  return words;
}
