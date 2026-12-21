const MAX_INPUT_DIGITS = 4096;
const MAX_PRECISION = 1000;
const MAX_EXPONENT = 1000000000n;

function parseScientific(input) {
  if (typeof input !== "string" || input.length > MAX_INPUT_DIGITS + 32) throw new Error("Value must be a bounded decimal string.");
  const m = input.trim().match(/^([+-]?)(\d+)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/);
  if (!m) throw new Error("Use a decimal or scientific-notation string, e.g. 12.5 or -3.2e100000.");
  let digits = (m[2] + (m[3] || "")).replace(/^0+/, "");
  if (digits.length > MAX_INPUT_DIGITS) throw new Error("Input precision exceeds 4096 digits.");
  if (!digits) return { sign: 0, digits: "0", power: 0n };
  const exponentText = m[4] || "0";\n  if (exponentText.replace(/[+-]/, "").length > 10) throw new Error("Exponent text is too large.");\n  let power = BigInt(exponentText) - BigInt((m[3] || "").length);
  while (digits.endsWith("0")) { digits = digits.slice(0, -1); power += 1n; }
  if (power > MAX_EXPONENT || power < -MAX_EXPONENT) throw new Error("Exponent is outside the supported ±1,000,000,000 range.");
  return enforceRange(roundValue({ sign: m[1] === "-" ? -1 : 1, digits, power }));
}

function enforceRange(v) {\n  if (v.sign) { const exponent = v.power + BigInt(v.digits.length - 1); if (exponent > MAX_EXPONENT || exponent < -MAX_EXPONENT) throw new Error("Result exponent is outside the supported ±1,000,000,000 range."); }\n  return v;\n}\n\nfunction roundValue(v) {
  if (v.digits.length <= MAX_PRECISION) return v;
  const cut = v.digits.length - MAX_PRECISION;
  let kept = v.digits.slice(0, MAX_PRECISION);
  if (v.digits.charCodeAt(MAX_PRECISION) >= 53) {
    let n = (BigInt(kept) + 1n).toString();
    if (n.length > MAX_PRECISION) { n = n.slice(0, MAX_PRECISION); return { ...v, digits: "1", power: v.power + BigInt(cut + MAX_PRECISION) }; }
    kept = n;
  }
  return { ...v, digits: kept, power: v.power + BigInt(cut) };
}

function addValues(a, b) {
  if (!a.sign) return b;
  if (!b.sign) return a;
  const low = a.power < b.power ? a.power : b.power;
  const da = a.power - low, db = b.power - low;
  if (da > BigInt(MAX_PRECISION + 2)) return a;
  if (db > BigInt(MAX_PRECISION + 2)) return b;
  const shiftA = Number(da), shiftB = Number(db);
  const av = BigInt(a.digits) * 10n ** BigInt(shiftA) * BigInt(a.sign);
  const bv = BigInt(b.digits) * 10n ** BigInt(shiftB) * BigInt(b.sign);
  const sum = av + bv;
  if (sum === 0n) return { sign: 0, digits: "0", power: 0n };
  const sign = sum < 0n ? -1 : 1;
  let digits = (sum < 0n ? -sum : sum).toString();
  let power = low;
  while (digits.endsWith("0")) { digits = digits.slice(0, -1); power += 1n; }
  return enforceRange(roundValue({ sign, digits, power }));
}

function multiplyValues(a, b) {
  if (!a.sign || !b.sign) return { sign: 0, digits: "0", power: 0n };
  const product = BigInt(a.digits) * BigInt(b.digits);
  return enforceRange(roundValue({ sign: a.sign * b.sign, digits: product.toString(), power: a.power + b.power }));
}

