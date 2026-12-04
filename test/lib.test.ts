import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  addBusinessDays,
  businessDaysBetween,
  classifyShift,
  departments,
  easterSunday,
  formatDate,
  formatNit,
  holidaysOf,
  laborRules,
  municipalities,
  municipalitiesOf,
  municipalityByCode,
  nitCheckDigit,
  numberToWords,
  payShift,
  pesosToWords,
  searchMunicipalities,
  upcomingHolidays,
  validateNit,
} from "../src/lib/index.js";

const dates = (year: number) => [...new Set(holidaysOf(year).map((h) => h.date))];

test("holidays 2026 and 2027 match the published calendars", () => {
  assert.deepEqual(dates(2026), [
    "2026-01-01", "2026-01-12", "2026-03-23", "2026-04-02", "2026-04-03", "2026-05-01",
    "2026-05-18", "2026-06-08", "2026-06-15", "2026-06-29", "2026-07-13", "2026-07-20",
    "2026-08-07", "2026-08-17", "2026-10-12", "2026-11-02", "2026-11-16", "2026-12-08",
    "2026-12-25",
  ]);
  assert.deepEqual(dates(2027), [
    "2027-01-01", "2027-01-11", "2027-03-22", "2027-03-25", "2027-03-26", "2027-05-01",
    "2027-05-10", "2027-05-31", "2027-06-07", "2027-07-05", "2027-07-12", "2027-07-20",
    "2027-08-07", "2027-08-16", "2027-10-18", "2027-11-01", "2027-11-15", "2027-12-08",
    "2027-12-25",
  ]);
  assert.equal(holidaysOf(2025).length, 18);
  assert.equal(formatDate(easterSunday(2038)), "2038-04-25");
  assert.deepEqual(upcomingHolidays("2026-12-26", 2).map((h) => h.date), ["2027-01-01", "2027-01-11"]);
});

test("business days", () => {
  assert.equal(addBusinessDays("2027-03-19", 1), "2027-03-23");
  assert.equal(addBusinessDays("2026-03-24", -1), "2026-03-20");
  assert.equal(businessDaysBetween("2027-03-01", "2027-04-01"), 20);
  assert.equal(businessDaysBetween("2026-04-01", "2026-03-01"), -21);
});

test("NIT check digit", () => {
  assert.equal(nitCheckDigit("800197268"), 4);
  assert.equal(nitCheckDigit("899.999.068"), 1);
  assert.equal(nitCheckDigit("890903938"), 8);
  assert.equal(formatNit("800197268"), "800.197.268-4");
  assert.equal(validateNit("800.197.268-4").valid, true);
  assert.equal(validateNit("800197268-5").expectedCheckDigit, 4);
  assert.equal(validateNit("8001972684").valid, false);
});

test("amounts in words", () => {
  assert.equal(numberToWords(21), "veintiuno");
  assert.equal(numberToWords(21_000), "veintiún mil");
  assert.equal(numberToWords(1_500_000_000), "mil quinientos millones");
  assert.equal(numberToWords(999_999_999_999_999_999n).split(" ").length > 10, true);
  assert.equal(pesosToWords("2500000"), "dos millones quinientos mil pesos");
  assert.equal(pesosToWords("1000000"), "un millón de pesos");
  assert.equal(pesosToWords("101"), "ciento un pesos");
  assert.equal(pesosToWords("1250.50"), "mil doscientos cincuenta pesos con cincuenta centavos");
  assert.equal(pesosToWords("0.01"), "cero pesos con un centavo");
  assert.equal(
    pesosToWords("250000000", { letterCase: "upper", suffix: "M/CTE", amountInFigures: true }),
    "DOSCIENTOS CINCUENTA MILLONES DE PESOS M/CTE ($250.000.000,oo)",
  );
  assert.equal(pesosToWords("1250.05", { centsAsFraction: true }), "mil doscientos cincuenta pesos con 05/100");
  assert.throws(() => pesosToWords("1.005"));
});

test("DIVIPOLA", () => {
  assert.equal(departments().length, 33);
  assert.equal(municipalities().length, 1122);
  assert.equal(municipalitiesOf("05").length, 125);
  assert.equal(municipalityByCode("5001")?.name, "MEDELLÍN");
  assert.equal(searchMunicipalities("bogota")[0]?.code, "11001");
  assert.equal(searchMunicipalities("el carmen de viboral", "antioquia")[0]?.code, "05148");
});

test("labor rules by date", () => {
  assert.equal(laborRules("2026-07-14").monthlyHoursDivisor, 220);
  assert.equal(laborRules("2026-07-15").monthlyHoursDivisor, 210);
  assert.equal(laborRules("2025-12-24").nightStart, "21:00");
  assert.equal(laborRules("2025-12-25").nightStart, "19:00");
  assert.equal(laborRules("2027-07-01").sundayHolidaySurcharge, 1.0);
  assert.throws(() => laborRules("2022-12-31"));
});

/** Same cases and expected amounts as recargos-colombia (computed with Python's decimal). */
test("shift pay", () => {
  const salary = 1_750_905;
  const sunday = classifyShift(
    [
      { start: "2026-08-02T13:00", end: "2026-08-02T17:00" },
      { start: "2026-08-02T18:00", end: "2026-08-02T22:00" },
    ],
    8,
  );
  const sundayPay = payShift(sunday, salary);
  assert.equal(sundayPay.hoursByType.SUNDAY_HOLIDAY_DAY, 5);
  assert.equal(sundayPay.hoursByType.SUNDAY_HOLIDAY_NIGHT, 3);
  assert.equal(sundayPay.additionalPay, 68785.55);
  assert.equal(sundayPay.valueOfAllHours, 135486.7);

  const monday = classifyShift([{ start: "2026-08-03T10:00", end: "2026-08-03T21:00" }], 8);
  assert.deepEqual(
    monday.map((s) => [s.start.slice(11), s.end.slice(11), s.type]),
    [
      ["10:00", "18:00", "ORDINARY_DAY"],
      ["18:00", "19:00", "OVERTIME_DAY"],
      ["19:00", "21:00", "OVERTIME_NIGHT"],
    ],
  );
  assert.equal(payShift(monday, salary).additionalPay, 39603.8);

  const midnight = payShift(classifyShift([{ start: "2026-08-15T20:00", end: "2026-08-16T04:00" }], 8), salary);
  assert.equal(midnight.additionalPay, 53360.91);

  const june = payShift(classifyShift([{ start: "2027-06-27T10:00", end: "2027-06-27T14:00" }], 4), salary);
  const july = payShift(classifyShift([{ start: "2027-07-04T10:00", end: "2027-07-04T14:00" }], 4), salary);
  assert.equal(june.additionalPay, 30015.51);
  assert.equal(july.additionalPay, 33350.57);
  assert.throws(() =>
    classifyShift(
      [
        { start: "2026-08-03T08:00", end: "2026-08-03T12:00" },
        { start: "2026-08-03T11:00", end: "2026-08-03T14:00" },
      ],
      8,
    ),
  );
});
