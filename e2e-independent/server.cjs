const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const root = __dirname;
const port = Number(process.env.INDEPENDENT_TEST_PORT || 3222);

http.createServer((request, response) => {
  const pathname = new URL(request.url || "/", "http://localhost").pathname;
  const file = pathname === "/page-2" ? "page-2.html" : "page-1.html";
  const content = fs.readFileSync(path.join(root, file));
  response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  response.end(content);
}).listen(port, "127.0.0.1", () => {
  console.log(`Independent browser fixture listening on ${port}`);
});
