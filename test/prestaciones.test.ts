import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  concatenateInvoice,
  cude,
  cufe,
  days360,
  dianAmount,
  dismissalCompensation,
  forDays,
  isWellFormedCufe,
  monthlyProvisions,
  pendingVacationPay,
  settlement,
  severance,
  severanceInterest,
  serviceBonus,
  softwareSecurityCode,
  vacationDaysEarned,
  vacationPay,
  wageParameters,
  type InvoiceData,
} from "../src/lib/index.js";
import { VERSION } from "../src/server.js";

/* Same cases as the Java libraries cufe-colombia and prestaciones-colombia. */

const DIAN_KEY = "693ff6f2a553c3646a063436fd4dd9ded0311471";
const dian = (environment: "1" | "2" = "1"): InvoiceData => ({
  number: "323200000129",
  issueDate: "2019-01-16",
  issueTime: "10:53:10",
  subtotal: "1500000.00",
  vat: "285000.00",
  consumptionTax: 0,
  icaTax: 0,
  total: "1785000.00",
  issuerNit: "700085371",
  buyerId: "800199436",
  environment,
});

test("CUFE reproduces the DIAN technical annex example", () => {
  assert.equal(
    cufe(dian(), DIAN_KEY),
    "8bb918b19ba22a694f1da11c643b5e9de39adf60311cf179179e9b33381030bcd4c3c3f156c506ed5908f9276f5bd9b4",
  );
  assert.equal(
    concatenateInvoice(dian(), DIAN_KEY),
    "3232000001292019-01-1610:53:10-05:001500000.0001285000.00040.00030.001785000.00700085371800199436" + DIAN_KEY + "1",
  );
  // Same amounts with other scales give the same CUFE.
  assert.equal(
    cufe({ ...dian(), subtotal: 1500000, vat: "285000.0", icaTax: "0.000", total: "1785000" }, DIAN_KEY),
    cufe(dian(), DIAN_KEY),
  );
  assert.equal(
    cude(dian("2"), "12345"),
    "f58bc678898a1b26c4c3e385234e0c30480a7e8b190039fde3a68333f33ea26ec678512b711c8c995b4ebbb21a2be953",
  );
  assert.equal(
    softwareSecurityCode("0d2e2883-eb8e-4e48-9d89-9e1a87a9e413", "12345", "SETP990000002"),
    "8b43343acb54783065a8c4ac44d6592aca359bfdf0b78113c0793663ca39be7a9a383d4743b8185d62bff81fecc17f29",
  );
  assert.ok(isWellFormedCufe(cufe(dian(), DIAN_KEY)));
  assert.equal(dianAmount("0.5"), "0.50");
  assert.throws(() => dianAmount("1.005"));
  assert.throws(() => cufe({ ...dian(), issuerNit: "700085371-1" }, DIAN_KEY));
  assert.throws(() => cufe({ ...dian(), issueTime: "10:53" }, DIAN_KEY));
});

test("days with 30-day months", () => {
  assert.equal(days360("2026-01-01", "2026-12-31"), 360);
  assert.equal(days360("2026-02-01", "2026-02-28"), 30);
  assert.equal(days360("2028-02-01", "2028-02-29"), 30);
  assert.equal(days360("2028-02-01", "2028-02-28"), 28);
  assert.equal(days360("2026-02-15", "2026-02-28"), 16);
  assert.equal(days360("2026-02-01", "2026-02-18"), 18);
  assert.equal(days360("2026-03-30", "2026-03-31"), 1);
  assert.equal(days360("2026-01-31", "2026-02-01"), 2);
  assert.equal(days360("2023-03-01", "2026-08-30"), 1260);
  assert.throws(() => days360("2026-05-05", "2026-05-04"));
});

test("social benefit formulas", () => {
  const cesantias = severance("2000000", 360);
  assert.equal(cesantias, 2_000_000);
  assert.equal(severanceInterest(cesantias, 360), 240_000);
  assert.equal(serviceBonus(2_000_000, 180), 1_000_000);
  assert.equal(vacationPay("1750905", 360), 875_453);
  assert.equal(severance("3200000", 179), 1_591_111);
  assert.equal(severanceInterest(1_591_111, 179), 94_936);
  assert.equal(vacationDaysEarned(585), 24.38);
  assert.equal(vacationPay("1750905", 585, 15), 547_158);
  assert.equal(vacationPay("1750905", 100, 15), 0);
  assert.equal(pendingVacationPay("1750905", 15), 875_453);
  assert.equal(forDays("249095", 15), 124_548);
  assert.throws(() => severance("1.001", 30));
  assert.throws(() => severance("-1", 30));
});

