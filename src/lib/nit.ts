/** DIAN check digit (DV) of the Colombian NIT. Same rules as the Java library nit-colombia. */

const WEIGHTS = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];
export const MAX_DIGITS = 15;

function digitsOf(number: string): string {
  if (!/^[0-9. ]+$/.test(number)) {
    throw new Error("A NIT can only contain digits, dots and spaces");
  }
  const digits = number.replace(/[. ]/g, "");
  if (digits.length === 0) {
    throw new Error("A NIT needs at least one digit");
  }
  if (digits.length > MAX_DIGITS) {
    throw new Error(`A NIT has at most ${MAX_DIGITS} digits`);
  }
  return digits;
}

/** Check digit of a NIT written without it; dots and spaces are ignored. */
export function nitCheckDigit(number: string): number {
  const digits = digitsOf(number);
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    sum += Number(digits[digits.length - 1 - i]) * (WEIGHTS[i] as number);
  }
  const remainder = sum % 11;
  return remainder > 1 ? 11 - remainder : remainder;
}

/** "800197268" → "800.197.268-4". */
export function formatNit(number: string): string {
  const digits = digitsOf(number).replace(/^0+(?=\d)/, "");
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${grouped}-${nitCheckDigit(digits)}`;
}

export interface NitCheck {
  valid: boolean;
  number?: string;
  expectedCheckDigit?: number;
  givenCheckDigit?: number;
  formatted?: string;
  error?: string;
}

/** Validates a NIT written with its check digit after a hyphen, as "800.197.268-4". */
export function validateNit(text: string): NitCheck {
  const dash = text.lastIndexOf("-");
  if (dash < 0) {
    return { valid: false, error: "Expected the check digit after a hyphen, as 800197268-4" };
  }
  const dvText = text.slice(dash + 1).trim();
  if (!/^\d$/.test(dvText)) {
    return { valid: false, error: "The check digit must be a single digit" };
  }
  try {
    const number = digitsOf(text.slice(0, dash).trim()).replace(/^0+(?=\d)/, "");
    const expected = nitCheckDigit(number);
    const given = Number(dvText);
    return {
      valid: expected === given,
      number,
      expectedCheckDigit: expected,
      givenCheckDigit: given,
      formatted: formatNit(number),
    };
  } catch (e) {
    return { valid: false, error: (e as Error).message };
  }
}
