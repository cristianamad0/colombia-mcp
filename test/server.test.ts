import { strict as assert } from "node:assert";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "../src/server.js";

async function connect() {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const server = createServer();
  const client = new Client({ name: "test", version: "0.0.0" });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return { client, server };
}

function text(result: unknown): string {
  const content = (result as { content: Array<{ type: string; text: string }> }).content;
  return content[0]?.text ?? "";
}

test("lists every tool as read-only", async () => {
  const { client, server } = await connect();
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), [
    "colombia_add_business_days",
    "colombia_amount_in_words",
    "colombia_business_days_between",
    "colombia_contributions",
    "colombia_cufe",
    "colombia_days360",
    "colombia_departments",
    "colombia_dismissal_compensation",
    "colombia_holidays",
    "colombia_is_business_day",
    "colombia_labor_rules",
    "colombia_minimum_wage",
    "colombia_municipalities",
    "colombia_next_holidays",
    "colombia_nit",
    "colombia_payroll_provisions",
    "colombia_settlement",
    "colombia_shift_pay",
  ]);
  for (const tool of tools) assert.equal(tool.annotations?.readOnlyHint, true, tool.name);
  await client.close();
  await server.close();
});

test("calls tools end to end", async () => {
  const { client, server } = await connect();

  const nit = JSON.parse(text(await client.callTool({ name: "colombia_nit", arguments: { nit: "800197268" } })));
  assert.equal(nit.checkDigit, 4);

  const words = JSON.parse(
    text(await client.callTool({ name: "colombia_amount_in_words", arguments: { amount: "2000000", style: "notarial" } })),
  );
  assert.equal(words.words, "DOS MILLONES DE PESOS M/CTE ($2.000.000,oo)");

  const day = JSON.parse(text(await client.callTool({ name: "colombia_is_business_day", arguments: { date: "2027-07-12" } })));
  assert.equal(day.isBusinessDay, false);
  assert.equal(day.weekday, "lunes");
  assert.equal(day.holidays[0].name, "Nuestra Señora del Rosario de Chiquinquirá");

  const mun = JSON.parse(text(await client.callTool({ name: "colombia_municipalities", arguments: { name: "leticia" } })));
  assert.equal(mun[0].code, "91001");

  const shift = JSON.parse(
    text(
      await client.callTool({
        name: "colombia_shift_pay",
        arguments: {
          periods: [{ start: "2026-08-03T10:00", end: "2026-08-03T21:00" }],
          ordinaryHours: 8,
          monthlySalary: 1750905,
        },
      }),
    ),
  );
  assert.equal(shift.pay.additionalPay, 39603.8);

  const invoice = JSON.parse(
    text(
      await client.callTool({
        name: "colombia_cufe",
        arguments: {
          kind: "cufe",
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
          environment: "1",
          key: "693ff6f2a553c3646a063436fd4dd9ded0311471",
        },
      }),
    ),
  );
  assert.equal(invoice.cufe.slice(0, 16), "8bb918b19ba22a69");
  assert.ok(!JSON.stringify(invoice).includes("693ff6f2a553"), "the key is not echoed back");

  const liquidacion = JSON.parse(
    text(
      await client.callTool({
        name: "colombia_settlement",
        arguments: {
          hireDate: "2025-02-03",
          endDate: "2026-09-15",
          monthlySalary: 1750905,
          vacationDaysTaken: 15,
          unpaidSalarySince: "2026-09-01",
          dismissedWithoutJustCause: { type: "indefinite" },
        },
      }),
    ),
  );
  assert.equal(liquidacion.total, 5_970_010);

  const aportes = JSON.parse(
    text(
      await client.callTool({
        name: "colombia_contributions",
        arguments: { monthlySalary: 1750905, year: 2026, month: 9, exemptEmployer: true },
      }),
    ),
  );
  assert.equal(aportes.total, 429_600);
  assert.equal(aportes.worker, 140_072);

  const wage = JSON.parse(text(await client.callTool({ name: "colombia_minimum_wage", arguments: { year: 2026 } })));
  assert.equal(wage.transportAllowance, 249_095);

  const bad = await client.callTool({ name: "colombia_holidays", arguments: { year: 1900 } });
  assert.equal(bad.isError, true);

  await client.close();
  await server.close();
});
