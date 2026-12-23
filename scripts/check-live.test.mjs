// Run with: node --test scripts/check-live.test.mjs
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createServer } from "node:http";
import test from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("./check-live.mjs", import.meta.url));

const run = (...args) =>
  new Promise((resolve) => {
    execFile(process.execPath, [script, ...args], { timeout: 20_000 }, (error, stdout, stderr) => {
      resolve({ code: error ? error.code : 0, out: stdout + stderr });
    });
  });

/** A stand-in for the live site. The defaults are a healthy deploy. */
async function site(t, {
  status = 200,
  title = "Spill It",
  clock = 404,
  headers = { "content-security-policy": "default-src 'self'", "strict-transport-security": "max-age=63072000" },
} = {}) {
  const methods = [];
  const server = createServer((req, res) => {
    methods.push(req.method);
    if (req.url === "/api/test/clock") return res.writeHead(clock).end();
    if (req.url !== "/") return res.writeHead(404).end();
    res.writeHead(status, { "content-type": "text/html", ...headers });
    res.end(`<!doctype html><html><head><title>${title}</title></head><body>Spill It</body></html>`);
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => server.close());
  return { url: `http://127.0.0.1:${server.address().port}`, methods };
}

const count = (out, word) => out.split("\n").filter((line) => line.startsWith(word)).length;

test("a healthy site passes every check, using only reads", async (t) => {
  const { url, methods } = await site(t, { title: "Spill It · guess who" });
  const { code, out } = await run(`${url}/`);
  assert.equal(code, 0, out);
  assert.equal(count(out, "PASS"), 4, out);
  assert.equal(count(out, "FAIL"), 0, out);
  assert.deepEqual([...new Set(methods)], ["GET"]);
});

for (const [name, broken] of [
  ["home page is not 200", { status: 500 }],
  ["home page redirects", { status: 307 }],
  ["title is someone else's", { title: "Another app" }],
  ["test clock is reachable", { clock: 200 }],
  ["Content-Security-Policy is missing", { headers: { "strict-transport-security": "max-age=1" } }],
  ["Strict-Transport-Security is missing", { headers: { "content-security-policy": "default-src 'self'" } }],
]) {
  test(`fails when the ${name}`, async (t) => {
    const { url } = await site(t, broken);
    const { code, out } = await run(url);
    assert.equal(code, 1, out);
    assert.equal(count(out, "FAIL"), 1, out);
    assert.equal(count(out, "PASS"), 3, out);
  });
}

test("fails when nothing answers", async () => {
  const server = createServer();
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address();
  await new Promise((done) => server.close(done));
  const { code, out } = await run(`http://127.0.0.1:${port}`);
  assert.equal(code, 1, out);
  assert.equal(count(out, "PASS"), 0, out);
  assert.match(out, /^FAIL/m);
});

for (const [name, args] of [
  ["no address", []],
  ["two addresses", ["https://a.test", "https://b.test"]],
  ["not an address", ["spill it"]],
  ["plain http on a public host", ["http://example.com"]],
  ["another scheme", ["ftp://example.com"]],
  ["an address with a path", ["https://example.com/join"]],
  ["an address with a password", ["https://user:secret@example.com"]],
]) {
  test(`rejects bad input: ${name}`, async () => {
    const { code, out } = await run(...args);
    assert.equal(code, 2, out);
    assert.match(out, /Usage: pnpm check:live <https-address>/);
    assert.doesNotMatch(out, /secret/);
  });
}
