/**
 * CUFE and CUDE of Colombian electronic invoicing (DIAN, SHA-384). Same rules as the Java library
 * cufe-colombia, checked against the worked example of the DIAN technical annex.
 */
import { createHash } from "node:crypto";
import { parseDate } from "./holidays.js";

export interface InvoiceData {
  /** NumFac: invoice number with its prefix, e.g. "SETP990000002". */
  number: string;
  /** FecFac: issue date, YYYY-MM-DD. */
  issueDate: string;
  /** HorFac: issue time in Colombia, HH:mm:ss (the -05:00 offset is added). */
  issueTime: string;
  /** ValFac: value before taxes. At most two decimals. */
  subtotal: string | number;
  /** ValImp1: IVA (tax 01). */
  vat: string | number;
  /** ValImp2: INC (tax 04). */
  consumptionTax: string | number;
  /** ValImp3: ICA (tax 03). */
  icaTax: string | number;
  /** ValTot: total to pay. */
  total: string | number;
  /** NitOFE: issuer NIT, digits only, without check digit. */
  issuerNit: string;
  /** NumAdq: buyer identification, without check digit. */
  buyerId: string;
  /** TipoAmbiente: 1 = production, 2 = testing. */
  environment: "1" | "2";
}

export const DIAN_SEARCH_PAGE = "https://catalogo-vpfe.dian.gov.co/User/SearchDocument";

/** Writes an amount with exactly two decimals, as in the XML. Rejects more decimals than two. */
export function dianAmount(value: string | number, name = "amount"): string {
  const text = typeof value === "number" ? String(value) : value.trim();
  const match = /^(\d+)(?:\.(\d+))?$/.exec(text);
  if (!match) {
    throw new Error(`${name} must be a non-negative number with a dot for decimals: "${text}"`);
  }
  const whole = match[1]!.replace(/^0+(?=\d)/, "");
  const decimals = match[2] ?? "";
  if (decimals.length > 2 && /[^0]/.test(decimals.slice(2))) {
    throw new Error(`${name} must have at most two decimals, as in the XML: "${text}"`);
  }
  return `${whole}.${decimals.slice(0, 2).padEnd(2, "0")}`;
}

function text(value: string, name: string): string {
  const trimmed = (value ?? "").trim();
  if (!trimmed) throw new Error(`${name} must not be empty`);
  return trimmed;
}

/** The string before hashing: NumFac + FecFac + HorFac + ValFac + 01 + IVA + 04 + INC + 03 + ICA + ValTot + NitOFE + NumAdq + key + TipoAmbiente. */
export function concatenateInvoice(data: InvoiceData, key: string): string {
  parseDate(data.issueDate);
  if (!/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(data.issueTime)) {
    throw new Error(`issueTime must be HH:mm:ss in Colombian time: "${data.issueTime}"`);
  }
  const issuerNit = text(data.issuerNit, "issuerNit");
  if (!/^\d+$/.test(issuerNit)) {
    throw new Error("issuerNit must contain only digits, without check digit");
  }
  if (data.environment !== "1" && data.environment !== "2") {
    throw new Error('environment must be "1" (production) or "2" (testing)');
  }
  return (
    text(data.number, "number") +
    data.issueDate +
    data.issueTime +
    "-05:00" +
    dianAmount(data.subtotal, "subtotal") +
    "01" +
    dianAmount(data.vat, "vat") +
    "04" +
    dianAmount(data.consumptionTax, "consumptionTax") +
    "03" +
    dianAmount(data.icaTax, "icaTax") +
    dianAmount(data.total, "total") +
    issuerNit +
    text(data.buyerId, "buyerId") +
    text(key, "key") +
    data.environment
  );
}

export function sha384(value: string): string {
  return createHash("sha384").update(value, "utf8").digest("hex");
}

/** CUFE of an invoice: SHA-384 of the fields and the technical key of the numbering range. */
export function cufe(data: InvoiceData, technicalKey: string): string {
  return sha384(concatenateInvoice(data, technicalKey));
}

/** CUDE of credit/debit notes and other documents: same formula with the software PIN. */
export function cude(data: InvoiceData, softwarePin: string): string {
  return sha384(concatenateInvoice(data, softwarePin));
}

/** SoftwareSecurityCode = SHA-384(software id + PIN + document number). */
export function softwareSecurityCode(softwareId: string, softwarePin: string, documentNumber: string): string {
  return sha384(text(softwareId, "softwareId") + text(softwarePin, "softwarePin") + text(documentNumber, "documentNumber"));
}

/** True for 96 hexadecimal characters. */
export function isWellFormedCufe(value: string): boolean {
  return /^[0-9a-fA-F]{96}$/.test(value ?? "");
}
