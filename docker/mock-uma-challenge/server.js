import http from "node:http";

const port = Number(process.env.PORT ?? 4580);
const asUri = process.env.AS_URI ?? `http://localhost:${port}/as`;
const validRpt = process.env.VALID_RPT ?? "valid-rpt";

const server = http.createServer((request, response) => {
  if (request.url === "/health") {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ ok: true }));
    return;
  }

  const authorization = request.headers.authorization ?? "";
  if (authorization === `Bearer ${validRpt}`) {
    response.writeHead(200, { "content-type": "text/plain" });
    response.end("protected resource");
    return;
  }

  response.writeHead(401, {
    "www-authenticate": `UMA as_uri="${asUri}", ticket="mock-ticket"`,
    "content-type": "text/plain",
  });
  response.end("UMA ticket required");
});

server.listen(port, () => {
  console.log(`mock UMA challenge server listening on http://localhost:${port}`);
});

