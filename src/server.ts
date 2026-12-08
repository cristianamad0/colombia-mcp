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
  DIAN_SEARCH_PAGE,
  concatenateInvoice,
  cude,
  cufe,
  days360,
  dismissalCompensation,
  monthlyProvisions,
  settlement,
  wageParameters,
  type Contract,
  contributions,
} from "./lib/index.js";

export const VERSION = "0.3.0";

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

  const amount = z
    .union([z.string(), z.number()])
    .describe('Pesos, at most two decimals, e.g. "1750905" or "1500000.50"');
  const contract = z
    .discriminatedUnion("type", [
      z.object({ type: z.literal("indefinite") }),
      z.object({ type: z.literal("fixed_term"), agreedEnd: date.describe("Last day of the current agreed term") }),
      z.object({ type: z.literal("work_or_labor"), remainingDays: z.number().int().min(0).describe("Days the work was still expected to last") }),
    ])
    .describe("Kind of contract: indefinite, fixed_term (with agreedEnd) or work_or_labor (with remainingDays)");

  server.registerTool(
    "colombia_cufe",
    {
      title: "CUFE / CUDE de facturación electrónica",
      description:
        "Computes the CUFE of a Colombian electronic invoice (SHA-384 with the technical key of the numbering range) or the CUDE of credit/debit notes and other documents (with the software PIN), exactly as the DIAN technical annex. Runs locally; the key is not returned. Use this instead of hashing by hand.",
      inputSchema: {
        kind: z.enum(["cufe", "cude"]).describe("cufe for invoices (technical key), cude for notes and other documents (software PIN)"),
        number: z.string().min(1).max(50).describe("NumFac: document number with prefix"),
        issueDate: date.describe("FecFac, YYYY-MM-DD"),
        issueTime: z.string().regex(/^\d{2}:\d{2}:\d{2}$/).describe("HorFac in Colombian time, HH:mm:ss"),
        subtotal: amount.describe("ValFac: value before taxes"),
        vat: amount.describe("IVA, tax 01"),
        consumptionTax: amount.describe("INC, tax 04"),
        icaTax: amount.describe("ICA, tax 03"),
        total: amount.describe("ValTot: total to pay"),
        issuerNit: z.string().regex(/^\d+$/).describe("NIT of the issuer, digits only, without check digit"),
        buyerId: z.string().min(1).max(30).describe("Buyer identification without check digit"),
        environment: z.enum(["1", "2"]).describe("1 = production, 2 = testing"),
        key: z.string().min(1).max(200).describe("Technical key (cufe) or software PIN (cude)"),
      },
      annotations: readOnly,
    },
    async ({ kind, key, ...data }) => {
      const hash = kind === "cufe" ? cufe(data, key) : cude(data, key);
      return json({
        [kind]: hash,
        concatenatedWithoutKey: concatenateInvoice(data, "<clave>"),
        checkAt: DIAN_SEARCH_PAGE,
      });
    },
  );

  server.registerTool(
    "colombia_settlement",
    {
      title: "Liquidación del contrato de trabajo",
      description:
        "Final settlement of a Colombian employment contract: unpaid salary and transport allowance, cesantías, interest on cesantías (12%), prima de servicios, vacations not taken and, if dismissed without just cause, the compensation of art. 64 CST. Uses 30-day months, the minimum wage and transport allowance of the end year (2018-2026 known), subtracts unpaid leave, and explains each formula. Amounts in whole pesos. Not legal advice.",
      inputSchema: {
        hireDate: date.describe("First day of work"),
        endDate: date.describe("Last day of work"),
        monthlySalary: amount.describe("Fixed monthly salary at the end, without transport allowance"),
        averageVariablePay: amount.optional().describe("Monthly average of overtime, surcharges and commissions (cesantías, prima, compensation)"),
        averageVariablePayForVacation: amount.optional().describe("Variable pay that counts for vacations (art. 192 CST excludes overtime and rest-day work)"),
        integralSalary: z.boolean().optional().describe("Integral salary (at least 13 minimum wages): no cesantías, interest, prima or transport allowance"),
        transportAllowance: amount.optional().describe("Override the monthly transport allowance, e.g. 0 or the connectivity allowance"),
        vacationDaysTaken: amount.optional().describe("Business days of vacation taken during the whole contract"),
        pendingVacationDays: amount.optional().describe("Pending business days of vacation, instead of vacationDaysTaken"),
        unpaidLeave: z.array(z.object({ from: date, to: date })).max(50).optional().describe("Unpaid leave or suspensions"),
        unpaidSalarySince: date.optional().describe("First day of salary not yet paid"),
        severanceFrom: date.optional().describe("First day of cesantías not liquidated, if not 1 January"),
        serviceBonusFrom: date.optional().describe("First day of prima not paid, if not the start of the semester"),
        dismissedWithoutJustCause: contract.optional(),
        minimumWage: z.number().positive().optional().describe("Minimum wage of the end year, for years the tool does not know"),
        yearTransportAllowance: z.number().min(0).optional().describe("Transport allowance of the end year, with minimumWage"),
      },
      annotations: readOnly,
    },
    async ({ minimumWage, yearTransportAllowance, dismissedWithoutJustCause, ...rest }) =>
      json(
        settlement({
          ...rest,
          dismissedWithoutJustCause: dismissedWithoutJustCause as Contract | undefined,
          wages:
            minimumWage !== undefined
              ? { minimumWage, transportAllowance: yearTransportAllowance ?? 0 }
              : undefined,
        }),
      ),
  );

  server.registerTool(
    "colombia_dismissal_compensation",
    {
      title: "Indemnización por despido sin justa causa",
      description:
        "Compensation for dismissal without just cause in Colombia (art. 64 CST, Ley 789 de 2002; unchanged by Ley 2466 de 2025). Indefinite: under 10 minimum wages 30 days + 20 per extra year; 10 or more 20 + 15; hired by 1992-12-27 45 + 40. Fixed term: the time left. Work or labor: time left, at least 15 days. Not legal advice.",
      inputSchema: {
        contract,
        hireDate: date,
        endDate: date,
        monthlySalary: amount.describe("Monthly salary at the end with average variable pay, without transport allowance"),
      },
      annotations: readOnly,
    },
    async ({ contract: c, hireDate, endDate, monthlySalary }) =>
      json(dismissalCompensation(c as Contract, hireDate, endDate, monthlySalary)),
  );

  server.registerTool(
    "colombia_payroll_provisions",
    {
      title: "Provisiones mensuales de prestaciones",
      description:
        "What a Colombian employer sets aside each month for one worker: cesantías 8.33%, interest 1%, prima 8.33% (base with transport allowance if salary <= 2 minimum wages) and vacations 4.17% of the salary.",
      inputSchema: {
        monthlySalary: amount,
        year: z.number().int().min(2018).max(2100).describe("Year, to decide the transport allowance"),
        averageVariablePay: amount.optional(),
        integralSalary: z.boolean().optional(),
      },
      annotations: readOnly,
    },
    async ({ monthlySalary, year, averageVariablePay, integralSalary }) =>
      json(monthlyProvisions(monthlySalary, { year, averageVariablePay, integralSalary })),
  );

  server.registerTool(
    "colombia_contributions",
    {
      title: "Aportes a seguridad social y parafiscales (PILA)",
      description:
        "Monthly Colombian social security and payroll contributions of one worker, as filed in PILA, split between worker and employer: health 12.5% (8.5 employer, 4 worker), pension 16% (12/4), solidarity fund 1-2% from 4 minimum wages (worker), ARL by risk class, family compensation fund 4%, ICBF 3% and SENA 2%. IBC with the Ley 1393 40% rule, floor of one minimum wage for the days, cap of 25 minimum wages, 70% for integral salary. Art. 114-1 ET exemption. Rules up to March 2027.",
      inputSchema: {
        monthlySalary: amount,
        year: z.number().int().min(2018).max(2100),
        month: z.number().int().min(1).max(12),
        days: z.number().int().min(1).max(30).optional().describe("Days paid in the month, 1 to 30 (default 30)"),
        variablePay: amount.optional().describe("Overtime, surcharges and commissions paid this month"),
        nonSalaryPayments: amount
          .optional()
          .describe("Payments agreed as non-salary that pay for the work; what exceeds 40% of total pay goes into the IBC"),
        integralSalary: z.boolean().optional(),
        riskClass: z.enum(["I", "II", "III", "IV", "V"]).optional().describe("ARL risk class (default I)"),
        occupationalRiskRate: z
          .union([z.number(), z.string()])
          .optional()
          .describe("ARL rate actually paid, as a percentage, if not the initial rate of the class"),
        exemptEmployer: z
          .boolean()
          .optional()
          .describe("Employer exempted by art. 114-1 ET: no employer health, ICBF or SENA for workers under 10 minimum wages"),
        pensioner: z.boolean().optional().describe("Worker already pensioned: no pension or solidarity fund"),
      },
      annotations: readOnly,
    },
    async (input) => json(contributions(input)),
  );

  server.registerTool(
    "colombia_minimum_wage",
    {
      title: "Salario mínimo y auxilio de transporte",
      description:
        "Colombian monthly minimum wage (SMMLV) and transport allowance of a year (2018-2026), with the limits that depend on them: transport allowance up to 2 SMMLV, 10 SMMLV for dismissal compensation, 13 SMMLV for integral salary.",
      inputSchema: { year: z.number().int().min(2018).max(2100) },
      annotations: readOnly,
    },
    async ({ year }) => {
      const w = wageParameters(year);
      return json({
        ...w,
        transportAllowanceLimit: w.minimumWage * 2,
        tenMinimumWages: w.minimumWage * 10,
        integralSalaryMinimum: w.minimumWage * 13,
      });
    },
  );

  server.registerTool(
    "colombia_days360",
    {
      title: "Días con meses de 30",
      description:
        "Days between two dates, both included, the way Colombian payroll counts them: every month has 30 days (day 31 does not count, a whole February is 30).",
      inputSchema: { start: date, end: date },
      annotations: readOnly,
    },
    async ({ start, end }) => json({ start, end, days: days360(start, end) }),
  );

  return server;
}
