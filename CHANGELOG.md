# Changelog

## 0.2.0

- Herramientas nuevas: `colombia_settlement` (liquidación del contrato), `colombia_dismissal_compensation` (art. 64 CST), `colombia_payroll_provisions`, `colombia_minimum_wage` (2018 a 2026), `colombia_days360` y `colombia_cufe` (CUFE y CUDE de la DIAN).
- Las mismas funciones en la librería: `settlement`, `dismissalCompensation`, `monthlyProvisions`, `severance`, `serviceBonus`, `vacationPay`, `days360`, `wageParameters`, `cufe`, `cude`, `softwareSecurityCode`.
- El servidor reporta la versión correcta (decía 0.1.0).
- La descripción para el registro de MCP queda en 100 caracteres, el máximo que acepta; una prueba lo vigila. El workflow de publicación se puede repetir sin volver a subir a npm una versión que ya está.

## 0.1.1

- Se publica también en el registro oficial de MCP (`io.github.cristianamad0/colombia-mcp`).
- Lee los datos del DANE con saltos de línea de Windows o de Linux.
- Compila con TypeScript 7.

## 0.1.0

Primera versión: 11 herramientas MCP de solo lectura (festivos, días hábiles, NIT, valor en letras, DIVIPOLA, reglas laborales y liquidación de turnos) y las mismas funciones como librería de JavaScript.