function compareValues(a, b) {
  if (a.sign !== b.sign) return a.sign < b.sign ? -1 : 1;
  if (!a.sign) return 0;
  const magA = a.power + BigInt(a.digits.length);
  const magB = b.power + BigInt(b.digits.length);
  let cmp = 0;
  if (magA !== magB) cmp = magA < magB ? -1 : 1;
  else {
    const n = Math.max(a.digits.length, b.digits.length);
    const aa = a.digits.padEnd(n, "0"), bb = b.digits.padEnd(n, "0");
    cmp = aa === bb ? 0 : aa < bb ? -1 : 1;
  }
  return a.sign < 0 ? -cmp : cmp;
}

function serialize(v) {
  if (!v.sign) return { sign: 0, coefficient: "0", decimalPower: "0", scientific: "0" };
  const exp = v.power + BigInt(v.digits.length - 1);
  const mantissa = v.digits.length === 1 ? v.digits : v.digits[0] + "." + v.digits.slice(1);
  return { sign: v.sign, coefficient: v.digits, decimalPower: v.power.toString(), scientific: (v.sign < 0 ? "-" : "") + mantissa + "e" + exp.toString() };
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" } });
}

async function readJson(request) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > 16384) throw new Error("Request body exceeds 16 KB.");
  const raw = await request.text();
  if (raw.length > 16384) throw new Error("Request body exceeds 16 KB.");
  return JSON.parse(raw);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "GET,POST,OPTIONS", "access-control-allow-headers": "content-type", "access-control-max-age": "86400" } });
    if (url.pathname === "/api/health" && request.method === "GET") {
      return jsonResponse({ ok: true, service: "NetworkCore Edge Runtime", runtime: "Cloudflare Workers-compatible", mode: "stateless", persistence: "not configured", providerConnectors: "not configured", executionAuthority: "read-only demo endpoints", timestamp: new Date().toISOString() });
    }
    if (url.pathname === "/api/compute" && request.method === "POST") {
      try {
        const body = await readJson(request);
        const op = body.operation;
        const left = parseScientific(body.left);
        const right = parseScientific(body.right);
        let result;
        if (op === "add") result = serialize(addValues(left, right));
        else if (op === "multiply") result = serialize(multiplyValues(left, right));
        else if (op === "compare") result = { comparison: compareValues(left, right) };
        else return jsonResponse({ error: "Supported operations: add, multiply, compare." }, 400);
        return jsonResponse({ ok: true, operation: op, result, precision: MAX_PRECISION, arithmetic: "decimal coefficient + BigInt base-10 exponent" });
      } catch (error) { return jsonResponse({ error: error.message || "Invalid request." }, 400); }
    }
    if (url.pathname === "/api/jobs/run" && request.method === "POST") {
      try {
        const body = await request.json();
        if (body.task !== "numeric-benchmark") return jsonResponse({ error: "Only the bounded numeric-benchmark task is enabled in this build." }, 403);
        const iterations = Number(body.iterations ?? 1000);
        if (!Number.isInteger(iterations) || iterations < 1 || iterations > 5000) return jsonResponse({ error: "iterations must be an integer from 1 to 5000." }, 400);
        const started = Date.now();
        let value = parseScientific("1.0000000000000000000000000000000000000001e100000");
        const factor = parseScientific("1.0000000000000000000000000000000000000001");
        for (let i = 0; i < iterations; i++) value = multiplyValues(value, factor);
        return jsonResponse({ ok: true, task: body.task, iterations, elapsedMs: Date.now() - started, result: serialize(value), note: "Bounded CPU benchmark only; no external systems, payments, or physical devices were operated." });
      } catch (error) { return jsonResponse({ error: error.message || "Task failed." }, 400); }
    }
    if (env?.ASSETS) {
      const response = await env.ASSETS.fetch(request);
      const headers = new Headers(response.headers);
      headers.set("x-content-type-options", "nosniff");
      headers.set("referrer-policy", "strict-origin-when-cross-origin");
      headers.set("permissions-policy", "camera=(), microphone=(), geolocation=()");
      headers.set("content-security-policy", "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'");
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    }
    return jsonResponse({ error: "Not found." }, 404);
  }
};

export { parseScientific, addValues, multiplyValues, compareValues, serialize };
