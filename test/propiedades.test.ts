// Pruebas de propiedades: cada regla se revisa con miles de casos generados al azar, con una
// semilla fija para que cualquier falla se pueda repetir.
import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  addBusinessDays,
  businessDaysBetween,
  easterSunday,
  formatDate,
  formatNit,
  holidaysOf,
  isBusinessDay,
  isHoliday,
  MAX,
  MAX_YEAR,
  MIN_YEAR,
  nitCheckDigit,
  numberToWords,
  numberToWordsBeforeNoun,
  validateNit,
} from "../src/lib/index.js";

const SEMILLA = 20261218;

/** Generador pseudoaleatorio con semilla (mulberry32), para repetir cualquier falla. */
function azar(semilla: number): () => number {
  let estado = semilla >>> 0;
  return () => {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let t = estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function entero(r: () => number, desde: number, hasta: number): number {
  return desde + Math.floor(r() * (hasta - desde));
}

function cifras(r: () => number, largo: number): string {
  let texto = "";
  for (let i = 0; i < largo; i++) {
    texto += String(entero(r, 0, 10));
  }
  return texto;
}

test("el dígito de verificación coincide con el algoritmo de la DIAN", () => {
  const pesos = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];
  const r = azar(SEMILLA);
  for (let i = 0; i < 20_000; i++) {
    const nit = cifras(r, entero(r, 1, 16));
    let suma = 0;
    for (let p = 0; p < nit.length; p++) {
      suma += Number(nit[nit.length - 1 - p]) * pesos[p]!;
    }
    const resto = suma % 11;
    const esperado = resto > 1 ? 11 - resto : resto;
    assert.equal(nitCheckDigit(nit), esperado, nit);
    const formateado = formatNit(nit);
    assert.equal(validateNit(formateado).valid, true, formateado);
    const otro = (esperado + entero(r, 1, 10)) % 10;
    assert.equal(validateNit(`${nit}-${otro}`).valid, false, `${nit}-${otro}`);
  }
});

test("validar un texto cualquiera nunca lanza error", () => {
  const piezas = "0123456789.- abc\t\n-–";
  const r = azar(SEMILLA + 1);
  for (let i = 0; i < 20_000; i++) {
    let texto = "";
    for (let c = entero(r, 0, 25); c > 0; c--) {
      texto += piezas[entero(r, 0, piezas.length)];
    }
    const resultado = validateNit(texto);
    assert.equal(typeof resultado.valid, "boolean", JSON.stringify(texto));
  }
});

test("cada año tiene sus festivos ordenados, dentro del año y en lunes si se trasladan", () => {
  const r = azar(SEMILLA + 2);
  for (let i = 0; i < 3_000; i++) {
    const anio = entero(r, MIN_YEAR, Math.min(MAX_YEAR, 2200) + 1);
    const festivos = holidaysOf(anio);
    // 18 por la Ley Emiliani, y 19 desde que la Ley 2578 de 2026 sumó el 9 de julio.
    assert.equal(festivos.length, anio >= 2026 ? 19 : 18, `festivos de ${anio}`);
    for (let f = 0; f < festivos.length; f++) {
      const festivo = festivos[f]!;
      assert.equal(festivo.date.slice(0, 4), String(anio), festivo.date);
      assert.equal(isHoliday(festivo.date), true, festivo.date);
      if (festivo.moved) {
        assert.equal(new Date(`${festivo.date}T00:00:00Z`).getUTCDay(), 1, festivo.date);
      }
      if (f > 0) {
        assert.ok(festivos[f - 1]!.date <= festivo.date, festivo.date);
      }
    }
    const pascua = formatDate(easterSunday(anio));
    assert.equal(new Date(`${pascua}T00:00:00Z`).getUTCDay(), 0, pascua);
    assert.ok(pascua >= `${anio}-03-22` && pascua <= `${anio}-04-25`, pascua);
  }
});

test("sumar días hábiles cae en un día hábil y se cuenta igual de vuelta", () => {
  const r = azar(SEMILLA + 3);
  for (let i = 0; i < 2_000; i++) {
    const desde = formatDate(new Date(Date.UTC(entero(r, 1990, 2100), 0, 1) + entero(r, 0, 365) * 86_400_000));
    const dias = entero(r, 0, 120);
    const hasta = addBusinessDays(desde, dias);
    if (dias > 0) {
      assert.equal(isBusinessDay(hasta), true, `${desde} + ${dias} = ${hasta}`);
    }
    const siguiente = (fecha: string) => formatDate(new Date(Date.parse(`${fecha}T00:00:00Z`) + 86_400_000));
    assert.equal(businessDaysBetween(siguiente(desde), siguiente(hasta)), dias, `${desde} + ${dias} = ${hasta}`);
    if (isBusinessDay(desde)) {
      assert.equal(addBusinessDays(hasta, -dias), desde, `${hasta} - ${dias}`);
    }
  }
});

const PALABRAS: Record<string, bigint> = {
  cero: 0n, un: 1n, uno: 1n, dos: 2n, tres: 3n, cuatro: 4n, cinco: 5n, seis: 6n, siete: 7n,
  ocho: 8n, nueve: 9n, diez: 10n, once: 11n, doce: 12n, trece: 13n, catorce: 14n, quince: 15n,
  dieciséis: 16n, diecisiete: 17n, dieciocho: 18n, diecinueve: 19n, veinte: 20n, veintiún: 21n,
  veintiuno: 21n, veintidós: 22n, veintitrés: 23n, veinticuatro: 24n, veinticinco: 25n,
  veintiséis: 26n, veintisiete: 27n, veintiocho: 28n, veintinueve: 29n, treinta: 30n,
  cuarenta: 40n, cincuenta: 50n, sesenta: 60n, setenta: 70n, ochenta: 80n, noventa: 90n,
  cien: 100n, ciento: 100n, doscientos: 200n, trescientos: 300n, cuatrocientos: 400n,
  quinientos: 500n, seiscientos: 600n, setecientos: 700n, ochocientos: 800n, novecientos: 900n,
};

/** Lee de vuelta el número escrito en palabras, sin usar la librería. */
function leer(texto: string): bigint {
  const partes = texto.split(" ");
  let signo = 1n;
  if (partes[0] === "menos") {
    signo = -1n;
    partes.shift();
  }
  let billones = 0n;
  let millones = 0n;
  let miles = 0n;
  let grupo = 0n;
  for (const palabra of partes) {
    if (palabra === "y") {
      continue;
    } else if (palabra === "mil") {
      miles += (grupo === 0n ? 1n : grupo) * 1_000n;
      grupo = 0n;
    } else if (palabra === "millón" || palabra === "millones") {
      millones += (miles + grupo) * 1_000_000n;
      miles = 0n;
      grupo = 0n;
    } else if (palabra === "billón" || palabra === "billones") {
      billones = (millones + miles + grupo) * 1_000_000_000_000n;
      millones = 0n;
      miles = 0n;
      grupo = 0n;
    } else {
      const valor = PALABRAS[palabra];
      assert.notEqual(valor, undefined, `palabra desconocida '${palabra}' en: ${texto}`);
      grupo += valor!;
    }
  }
  return signo * (billones + millones + miles + grupo);
}

test("lo que escribe en palabras se lee de vuelta al mismo número", () => {
  const r = azar(SEMILLA + 4);
  for (let i = 0; i < 20_000; i++) {
    const largo = entero(r, 1, 19);
    let n = BigInt(cifras(r, largo));
    if (n > MAX) {
      n = MAX;
    }
    if (entero(r, 0, 10) === 0) {
      n = -n;
    }
    const palabras = numberToWords(n);
    assert.match(palabras, /^[a-záéíóúñ]+( [a-záéíóúñ]+)*$/, `${n}`);
    assert.equal(leer(palabras), n, `${n} -> ${palabras}`);
    assert.equal(leer(numberToWordsBeforeNoun(n)), n, `${n}`);
  }
});
