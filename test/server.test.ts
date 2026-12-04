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
    "colombia_departments",
    "colombia_holidays",
    "colombia_is_business_day",
    "colombia_labor_rules",
    "colombia_municipalities",
    "colombia_next_holidays",
    "colombia_nit",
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

  const bad = await client.callTool({ name: "colombia_holidays", arguments: { year: 1900 } });
  assert.equal(bad.isError, true);

  await client.close();
  await server.close();
});
