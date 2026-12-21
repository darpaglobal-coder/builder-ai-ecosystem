import test from "node:test";
import assert from "node:assert/strict";
import worker, { parseScientific, addValues, multiplyValues, compareValues, serialize } from "../worker.js";

test("parses huge and tiny exponents without Number conversion", () => {
  assert.equal(serialize(parseScientific("1e100000")).scientific, "1e100000");
  assert.equal(serialize(parseScientific("1e-100000")).scientific, "1e-100000");
  assert.equal(serialize(parseScientific("-12.50e4")).scientific, "-1.25e5");
});
test("exact addition, multiplication, signs and cancellation", () => {
  assert.equal(serialize(addValues(parseScientific("1.25"), parseScientific("2.75"))).scientific, "4");
  assert.equal(serialize(multiplyValues(parseScientific("-3.5"), parseScientific("2"))).scientific, "-7");
  assert.equal(serialize(addValues(parseScientific("99"), parseScientific("-99"))).scientific, "0");
});
test("compares large magnitudes", () => {
  assert.equal(compareValues(parseScientific("9e999999"), parseScientific("1e1000000")), -1);
  assert.equal(compareValues(parseScientific("-1e1000000"), parseScientific("-9e999999")), -1);
});
test("rejects malformed and out-of-range inputs", () => {
  assert.throws(() => parseScientific("Infinity"));
  assert.throws(() => parseScientific("1e1000000001"));
});
test("worker API exposes health and arithmetic", async () => {
  const health = await worker.fetch(new Request("https://local.test/api/health"));
  assert.equal(health.status, 200);
  const response = await worker.fetch(new Request("https://local.test/api/compute", { method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify({operation:"multiply",left:"1e100000",right:"2.5e-40"}) }));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.result.scientific, "2.5e99960");
});
test("benchmark enforces bounded iterations", async () => {
  const denied = await worker.fetch(new Request("https://local.test/api/jobs/run", { method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify({task:"numeric-benchmark",iterations:5001}) }));
  assert.equal(denied.status, 400);
});
