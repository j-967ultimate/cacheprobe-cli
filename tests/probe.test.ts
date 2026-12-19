import test from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { DEFAULT_OPTIONS, probeAll, probeUrl } from "../src/probe.ts";

function startServer(): Promise<{ server: Server; base: string }> {
  const server = createServer((request, response) => {
    if (request.url === "/fresh") {
      response.writeHead(200, { "cache-control": "public, max-age=120", etag: '"abc"' });
      response.end();
      return;
    }
    if (request.url === "/stale") {
      response.writeHead(200, { "cache-control": "max-age=30", age: "90" });
      response.end();
      return;
    }
    response.writeHead(500);
    response.end();
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address() as AddressInfo;
      resolve({ server, base: `http://127.0.0.1:${address.port}` });
    });
  });
}

function stopServer(server: Server): void {
  server.closeAllConnections();
  server.close();
}

test("probeUrl reads max-age and the etag", async () => {
  const { server, base } = await startServer();
  try {
    const report = await probeUrl(`${base}/fresh`, DEFAULT_OPTIONS);
    assert.equal(report.status, 200);
    assert.equal(report.directives.maxAge, 120);
    assert.equal(report.remainingSeconds, 120);
    assert.equal(report.validators.etag, '"abc"');
    assert.equal(report.error, null);
  } finally {
    stopServer(server);
  }
});

test("probeUrl subtracts the age header", async () => {
  const { server, base } = await startServer();
  try {
    const report = await probeUrl(`${base}/stale`, DEFAULT_OPTIONS);
    assert.equal(report.ageSeconds, 90);
    assert.equal(report.remainingSeconds, -60);
  } finally {
    stopServer(server);
  }
});

test("probeAll keeps the input order", async () => {
  const { server, base } = await startServer();
  try {
    const reports = await probeAll([`${base}/fresh`, `${base}/missing`], DEFAULT_OPTIONS, 2);
    assert.equal(reports.length, 2);
    assert.equal(reports[0].status, 200);
    assert.equal(reports[1].status, 500);
  } finally {
    stopServer(server);
  }
});
