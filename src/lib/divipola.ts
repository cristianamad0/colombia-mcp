/**
 * Departments and municipalities of Colombia with DANE codes (DIVIPOLA).
 * Data: DANE, "DIVIPOLA- Códigos municipios" (datos.gov.co, gdxc-w37w), updated 2025-01-24, CC BY-SA 4.0.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const DIVIPOLA_SOURCE =
  'DANE, "DIVIPOLA- Códigos municipios" (datos.gov.co, gdxc-w37w), updated 2025-01-24, CC BY-SA 4.0';

export type MunicipalityType = "MUNICIPALITY" | "NON_MUNICIPALIZED_AREA" | "ISLAND";

export interface Department {
  code: string;
  name: string;
}

export interface Municipality {
  code: string;
  name: string;
  departmentCode: string;
  departmentName: string;
  type: MunicipalityType;
  latitude: number;
  longitude: number;
}

const TYPES: Record<string, MunicipalityType> = {
  Municipio: "MUNICIPALITY",
  "Área no municipalizada": "NON_MUNICIPALIZED_AREA",
  Isla: "ISLAND",
};

let loaded: { departments: Department[]; municipalities: Municipality[] } | undefined;

function data() {
  if (loaded) return loaded;
  // dist/src/lib/divipola.js → ../../../data/divipola.csv (package root)
  const file = fileURLToPath(new URL("../../../data/divipola.csv", import.meta.url));
  const lines = readFileSync(file, "utf8").split(/\r?\n/).filter((l) => l.trim() !== "");
  if (!lines[0]?.startsWith("cod_mpio;")) throw new Error("Unexpected DIVIPOLA header");
  const departments = new Map<string, Department>();
  const municipalities: Municipality[] = [];
  for (const line of lines.slice(1)) {
    const [code, depCode, depName, name, type, lat, lon] = line.split(";");
    if (!code || !depCode || !depName || !name || !type || !lat || !lon) {
      throw new Error(`Malformed DIVIPOLA line: ${line}`);
    }
    if (!departments.has(depCode)) departments.set(depCode, { code: depCode, name: depName });
    const mtype = TYPES[type];
    if (!mtype) throw new Error(`Unknown DIVIPOLA type: ${type}`);
    municipalities.push({
      code,
      name,
      departmentCode: depCode,
      departmentName: depName,
      type: mtype,
      latitude: Number(lat),
      longitude: Number(lon),
    });
  }
  loaded = { departments: [...departments.values()], municipalities };
  return loaded;
}

/** Lowercase, no accents or punctuation: "Bogotá, D.C." → "bogota dc". */
export function nameKey(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function departments(): Department[] {
  return data().departments;
}

export function municipalities(): Municipality[] {
  return data().municipalities;
}

export function municipalityByCode(code: string): Municipality | undefined {
  const padded = code.trim().padStart(5, "0");
  return data().municipalities.find((m) => m.code === padded);
}

export function municipalitiesOf(departmentCode: string): Municipality[] {
  const padded = departmentCode.trim().padStart(2, "0");
  return data().municipalities.filter((m) => m.departmentCode === padded);
}

/** Accent-insensitive search: exact name first, then prefix, then contains; optional department filter. */
export function searchMunicipalities(text: string, department?: string, limit = 20): Municipality[] {
  const key = nameKey(text);
  if (!key) return [];
  const depKey = department ? nameKey(department) : undefined;
  const exact: Municipality[] = [];
  const prefix: Municipality[] = [];
  const contains: Municipality[] = [];
  for (const m of data().municipalities) {
    if (depKey && nameKey(m.departmentName) !== depKey && m.departmentCode !== department?.trim().padStart(2, "0")) {
      continue;
    }
    const name = nameKey(m.name);
    if (name === key) exact.push(m);
    else if (name.startsWith(key)) prefix.push(m);
    else if (name.includes(key)) contains.push(m);
  }
  return [...exact, ...prefix, ...contains].slice(0, limit);
}
