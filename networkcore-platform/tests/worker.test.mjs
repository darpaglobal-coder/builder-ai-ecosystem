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

test("stress: 5,000 deterministic arithmetic and comparison cases", () => {
  let seed = 0x12345678;
  const random = (n) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed % n; };
  for (let i = 0; i < 5000; i++) {
    const ca = BigInt(random(2000001) - 1000000);
    const cb = BigInt(random(2000001) - 1000000);
    const pa = BigInt(random(41) - 20);
    const pb = BigInt(random(41) - 20);
    const a = parseScientific(ca.toString() + "e" + pa);
    const b = parseScientific(cb.toString() + "e" + pb);
    const low = pa < pb ? pa : pb;
    const exactA = ca * 10n ** (pa - low);
    const exactB = cb * 10n ** (pb - low);
    const exactSum = exactA + exactB;
    const expectedSum = parseScientific(exactSum.toString() + "e" + low);
    assert.equal(compareValues(addValues(a, b), expectedSum), 0, "addition case " + i);
    const exactProduct = ca * cb;
    const expectedProduct = parseScientific(exactProduct.toString() + "e" + (pa + pb));
    assert.equal(compareValues(multiplyValues(a, b), expectedProduct), 0, "multiplication case " + i);
    assert.equal(compareValues(a, b), exactA < exactB ? -1 : exactA > exactB ? 1 : 0, "comparison case " + i);
  }
});

test("extreme precision carry and exponent boundaries", () => {
  assert.equal(serialize(parseScientific("9".repeat(1001))).scientific, "1e1001");
  assert.equal(serialize(parseScientific("1.1e-1000000000")).scientific, "1.1e-1000000000");
  assert.throws(() => multiplyValues(parseScientific("1e1000000000"), parseScientific("10")));
});

test("rejects oversized request bodies", async () => {
  const body = JSON.stringify({ operation:"add", left:"1", right:"2", padding:"x".repeat(17000) });
  const response = await worker.fetch(new Request("https://local.test/api/compute", { method:"POST", headers:{"content-type":"application/json","content-length":String(body.length)}, body }));
  assert.equal(response.status, 400);
});

test("serves assets with browser security headers", async () => {
  const response = await worker.fetch(new Request("https://local.test/"), { ASSETS: { fetch: async () => new Response("ok") } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.match(response.headers.get("content-security-policy"), /script-src 'self'/);
});

test("capability catalog exposes inverse and adjacent domains", async () => {
  const response = await worker.fetch(new Request("https://local.test/api/catalog"));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.ok(body.categories.length >= 7);
  assert.ok(body.categories.every(category => category.inversePairs.length > 0));
  assert.ok(body.liveProviders.every(provider => provider.status === "not-connected"));
});

test("prompt expansion distinguishes simulation and live read-only modes", async () => {
  const response = await worker.fetch(new Request("https://local.test/api/prompts/expand", { method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify({topic:"Map global edge compute",domain:"cloud",mode:"live-read-only"}) }));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.generatedMode, "live-read-only");
  assert.match(body.prompt.executionPolicy, /read scopes only/);
  assert.ok(body.prompt.include.includes("opposite and inverse operations"));
});

test("virtualization simulation estimates capacity without creating resources", async () => {
  const response = await worker.fetch(new Request("https://local.test/api/virtualization/simulate", { method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify({cpuCores:4,memoryGiB:16,storageGiB:100,instances:12}) }));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.estimatedHostCapacity.vcpu, 56);
  assert.equal(body.createdResources, 0);
  assert.equal(body.mode, "simulation-only");
});

test("virtualization simulation rejects unbounded input", async () => {
  const response = await worker.fetch(new Request("https://local.test/api/virtualization/simulate", { method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify({cpuCores:4,memoryGiB:16,storageGiB:100,instances:10001}) }));
  assert.equal(response.status, 400);
});

test("addition keeps a long-coefficient operand when its magnitude dominates", () => {
  const one = parseScientific("1");
  const large = parseScientific("1" + "0".repeat(4095) + "e-1003");
  assert.equal(serialize(large).scientific, "1e3092");
  assert.equal(serialize(addValues(one, large)).scientific, "1e3092");
});
