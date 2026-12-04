# colombia-mcp

[![CI](https://github.com/cristianamad0/colombia-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/cristianamad0/colombia-mcp/actions/workflows/ci.yml) [![npm](https://img.shields.io/npm/v/colombia-mcp)](https://www.npmjs.com/package/colombia-mcp)

Servidor **MCP** (Model Context Protocol) con herramientas para Colombia. Sirve para que Claude u otro asistente de IA **consulte un dato exacto en vez de calcularlo de memoria**: festivos, días hábiles, dígito de verificación del NIT, valores en letras, municipios del DANE y recargos laborales.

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

## También como librería

```js
import { holidaysOf, nitCheckDigit, pesosToWords, searchMunicipalities } from "colombia-mcp";

pesosToWords("2500000");   // "dos millones quinientos mil pesos"
nitCheckDigit("800197268"); // 4
```

## Para Java

Las mismas reglas existen como librerías Java sin dependencias: [festivos-colombia](https://github.com/cristianamad0/festivos-colombia), [nit-colombia](https://github.com/cristianamad0/nit-colombia), [valor-en-letras](https://github.com/cristianamad0/valor-en-letras), [divipola-colombia](https://github.com/cristianamad0/divipola-colombia) y [recargos-colombia](https://github.com/cristianamad0/recargos-colombia).

## Avisos

- Los cálculos laborales no son asesoría legal.
- Un DV de NIT correcto no prueba que el NIT exista en el RUT.

## Licencias

- **Código:** [MIT](LICENSE).
- **Datos DIVIPOLA** (`data/divipola.csv`): DANE, bajo CC BY-SA 4.0. Mira [NOTICE](NOTICE).

---

## English

MCP server with Colombian tools for AI assistants: public holidays, business days, NIT check digit, peso amounts in Spanish words, DANE municipalities and labor surcharges by date. All tools are read-only and work offline. Install with `npx -y colombia-mcp`.
