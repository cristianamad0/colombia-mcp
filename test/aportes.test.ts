import { strict as assert } from "node:assert";
import { test } from "node:test";
import { contributions, type Contributions, type Subsystem } from "../src/lib/index.js";

/* Same cases and values as ContributionsTest in the Java library prestaciones-colombia. */

const MINIMUM = 1_750_905;
const sept = { year: 2026, month: 9 };

function line(c: Contributions, s: Subsystem, worker: number, employer: number, total: number): void {
  const item = c.items.find((i) => i.subsystem === s);
  assert.ok(item, `missing ${s}`);
  assert.deepEqual([item.worker, item.employer, item.total], [worker, employer, total], s);
}

function totals(c: Contributions, worker: number, employer: number, total: number): void {
  assert.deepEqual([c.worker, c.employer, c.total], [worker, employer, total]);
}

test("minimum wage with and without the art. 114-1 exemption", () => {
  const exempt = contributions({ monthlySalary: MINIMUM, ...sept, exemptEmployer: true });
  assert.equal(exempt.socialSecurityBase, MINIMUM);
  assert.equal(exempt.exemptionApplied, true);
  line(exempt, "HEALTH", 70_036, 64, 70_100);
  line(exempt, "PENSION", 70_036, 210_164, 280_200);
  line(exempt, "OCCUPATIONAL_RISK", 0, 9_200, 9_200);
  line(exempt, "FAMILY_COMPENSATION", 0, 70_100, 70_100);
  assert.deepEqual(
    exempt.items.map((i) => i.subsystem),
    ["HEALTH", "PENSION", "OCCUPATIONAL_RISK", "FAMILY_COMPENSATION"],
  );
  totals(exempt, 140_072, 289_528, 429_600);

  const full = contributions({ monthlySalary: MINIMUM, ...sept });
  line(full, "HEALTH", 70_036, 148_864, 218_900);
  line(full, "ICBF", 0, 52_600, 52_600);
  line(full, "SENA", 0, 35_100, 35_100);
  totals(full, 140_072, 526_028, 666_100);
});

test("solidarity fund from 4 minimum wages and the extra from 16", () => {
  const eight = contributions({ monthlySalary: 8_000_000, ...sept, riskClass: "III", exemptEmployer: true });
  line(eight, "SOLIDARITY_FUND", 40_000, 0, 40_000);
  line(eight, "SUBSISTENCE_FUND", 40_000, 0, 40_000);
  line(eight, "OCCUPATIONAL_RISK", 0, 194_900, 194_900);
  totals(eight, 720_000, 1_474_900, 2_194_900);

  const four = contributions({ monthlySalary: 4 * MINIMUM, ...sept });
  line(four, "SOLIDARITY_FUND", 35_018, 82, 35_100);
  totals(four, 630_326, 2_103_074, 2_733_400);
  const below = contributions({ monthlySalary: 4 * MINIMUM - 1, ...sept });
  assert.equal(below.items.some((i) => i.subsystem === "SOLIDARITY_FUND"), false);
  totals(below, 560_290, 2_102_910, 2_663_200);

  const sixteen = contributions({ monthlySalary: 16 * MINIMUM, ...sept });
  line(sixteen, "SUBSISTENCE_FUND", 196_101, 99, 196_200);
  totals(sixteen, 2_577_331, 8_410_969, 10_988_300);
  const twenty = contributions({ monthlySalary: 20 * MINIMUM, ...sept });
  line(twenty, "SUBSISTENCE_FUND", 455_235, 65, 455_300);
  const above = contributions({ monthlySalary: 20 * MINIMUM + 1, ...sept });
  line(above, "SUBSISTENCE_FUND", 525_272, 28, 525_300);
  assert.equal(above.items.find((i) => i.subsystem === "SUBSISTENCE_FUND")?.workerRate, 1.5);
  totals(above, 3_501_811, 10_513_389, 14_015_200);
});

