# Changelog

## Sin publicar

- Pruebas de propiedades con miles de casos al azar y semilla fija, piso de cobertura que hace fallar el build si baja, y una tabla de promesas y cómo se comprueban en el README. No cambia el código publicado.

## 0.3.0

- Herramienta nueva `colombia_contributions`: aportes del mes a seguridad social y parafiscales, como van en la PILA. Salud, pensión, Fondo de Solidaridad Pensional, ARL por clase de riesgo, caja de compensación, ICBF y SENA, separados entre trabajador y empleador.
- IBC con la regla del 40 % de la Ley 1393 de 2010, mínimo de un salario mínimo proporcional a los días, tope de 25 SMMLV y 70 % del salario integral. Exoneración del art. 114-1 del Estatuto Tributario y pensionados.
- Redondeo de la PILA: el IBC al peso superior y cada aporte al múltiplo de 100 superior. Mismas reglas y mismos resultados que `Contributions` de prestaciones-colombia 0.2.0.
- En la librería: `contributions`. Rechaza periodos desde abril de 2027, cuando la Ley 2381 de 2024 cambia el Fondo de Solidaridad.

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