test("dismissal compensation, art. 64 CST", () => {
  const under = dismissalCompensation({ type: "indefinite" }, "2023-03-01", "2026-08-30", "3000000");
  assert.deepEqual(under, { rule: "INDEFINITE_UNDER_10_MINIMUM_WAGES", serviceDays: 1260, days: 80, amount: 8_000_000 });
  const over = dismissalCompensation({ type: "indefinite" }, "2023-03-01", "2026-08-30", "20000000");
  assert.equal(over.rule, "INDEFINITE_10_MINIMUM_WAGES_OR_MORE");
  assert.equal(over.days, 57.5);
  assert.equal(over.amount, 38_333_333);
  assert.equal(dismissalCompensation({ type: "indefinite" }, "2023-03-01", "2026-08-30", "17509050").rule, "INDEFINITE_10_MINIMUM_WAGES_OR_MORE");
  assert.equal(dismissalCompensation({ type: "indefinite" }, "2023-03-01", "2026-08-30", "17509049.99").rule, "INDEFINITE_UNDER_10_MINIMUM_WAGES");
  assert.equal(dismissalCompensation({ type: "indefinite" }, "2026-05-01", "2026-08-10", 3_000_000).amount, 3_000_000);
  const old = dismissalCompensation({ type: "indefinite" }, "1990-05-01", "2026-05-31", "5000000");
  assert.deepEqual(old, { rule: "INDEFINITE_LEY_50_TRANSITION", serviceDays: 12990, days: 1448.33, amount: 241_388_889 });
  assert.equal(dismissalCompensation({ type: "indefinite" }, "1992-12-28", "2026-05-31", "5000000").rule, "INDEFINITE_UNDER_10_MINIMUM_WAGES");
  const fixed = dismissalCompensation({ type: "fixed_term", agreedEnd: "2026-12-31" }, "2026-01-01", "2026-09-15", "3000000");
  assert.deepEqual(fixed, { rule: "FIXED_TERM", serviceDays: 255, days: 105, amount: 10_500_000 });
  assert.equal(dismissalCompensation({ type: "fixed_term", agreedEnd: "2026-12-31" }, "2026-01-01", "2026-12-31", "3000000").amount, 0);
  assert.equal(dismissalCompensation({ type: "work_or_labor", remainingDays: 10 }, "2023-03-01", "2026-08-30", "3000000").amount, 1_500_000);
  assert.throws(() => dismissalCompensation({ type: "indefinite" }, "2026-01-01", "2027-02-01", "3000000"), /2027/);
  assert.equal(
    dismissalCompensation({ type: "indefinite" }, "2026-01-01", "2027-02-01", "3000000", { year: 2027, minimumWage: 1_900_000, transportAllowance: 270_000 }).rule,
    "INDEFINITE_UNDER_10_MINIMUM_WAGES",
  );
});

test("a complete settlement matches the Java library", () => {
  const s = settlement({
    hireDate: "2025-02-03",
    endDate: "2026-09-15",
    monthlySalary: "1750905",
    vacationDaysTaken: 15,
    unpaidSalarySince: "2026-09-01",
    dismissedWithoutJustCause: { type: "indefinite" },
  });
  assert.equal(s.monthlyTransportAllowance, 249_095);
  assert.deepEqual(
    s.items.map((i) => [i.concept, i.days, i.amount, i.detail]),
    [
      ["UNPAID_SALARY", 15, 875_453, "1.750.905 / 30 × 15 días"],
      ["UNPAID_TRANSPORT_ALLOWANCE", 15, 124_548, "249.095 / 30 × 15 días"],
      ["SEVERANCE", 255, 1_416_667, "2.000.000 × 255 / 360"],
      ["SEVERANCE_INTEREST", 255, 120_417, "1.416.667 × 255 × 12 % / 360"],
      ["SERVICE_BONUS", 75, 416_667, "2.000.000 × 75 / 360"],
      ["VACATION", 583, 542_294, "1.750.905 × (583 / 24 − 15) / 30; causados 24,29 días hábiles"],
      ["DISMISSAL_COMPENSATION", 583, 2_473_964, "1.750.905 / 30 × 42,39 días (art. 64 CST, menos de 10 SMMLV)"],
    ],
  );
  assert.equal(s.total, 5_970_010);
});