test("integral salary, the 25 minimum wage cap and the 40 % rule", () => {
  const integral = contributions({ monthlySalary: 30_000_000, ...sept, integralSalary: true, exemptEmployer: true });
  assert.deepEqual([integral.socialSecurityBase, integral.payrollBase, integral.exemptionApplied], [21_000_000, 21_000_000, false]);
  totals(integral, 1_890_000, 6_304_700, 8_194_700);

  const high = contributions({ monthlySalary: 60_000_000, ...sept });
  assert.deepEqual([high.socialSecurityBase, high.payrollBase], [43_772_625, 60_000_000]);
  line(high, "SUBSISTENCE_FUND", 656_589, 11, 656_600);
  totals(high, 4_377_262, 14_602_038, 18_979_300);

  const ugpp = contributions({ monthlySalary: 5_000_000, ...sept, nonSalaryPayments: 4_000_000 });
  assert.deepEqual([ugpp.socialSecurityBase, ugpp.payrollBase], [5_400_000, 5_000_000]);
  totals(ugpp, 432_000, 1_585_200, 2_017_200);
  assert.equal(contributions({ monthlySalary: 5_000_000, ...sept, nonSalaryPayments: 3_000_000 }).socialSecurityBase, 5_000_000);
});

test("partial months, pensioners and the 10 minimum wage limit of the exemption", () => {
  const half = contributions({ monthlySalary: MINIMUM, ...sept, days: 15, exemptEmployer: true });
  assert.equal(half.socialSecurityBase, 875_453);
  totals(half, 70_036, 144_864, 214_900);
  const week = contributions({ monthlySalary: MINIMUM, ...sept, days: 7, exemptEmployer: true });
  assert.equal(week.socialSecurityBase, 408_545);
  totals(week, 32_684, 67_716, 100_400);
  const partial = contributions({ monthlySalary: 8_000_000, ...sept, days: 10, riskClass: "V" });
  assert.equal(partial.socialSecurityBase, 2_666_667);
  line(partial, "SOLIDARITY_FUND", 13_333, 67, 13_400);
  totals(partial, 240_000, 972_800, 1_212_800);

  const pensioner = contributions({ monthlySalary: 9_000_000, ...sept, pensioner: true, exemptEmployer: true });
  assert.deepEqual(pensioner.items.map((i) => i.subsystem), ["HEALTH", "OCCUPATIONAL_RISK", "FAMILY_COMPENSATION"]);
  totals(pensioner, 360_000, 407_000, 767_000);

  const ten = contributions({ monthlySalary: 10 * MINIMUM, ...sept, exemptEmployer: true });
  assert.equal(ten.exemptionApplied, false);
  totals(ten, 1_575_814, 5_256_886, 6_832_700);
  const variable = contributions({ monthlySalary: 17_000_000, ...sept, variablePay: 600_000, exemptEmployer: true });
  assert.equal(variable.socialSecurityBase, 17_600_000);
  totals(variable, 1_584_000, 5_283_900, 6_867_900);
});

test("other years, a custom ARL rate and what it refuses", () => {
  const y2024 = contributions({ monthlySalary: 1_300_000, year: 2024, month: 3, riskClass: "II", exemptEmployer: true });
  line(y2024, "OCCUPATIONAL_RISK", 0, 13_600, 13_600);
  totals(y2024, 104_000, 221_600, 325_600);

  const custom = contributions({ monthlySalary: MINIMUM, ...sept, occupationalRiskRate: "0.696", exemptEmployer: true });
  line(custom, "OCCUPATIONAL_RISK", 0, 12_200, 12_200);
  assert.match(custom.items.find((i) => i.subsystem === "OCCUPATIONAL_RISK")!.detail, /0,696 % \(tarifa de la ARL\)/);

  assert.throws(() => contributions({ monthlySalary: MINIMUM, year: 2027, month: 4 }), /2027/);
  assert.throws(() => contributions({ monthlySalary: MINIMUM, year: 2027, month: 1 }));
  assert.throws(() => contributions({ monthlySalary: 20_000_000, ...sept, integralSalary: true }), /13 minimum wages/);
  assert.throws(() => contributions({ monthlySalary: MINIMUM, ...sept, days: 0 }));
  assert.throws(() => contributions({ monthlySalary: MINIMUM, ...sept, days: 31 }));
  assert.throws(() => contributions({ monthlySalary: 0, ...sept }));
  assert.throws(() => contributions({ monthlySalary: MINIMUM, ...sept, occupationalRiskRate: 9 }));
});
