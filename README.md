# colombia-mcp

[![CI](https://github.com/cristianamad0/colombia-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/cristianamad0/colombia-mcp/actions/workflows/ci.yml) [![npm](https://img.shields.io/npm/v/colombia-mcp)](https://www.npmjs.com/package/colombia-mcp) [![colombia-mcp en Glama](https://glama.ai/mcp/servers/cristianamad0/colombia-mcp/badges/score.svg)](https://glama.ai/mcp/servers/cristianamad0/colombia-mcp) [![OpenSSF Best Practices](https://www.bestpractices.dev/projects/18328/badge)](https://www.bestpractices.dev/projects/18328)

Servidor **MCP** (Model Context Protocol) con herramientas para Colombia. Sirve para que Claude u otro asistente de IA **consulte un dato exacto en vez de calcularlo de memoria**: festivos, días hábiles, dígito de verificación del NIT, valores en letras, municipios del DANE, recargos laborales, prestaciones sociales, liquidaciones y el CUFE de la factura electrónica.

Así la respuesta es correcta y además más barata: una llamada a una herramienta cuesta muchos menos tokens que razonar un calendario de festivos o una liquidación paso a paso.

| Herramienta | Qué hace |
| --- | --- |
| `colombia_holidays` | Festivos de un año (Ley Emiliani + Ley 2578 de 2026). |
| `colombia_next_holidays` | Próximos festivos desde una fecha. |
| `colombia_is_business_day` | Si una fecha es hábil y qué festivo cae. |
| `colombia_add_business_days` | Sumar o restar días hábiles (plazos). |
| `colombia_business_days_between` | Contar días hábiles entre dos fechas. |
| `colombia_nit` | Dígito de verificación del NIT o validación de un NIT con DV. |
| `colombia_amount_in_words` | Valor en letras: normal, cheque o notarial (`M/CTE ($2.000.000,oo)`). |
| `colombia_departments` | Los 33 departamentos con código DANE. |
| `colombia_municipalities` | Municipios por código, por departamento o por nombre sin tildes. |
| `colombia_labor_rules` | Jornada, divisor, hora nocturna y recargo dominical vigentes en una fecha. |
| `colombia_shift_pay` | Clasifica un turno (diurno/nocturno, dominical, extra) y lo liquida. |
| `colombia_settlement` | Liquidación del contrato: salario pendiente, cesantías, intereses, prima, vacaciones e indemnización, con la fórmula de cada línea. |
| `colombia_dismissal_compensation` | Indemnización por despido sin justa causa (art. 64 CST) para contrato indefinido, fijo u obra o labor. |
| `colombia_payroll_provisions` | Provisiones mensuales de cesantías, intereses, prima y vacaciones. |
| `colombia_contributions` | Aportes del mes en la PILA (salud, pensión, Fondo de Solidaridad, ARL, caja, ICBF y SENA), separados entre trabajador y empleador. |
| `colombia_minimum_wage` | Salario mínimo y auxilio de transporte de un año (2018 a 2026) y sus topes. |
| `colombia_days360` | Días entre dos fechas con meses de 30, como en la nómina. |
| `colombia_cufe` | CUFE o CUDE de un documento electrónico, igual al anexo técnico de la DIAN. No devuelve la clave. |

Todas son de solo lectura, funcionan sin internet y no guardan datos.

## Instalación

Requiere Node.js 20 o superior.

### Claude Desktop

En `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "colombia": {
      "command": "npx",
      "args": ["-y", "colombia-mcp"]
    }
  }
}
```

### Claude Code

```bash
claude mcp add colombia -- npx -y colombia-mcp
```

### Otros clientes

Cualquier cliente MCP que use stdio: el comando es `npx -y colombia-mcp`.

## Ejemplos de preguntas

- "¿Qué festivos hay en Colombia en julio de 2027?"
- "Si radico hoy, ¿cuál es el plazo de 10 días hábiles?"
- "¿Cuál es el DV del NIT 900123456?"
- "Escribe $3.250.000 en letras para una promesa de compraventa."
- "¿Cuánto se paga a alguien con salario mínimo que trabajó el domingo 2 de agosto de 2026 de 1 p. m. a 10 p. m.?"
- "Liquida a una persona con salario de $2.500.000 que entró el 3 de febrero de 2025 y la despidieron sin justa causa el 15 de septiembre de 2026."
- "¿Cuánto debo provisionar al mes por un trabajador con salario mínimo?"
- "¿Cuánto pago de seguridad social en septiembre por un empleado de $3.000.000, riesgo I, si mi empresa está exonerada?"
- "Calcula el CUFE de esta factura" (con los datos del XML y la clave técnica).

## También como librería

```js
import { holidaysOf, nitCheckDigit, pesosToWords, settlement, cufe } from "colombia-mcp";

pesosToWords("2500000");   // "dos millones quinientos mil pesos"
nitCheckDigit("800197268"); // 4
settlement({ hireDate: "2026-01-01", endDate: "2026-12-31", monthlySalary: "1750905" }).total;
```

## Para Java

Las mismas reglas existen como librerías Java sin dependencias: [festivos-colombia](https://github.com/cristianamad0/festivos-colombia), [nit-colombia](https://github.com/cristianamad0/nit-colombia), [valor-en-letras](https://github.com/cristianamad0/valor-en-letras), [divipola-colombia](https://github.com/cristianamad0/divipola-colombia), [recargos-colombia](https://github.com/cristianamad0/recargos-colombia), [prestaciones-colombia](https://github.com/cristianamad0/prestaciones-colombia) y [cufe-colombia](https://github.com/cristianamad0/cufe-colombia). Las pruebas de este paquete usan los mismos casos que las de Java, y las dos versiones dan el mismo resultado en 4.000 liquidaciones al azar.

## Avisos

- Los cálculos laborales no son asesoría legal.
- El CUFE solo prueba que los datos no cambiaron; la factura es válida cuando la DIAN la valida. La clave técnica se usa en tu equipo y no sale en la respuesta.
- Un DV de NIT correcto no prueba que el NIT exista en el RUT.

## Seguridad

[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/cristianamad0/colombia-mcp/badge)](https://scorecard.dev/viewer/?uri=github.com/cristianamad0/colombia-mcp)

[CodeQL](https://codeql.github.com) revisa el código y los workflows en cada pull request y cada semana, y [OpenSSF Scorecard](https://scorecard.dev) revisa las prácticas del repositorio. Las acciones de GitHub están fijadas por SHA y Dependabot las mantiene al día. Para reportar una vulnerabilidad, mira [SECURITY.md](SECURITY.md).

## Licencias

- **Código:** [MIT](LICENSE).
- **Datos DIVIPOLA** (`data/divipola.csv`): DANE, bajo CC BY-SA 4.0. Mira [NOTICE](NOTICE).

---

## English

MCP server with Colombian tools for AI assistants: public holidays, business days, NIT check digit, peso amounts in Spanish words, DANE municipalities, labor surcharges by date, employment settlements, monthly social security contributions (PILA) and the DIAN CUFE. All tools are read-only and work offline. Install with `npx -y colombia-mcp`.
