/**
 * Legal monthly minimum wage (SMMLV) and transport allowance ("auxilio de transporte") by year, as
 * fixed each December by decree. Same values as the Java library prestaciones-colombia.
 */

export interface WageParameters {
  year: number;
  /** Monthly minimum wage in pesos. */
  minimumWage: number;
  /** Monthly transport allowance in pesos. */
  transportAllowance: number;
}

const TABLE: Array<[number, number, number]> = [
  [2018, 781_242, 88_211],
  [2019, 828_116, 97_032],
  [2020, 877_803, 102_854],
  [2021, 908_526, 106_454],
  [2022, 1_000_000, 117_172],
  [2023, 1_160_000, 140_606],
  [2024, 1_300_000, 162_000],
  [2025, 1_423_500, 200_000],
  [2026, 1_750_905, 249_095],
];

export const WAGES: Record<number, WageParameters> = Object.fromEntries(
  TABLE.map(([year, minimumWage, transportAllowance]) => [year, { year, minimumWage, transportAllowance }]),
);

export const FIRST_WAGE_YEAR = TABLE[0]![0];
export const LAST_WAGE_YEAR = TABLE[TABLE.length - 1]![0];

/** Monthly minimum wage by year. */
export const MINIMUM_WAGE: Record<number, number> = Object.fromEntries(
  TABLE.map(([year, minimumWage]) => [year, minimumWage]),
);

/** Returns the values of a year, or throws if this version does not know it. */
export function wageParameters(year: number): WageParameters {
  const wages = WAGES[year];
  if (!wages) {
    throw new Error(
      `colombia-mcp does not know the minimum wage of ${year} (it knows ${FIRST_WAGE_YEAR} to ${LAST_WAGE_YEAR}). ` +
        `Pass minimumWage and transportAllowance for that year.`,
    );
  }
  return wages;
}