test("settlement rules: transport limit, leave, integral salary, unknown years", () => {
  assert.equal(settlement({ hireDate: "2026-01-01", endDate: "2026-12-31", monthlySalary: 4_000_000 }).monthlyTransportAllowance, 0);
  const limit = settlement({ hireDate: "2026-01-01", endDate: "2026-12-31", monthlySalary: 3_501_810 });
  assert.equal(limit.items.find((i) => i.concept === "SEVERANCE")?.amount, 3_750_905);
  assert.equal(limit.items.find((i) => i.concept === "VACATION")?.amount, 1_750_905);

  const leave = settlement({
    hireDate: "2026-01-01",
    endDate: "2026-12-31",
    monthlySalary: 2_000_000,
    unpaidLeave: [
      { from: "2026-03-10", to: "2026-03-19" },
      { from: "2026-03-15", to: "2026-03-24" },
      { from: "2026-08-01", to: "2026-08-05" },
    ],
  });
  const amounts = Object.fromEntries(leave.items.map((i) => [i.concept, [i.days, i.amount]]));
  assert.deepEqual(amounts.SEVERANCE, [340, 2_124_145]);
  assert.deepEqual(amounts.SEVERANCE_INTEREST, [340, 240_736]);
  assert.deepEqual(amounts.SERVICE_BONUS, [175, 1_093_310]);
  assert.deepEqual(amounts.VACATION, [340, 944_444]);

  const integral = settlement({
    hireDate: "2025-07-01",
    endDate: "2026-06-30",
    monthlySalary: 25_000_000,
    integralSalary: true,
    dismissedWithoutJustCause: { type: "indefinite" },
  });
  assert.deepEqual(integral.items.map((i) => [i.concept, i.amount]), [
    ["VACATION", 12_500_000],
    ["DISMISSAL_COMPENSATION", 16_666_667],
  ]);
  assert.throws(() => settlement({ hireDate: "2026-01-01", endDate: "2026-06-30", monthlySalary: 20_000_000, integralSalary: true }));

  assert.throws(() => settlement({ hireDate: "2027-01-01", endDate: "2027-03-15", monthlySalary: 2_000_000 }), /2027/);
  const known = settlement({
    hireDate: "2027-01-01",
    endDate: "2027-03-15",
    monthlySalary: 2_000_000,
    wages: { minimumWage: 1_900_000, transportAllowance: 270_000 },
  });
  assert.equal(known.monthlyTransportAllowance, 270_000);
  const fixed = settlement({
    hireDate: "2027-01-01",
    endDate: "2027-03-15",
    monthlySalary: 2_000_000,
    transportAllowance: 0,
    dismissedWithoutJustCause: { type: "fixed_term", agreedEnd: "2027-06-30" },
  });
  assert.equal(fixed.items.find((i) => i.concept === "DISMISSAL_COMPENSATION")?.amount, 7_000_000);

  const pending = settlement({ hireDate: "2024-01-01", endDate: "2026-12-31", monthlySalary: 3_000_000, pendingVacationDays: "7.5" });
  assert.equal(pending.items.find((i) => i.concept === "VACATION")?.amount, 750_000);

  assert.throws(() => settlement({ hireDate: "2026-05-01", endDate: "2026-09-30", monthlySalary: 2_000_000, severanceFrom: "2026-01-01" }));
});

test("monthly provisions and wages", () => {
  assert.deepEqual(monthlyProvisions("1750905", { year: 2026 }), {
    severance: 166_667,
    severanceInterest: 20_000,
    serviceBonus: 166_667,
    vacation: 72_954,
    total: 426_288,
  });
  assert.equal(monthlyProvisions(24_000_000, { integralSalary: true }).total, 1_000_000);
  assert.deepEqual(wageParameters(2026), { year: 2026, minimumWage: 1_750_905, transportAllowance: 249_095 });
  assert.equal(wageParameters(2023).transportAllowance, 140_606);
  assert.throws(() => wageParameters(2027));
});

test("versions and registry metadata agree", () => {
  const pkg = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as { version: string; mcpName: string };
  const server = JSON.parse(readFileSync(new URL("../../server.json", import.meta.url), "utf8")) as {
    name: string;
    version: string;
    description: string;
    packages: Array<{ version: string }>;
  };
  assert.equal(VERSION, pkg.version);
  assert.equal(server.version, pkg.version);
  assert.equal(server.packages[0]?.version, pkg.version);
  assert.equal(server.name, pkg.mcpName);
  // The MCP Registry rejects longer descriptions.
  assert.ok(server.description.length <= 100, `server.json description has ${server.description.length} characters`);
});
