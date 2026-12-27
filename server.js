const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.PORT) || 3000;
const FRONTEND_DIR = path.join(__dirname, "frontend");

const courses = [
  { id:"web-development", title:"Web Development", description:"Build modern websites with HTML, CSS and JavaScript.", icon:"</>", color:"linear-gradient(135deg,#3157c8,#6b8cff)" },
  { id:"data-science", title:"Data Science", description:"Analyze data and build practical machine learning solutions.", icon:"DB", color:"linear-gradient(135deg,#087c70,#43bba8)" },
  { id:"ui-ux-design", title:"UI/UX Design", description:"Design clear, accessible and engaging digital experiences.", icon:"UX", color:"linear-gradient(135deg,#a33b79,#df74ad)" },
  { id:"cloud-computing", title:"Cloud Computing", description:"Deploy and manage scalable applications in the cloud.", icon:"CC", color:"linear-gradient(135deg,#a35b20,#efa44c)" }
];

const enrolments = [];

function sendJson(response, statusCode, value) {
  response.writeHead(statusCode, {
    "Content-Type":"application/json",
    "Cache-Control":"no-store"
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

async function handleRequest(request, response) {
  const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);

  if (request.method === "GET" && url.pathname === "/api/health") {
    return sendJson(response, 200, { status:"ok", service:"edtech-api" });
  }

  if (request.method === "GET" && url.pathname === "/api/courses") {
    return sendJson(response, 200, courses);
  }

  if (request.method === "POST" && url.pathname === "/api/enrolments") {
    try {
      const { courseId, name, email } = await readJson(request);
      if (!courseId || !name || !email) {
        return sendJson(response, 400, { error:"Name, email and course are required" });
      }
      if (!courses.some(course => course.id === courseId)) {
        return sendJson(response, 404, { error:"Course not found" });
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return sendJson(response, 400, { error:"Enter a valid email address" });
      }
      const enrolment = { id:String(enrolments.length + 1), courseId, name:name.trim(), email:email.trim(), createdAt:new Date().toISOString() };
      enrolments.push(enrolment);
      return sendJson(response, 201, { message:"Enrolment confirmed", enrolment });
    } catch (error) {
      return sendJson(response, 400, { error:error.message });
    }
  }

  if (request.method === "GET" && url.pathname === "/api/enrolments") {
    return sendJson(response, 200, enrolments);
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

const server = http.createServer((request, response) => {
  Promise.resolve(handleRequest(request, response)).catch(error => {
    sendJson(response, 500, { error:"Internal server error" });
  });
});

if (require.main === module) {
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`EdTech server listening on port ${PORT}`);
  });
}

module.exports = { server, courses, enrolments };
