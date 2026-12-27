const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const os = require("node:os");
const { createAppServer, loadEnvironmentFile } = require("../server");

async function startServer(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "edtech-test-"));
  const server = createAppServer({ databasePath:path.join(directory, "test.sqlite") });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(async () => {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    fs.rmSync(directory, { recursive:true, force:true });
  });
  return { server, baseUrl:`http://127.0.0.1:${server.address().port}`, directory };
}

test("homepage and API return valid responses", async (t) => {
  const { baseUrl } = await startServer(t);
  const homepage = await fetch(`${baseUrl}/`);
  assert.equal(homepage.status, 200);
  assert.match(homepage.headers.get("content-type"), /text\/html/);

  const health = await fetch(`${baseUrl}/api/health`);
  assert.equal(health.status, 200);
  assert.equal((await health.json()).status, "ok");

  const courses = await fetch(`${baseUrl}/api/courses`);
  assert.equal(courses.status, 200);
  assert.match(courses.headers.get("cache-control"), /max-age=300/);
  assert.ok((await courses.json()).length >= 1);

  const enrolments = await fetch(`${baseUrl}/api/enrolments`);
  assert.equal(enrolments.status, 200);
  assert.equal(enrolments.headers.get("cache-control"), "no-store");

  const missing = await fetch(`${baseUrl}/api/missing`);
  assert.equal(missing.status, 404);
});

test("enrolment validates input and creates a record", async (t) => {
  const { baseUrl } = await startServer(t);

  const invalid = await fetch(`${baseUrl}/api/enrolments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ courseId: "unknown", name: "Test", email: "bad" })
  });
  assert.equal(invalid.status, 404);

  const blankName = await fetch(`${baseUrl}/api/enrolments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ courseId: "web-development", name: "   ", email: "test@example.com" })
  });
  assert.equal(blankName.status, 400);

  const nonObject = await fetch(`${baseUrl}/api/enrolments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(null)
  });
  assert.equal(nonObject.status, 400);

  const valid = await fetch(`${baseUrl}/api/enrolments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ courseId: "web-development", name: "Test User", email: "test@example.com" })
  });
  assert.equal(valid.status, 201);
  assert.equal((await valid.json()).message, "Enrolment confirmed");
});

test("enrolments persist after the API server restarts", async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "edtech-persistence-test-"));
  const databasePath = path.join(directory, "test.sqlite");
  let server = createAppServer({ databasePath });

  try {
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const firstUrl = `http://127.0.0.1:${server.address().port}`;
    const created = await fetch(`${firstUrl}/api/enrolments`, {
      method:"POST",
      headers:{ "Content-Type":"application/json" },
      body:JSON.stringify({ courseId:"web-development", name:"Persistent User", email:"persist@example.com" })
    });
    assert.equal(created.status, 201);
    const saved = (await created.json()).enrolment;
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));

    server = createAppServer({ databasePath });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const secondUrl = `http://127.0.0.1:${server.address().port}`;
    const response = await fetch(`${secondUrl}/api/enrolments`);
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json())[0], saved);
  } finally {
    if (server.listening) {
      await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
    fs.rmSync(directory, { recursive:true, force:true });
  }
});

test("environment file loads values without overriding existing environment", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "edtech-env-test-"));
  const envPath = path.join(directory, ".env");
  const key = "EDTECH_TEST_DATABASE_PATH";
  const previousValue = process.env[key];
  const secondKey = "EDTECH_TEST_VALUE";
  const previousSecondValue = process.env[secondKey];
  process.env[key] = "from-environment";
  delete process.env[secondKey];
  fs.writeFileSync(envPath, `${key}=from-file\nEDTECH_TEST_VALUE=\"quoted value\"\n`);

  try {
    loadEnvironmentFile(envPath);
    assert.equal(process.env[key], "from-environment");
    assert.equal(process.env[secondKey], "quoted value");
  } finally {
    if (previousValue === undefined) delete process.env[key];
    else process.env[key] = previousValue;
    if (previousSecondValue === undefined) delete process.env[secondKey];
    else process.env[secondKey] = previousSecondValue;
    fs.rmSync(directory, { recursive:true, force:true });
  }
});

test("frontend JavaScript is syntactically valid", () => {
  const htmlPath = path.join(__dirname, "..", "frontend", "index.html");
  const html = fs.readFileSync(htmlPath, "utf8");
  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch, "frontend script should exist");
  new vm.Script(scriptMatch[1]);
});
