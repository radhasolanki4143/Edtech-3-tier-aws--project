const http = require("http");
const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");

function loadEnvironmentFile(filePath = path.join(__dirname, ".env")) {
  if (!fs.existsSync(filePath)) return;

  for (const line of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const separator = trimmed.indexOf("=");
    if (separator < 1) continue;

    const key = trimmed.slice(0, separator).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) || process.env[key] !== undefined) continue;

    let value = trimmed.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    } else {
      value = value.replace(/\s+#.*$/, "");
    }

    process.env[key] = value;
  }
}

loadEnvironmentFile();

const PORT = Number(process.env.PORT) || 3000;
const FRONTEND_DIR = path.join(__dirname, "frontend");
const DEFAULT_DATABASE_PATH = path.join(__dirname, "data", "edtech.sqlite");

const courses = [
  { id:"web-development", title:"Web Development", description:"Build modern websites with HTML, CSS and JavaScript.", icon:"</>", color:"linear-gradient(135deg,#3157c8,#6b8cff)" },
  { id:"data-science", title:"Data Science", description:"Analyze data and build practical machine learning solutions.", icon:"DB", color:"linear-gradient(135deg,#087c70,#43bba8)" },
  { id:"ui-ux-design", title:"UI/UX Design", description:"Design clear, accessible and engaging digital experiences.", icon:"UX", color:"linear-gradient(135deg,#a33b79,#df74ad)" },
  { id:"cloud-computing", title:"Cloud Computing", description:"Deploy and manage scalable applications in the cloud.", icon:"CC", color:"linear-gradient(135deg,#a35b20,#efa44c)" }
];

function sendJson(response, statusCode, value, cacheControl = "no-store") {
  response.writeHead(statusCode, {
    "Content-Type":"application/json",
    "Cache-Control":cacheControl
  });
  response.end(JSON.stringify(value));
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", chunk => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error("Request body is too large"));
        request.destroy();
      }
    });
    request.on("end", () => {
      try { resolve(body ? JSON.parse(body) : {}); }
      catch { reject(new Error("Invalid JSON")); }
    });
  });
}

function createAppServer({ databasePath = process.env.DATABASE_PATH || DEFAULT_DATABASE_PATH } = {}) {
  const resolvedDatabasePath = path.isAbsolute(databasePath)
    ? databasePath
    : path.resolve(__dirname, databasePath);
  fs.mkdirSync(path.dirname(resolvedDatabasePath), { recursive:true });
  const database = new DatabaseSync(resolvedDatabasePath);

  database.exec(`
    CREATE TABLE IF NOT EXISTS enrolments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id TEXT NOT NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      created_at TEXT NOT NULL
    )
  `);

  const insertEnrolment = database.prepare(`
    INSERT INTO enrolments (course_id, name, email, created_at)
    VALUES (?, ?, ?, ?)
  `);
  const listEnrolments = database.prepare(`
    SELECT
      CAST(id AS TEXT) AS id,
      course_id AS courseId,
      name,
      email,
      created_at AS createdAt
    FROM enrolments
    ORDER BY id
  `);

  async function handleRequest(request, response) {
    const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);

    if (request.method === "GET" && url.pathname === "/api/health") {
      return sendJson(response, 200, { status:"ok", service:"edtech-api" });
    }

    if (request.method === "GET" && url.pathname === "/api/courses") {
      return sendJson(response, 200, courses, "public, max-age=300, stale-while-revalidate=600");
    }

    if (request.method === "POST" && url.pathname === "/api/enrolments") {
      let payload;
      try {
        payload = await readJson(request);
      } catch (error) {
        return sendJson(response, 400, { error:error.message });
      }

      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        return sendJson(response, 400, { error:"A JSON object is required" });
      }

      const courseId = typeof payload.courseId === "string" ? payload.courseId.trim() : "";
      const name = typeof payload.name === "string" ? payload.name.trim() : "";
      const email = typeof payload.email === "string" ? payload.email.trim() : "";

      if (!courseId || !name || !email) {
        return sendJson(response, 400, { error:"Name, email and course are required" });
      }
      if (!courses.some(course => course.id === courseId)) {
        return sendJson(response, 404, { error:"Course not found" });
      }
      if (name.length > 200) {
        return sendJson(response, 400, { error:"Name must be 200 characters or fewer" });
      }
      if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return sendJson(response, 400, { error:"Enter a valid email address" });
      }

      const createdAt = new Date().toISOString();
      const result = insertEnrolment.run(courseId, name, email, createdAt);
      const enrolment = { id:String(result.lastInsertRowid), courseId, name, email, createdAt };
      return sendJson(response, 201, { message:"Enrolment confirmed", enrolment });
    }

    if (request.method === "GET" && url.pathname === "/api/enrolments") {
      return sendJson(response, 200, listEnrolments.all());
    }

    if ((request.method === "GET" || request.method === "HEAD") && (url.pathname === "/" || url.pathname === "/index.html")) {
      const filePath = path.join(FRONTEND_DIR, "index.html");
      return fs.readFile(filePath, (error, content) => {
        if (error) return sendJson(response, 404, { error:"Not found" });
        response.writeHead(200, { "Content-Type":"text/html; charset=utf-8", "Cache-Control":"no-cache" });
        response.end(request.method === "HEAD" ? undefined : content);
      });
    }

    if (url.pathname.startsWith("/api/")) {
      return sendJson(response, 404, { error:"API endpoint not found" });
    }

    return sendJson(response, 404, { error:"Not found" });
  }

  const appServer = http.createServer((request, response) => {
    Promise.resolve(handleRequest(request, response)).catch(() => {
      sendJson(response, 500, { error:"Internal server error" });
    });
  });

  appServer.on("close", () => database.close());
  return appServer;
}

if (require.main === module) {
  const server = createAppServer();
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`EdTech server listening on port ${PORT}`);
  });
}

module.exports = { createAppServer, courses, loadEnvironmentFile };
