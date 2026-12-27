const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const { server } = require("../server");

test("homepage and API return valid responses", async (t) => {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const homepage = await fetch(`${baseUrl}/`);
  assert.equal(homepage.status, 200);
  assert.match(homepage.headers.get("content-type"), /text\/html/);

  const health = await fetch(`${baseUrl}/api/health`);
  assert.equal(health.status, 200);
  assert.equal((await health.json()).status, "ok");

  const courses = await fetch(`${baseUrl}/api/courses`);
  assert.equal(courses.status, 200);
  assert.ok((await courses.json()).length >= 1);

  const missing = await fetch(`${baseUrl}/api/missing`);
  assert.equal(missing.status, 404);
});

test("enrolment validates input and creates a record", async (t) => {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const invalid = await fetch(`${baseUrl}/api/enrolments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ courseId: "unknown", name: "Test", email: "bad" })
  });
  assert.equal(invalid.status, 404);

  const valid = await fetch(`${baseUrl}/api/enrolments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ courseId: "web-development", name: "Test User", email: "test@example.com" })
  });
  assert.equal(valid.status, 201);
  assert.equal((await valid.json()).message, "Enrolment confirmed");
});

test("frontend JavaScript is syntactically valid", () => {
  const htmlPath = path.join(__dirname, "..", "frontend", "index.html");
  const html = fs.readFileSync(htmlPath, "utf8");
  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch, "frontend script should exist");
  new vm.Script(scriptMatch[1]);
});
