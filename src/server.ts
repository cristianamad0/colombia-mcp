import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  DIVIPOLA_SOURCE,
  MINIMUM_WAGE,
  addBusinessDays,
  businessDaysBetween,
  classifyShift,
  departments,
  formatNit,
  holidaysOf,
  holidaysOn,
  isBusinessDay,
  laborRules,
  municipalitiesOf,
  municipalityByCode,
  nitCheckDigit,
  payShift,
  pesosToWords,
  searchMunicipalities,
  upcomingHolidays,
  validateNit,
  type MoneyOptions,
} from "./lib/index.js";

export const VERSION = "0.1.0";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("Fecha / date, YYYY-MM-DD");
const readOnly = { readOnlyHint: true, openWorldHint: false, idempotentHint: true };
const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

function json(value: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }] };
}

function nonWorking(workSaturdays?: boolean): number[] {
  return workSaturdays ? [0] : [0, 6];
}

/** Creates the MCP server with every tool registered. */
export function createServer(): McpServer {
  const server = new McpServer({ name: "colombia-mcp", version: VERSION });

  server.registerTool(
    "colombia_holidays",
    {
      title: "Festivos de Colombia",
      description:
        "Lista los festivos de Colombia de un año (Ley Emiliani y Ley 2578 de 2026). Lists Colombian public holidays of a year, 1984-9999. Use this instead of computing holidays yourself.",
      inputSchema: { year: z.number().int().min(1984).max(9999) },
      annotations: readOnly,
    },
    async ({ year }) => json(holidaysOf(year)),
  );

  server.registerTool(
    "colombia_next_holidays",
    {
      title: "Próximos festivos",
      description: "Next Colombian holidays on or after a date (crosses into next years).",
      inputSchema: { from: date, count: z.number().int().min(1).max(50).default(5) },
      annotations: readOnly,
    },
    async ({ from, count }) => json(upcomingHolidays(from, count)),
  );

  server.registerTool(
    "colombia_is_business_day",
    {
      title: "¿Es día hábil?",
      description:
        "Says whether a date is a business day in Colombia (Monday-Friday, or Monday-Saturday with workSaturdays) and which holiday falls on it.",
      inputSchema: { date, workSaturdays: z.boolean().default(false) },
      annotations: readOnly,
    },
    async ({ date: d, workSaturdays }) =>
      json({
        date: d,
        weekday: WEEKDAYS[new Date(`${d}T00:00:00Z`).getUTCDay()],
        isBusinessDay: isBusinessDay(d, nonWorking(workSaturdays)),
        holidays: holidaysOn(d),
      }),
  );

  server.registerTool(
    "colombia_add_business_days",
    {
      title: "Sumar días hábiles",
      description:
        "Adds (or subtracts, with a negative number) Colombian business days to a date. The start date is not counted. Useful for legal and delivery deadlines.",
      inputSchema: {
        date,
        days: z.number().int().min(-3650).max(3650),
        workSaturdays: z.boolean().default(false),
      },
      annotations: readOnly,
    },
    async ({ date: d, days, workSaturdays }) =>
      json({ from: d, days, result: addBusinessDays(d, days, nonWorking(workSaturdays)) }),
  );

  server.registerTool(
    "colombia_business_days_between",
    {
      title: "Contar días hábiles",
      description: "Counts Colombian business days (Mon-Fri, no holidays) from start (included) to end (excluded).",
      inputSchema: { start: date, end: date },
      annotations: readOnly,
    },
    async ({ start, end }) => json({ start, end, businessDays: businessDaysBetween(start, end) }),
  );

  server.registerTool(
    "colombia_nit",
    {
      title: "Dígito de verificación del NIT",
      description:
        'Computes the DIAN check digit (DV) of a Colombian NIT ("800197268" → 4) or validates a NIT written with its DV ("800.197.268-4"). A valid DV does not prove the NIT exists in the RUT.',
      inputSchema: { nit: z.string().min(1).max(40) },
      annotations: readOnly,
    },
    async ({ nit }) => {
      if (nit.includes("-")) return json(validateNit(nit));
      return json({ number: nit.replace(/[. ]/g, ""), checkDigit: nitCheckDigit(nit), formatted: formatNit(nit) });
    },
  );

  server.registerTool(
    "colombia_amount_in_words",
    {
      title: "Valor en letras",
      description:
        'Writes an amount of Colombian pesos in Spanish words with RAE grammar ("dos millones quinientos mil pesos", "un millón de pesos"). Styles: plain, check ("Dos millones..."), notarial ("DOS MILLONES DE PESOS M/CTE ($2.000.000,oo)"). Pass the amount as text with up to two decimals.',
      inputSchema: {
        amount: z.string().regex(/^-?\d+(\.\d{1,2})?$/).describe('For example "2500000" or "1250.50"'),
        style: z.enum(["plain", "check", "notarial"]).default("plain"),
        centsAsFraction: z.boolean().default(false),
      },
      annotations: readOnly,
    },
    async ({ amount, style, centsAsFraction }) => {
      const options: MoneyOptions =
        style === "notarial"
          ? { letterCase: "upper", suffix: "M/CTE", amountInFigures: true }
          : style === "check"
            ? { letterCase: "capitalized" }
            : {};
      return json({ amount, words: pesosToWords(amount, { ...options, centsAsFraction }) });
    },
  );

  server.registerTool(
    "colombia_departments",
    {
      title: "Departamentos (DIVIPOLA)",
      description: `Lists the 33 departments of Colombia with their DANE codes. Data: ${DIVIPOLA_SOURCE}.`,
      inputSchema: {},
      annotations: readOnly,
    },
    async () => json(departments()),
  );

  server.registerTool(
    "colombia_municipalities",
    {
      title: "Municipios (DIVIPOLA)",
      description: `Finds Colombian municipalities by DANE code ("05001"), by department code ("05" lists all of Antioquia) or by name, ignoring accents ("bogota"). Data: ${DIVIPOLA_SOURCE}.`,
      inputSchema: {
        code: z.string().regex(/^\d{1,5}$/).optional().describe("Municipality code, 5 digits"),
        departmentCode: z.string().regex(/^\d{1,2}$/).optional().describe("Department code, 2 digits"),
        name: z.string().max(100).optional().describe("Part of the municipality name"),
        department: z.string().max(100).optional().describe("Department name or code to narrow a name search"),
        limit: z.number().int().min(1).max(200).default(20),
      },
      annotations: readOnly,
    },
    async ({ code, departmentCode, name, department, limit }) => {
      if (code) return json(municipalityByCode(code) ?? null);
      if (name) return json(searchMunicipalities(name, department, limit));
      if (departmentCode) return json(municipalitiesOf(departmentCode));
      throw new Error("Give code, departmentCode or name");
    },
  );

  server.registerTool(
    "colombia_labor_rules",
    {
      title: "Reglas laborales por fecha",
      description:
        "Colombian labor parameters on a date (from 2023): maximum weekly hours (Ley 2101), hourly divisor, night start (Ley 2466: 19:00 since 2025-12-25) and Sunday/holiday surcharge (80% from 2025-07-01, 90% from 2026-07-01, 100% from 2027-07-01). Also the minimum wage of the year if known.",
      inputSchema: { date },
      annotations: readOnly,
    },
    async ({ date: d }) =>
      json({
        ...laborRules(d),
        nightSurcharge: 0.35,
        dayOvertimeSurcharge: 0.25,
        nightOvertimeSurcharge: 0.75,
        minimumWage: MINIMUM_WAGE[Number(d.slice(0, 4))] ?? null,
      }),
  );

  server.registerTool(
    "colombia_shift_pay",
    {
      title: "Liquidar recargos de un turno",
      description:
        "Splits a work shift (Colombian local time) into ordinary/overtime, day/night and Sunday-or-holiday hours, using the rules of each date, and prices it for a monthly salary. Ordinary hours add only their surcharge; overtime is paid in full. You decide how many hours are ordinary. Not legal advice.",
      inputSchema: {
        periods: z
          .array(
            z.object({
              start: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
              end: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
            }),
          )
          .min(1)
          .max(20)
          .describe('Worked periods without breaks, e.g. [{"start":"2026-08-03T10:00","end":"2026-08-03T21:00"}]'),
        ordinaryHours: z.number().min(0).max(24 * 7),
        monthlySalary: z.number().min(0).describe("Monthly salary in pesos, without transport allowance"),
      },
      annotations: readOnly,
    },
    async ({ periods, ordinaryHours, monthlySalary }) => {
      const segments = classifyShift(periods, ordinaryHours);
      return json({ segments, pay: payShift(segments, monthlySalary) });
    },
  );

  return server;
}
