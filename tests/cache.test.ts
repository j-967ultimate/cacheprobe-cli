import test from "node:test";
import assert from "node:assert/strict";
import {
  describeLifetime,
  formatReport,
  parseCacheControl,
  parseSeconds,
  readUrls,
  remainingSeconds,
  type CacheReport,
} from "../src/cache.ts";

test("parseSeconds keeps plain integers", () => {
  assert.equal(parseSeconds("600"), 600);
  assert.equal(parseSeconds(" 0 "), 0);
  assert.equal(parseSeconds('"120"'), 120);
});

test("parseSeconds rejects junk", () => {
  assert.equal(parseSeconds(undefined), null);
  assert.equal(parseSeconds("abc"), null);
  assert.equal(parseSeconds("-5"), null);
  assert.equal(parseSeconds("1.5"), null);
});

test("parseCacheControl reads max-age and flags", () => {
  const directives = parseCacheControl("public, max-age=60, must-revalidate");
  assert.equal(directives.maxAge, 60);
  assert.equal(directives.mustRevalidate, true);
  assert.equal(directives.noStore, false);
});

test("parseCacheControl handles an empty header", () => {
  const empty = parseCacheControl(null);
  assert.equal(empty.maxAge, null);
  assert.equal(empty.immutable, false);
  assert.equal(parseCacheControl("   ").maxAge, null);
});

test("parseCacheControl keeps the last duplicate", () => {
  assert.equal(parseCacheControl("max-age=10, max-age=90").maxAge, 90);
});

test("readUrls skips blanks and comments", () => {
  const text = "# staging\nhttps://a.test/x\n\n  https://b.test/y  \n";
  assert.deepEqual(readUrls(text), ["https://a.test/x", "https://b.test/y"]);
});

test("remainingSeconds subtracts the age header", () => {
  const directives = parseCacheControl("max-age=100");
  assert.equal(remainingSeconds(directives, 30), 70);
  assert.equal(remainingSeconds(directives, 130), -30);
});

test("remainingSeconds is null without max-age", () => {
  assert.equal(remainingSeconds(parseCacheControl("no-cache"), 5), null);
});

const sample: CacheReport = {
  url: "https://a.test/x",
  status: 200,
  cacheControl: "max-age=60",
  directives: parseCacheControl("max-age=60"),
  ageSeconds: 10,
  remainingSeconds: 50,
  validators: { etag: '"v1"', lastModified: null },
  error: null,
};

test("describeLifetime reports freshness", () => {
  assert.equal(describeLifetime(sample), "fresh for 50s");
  assert.equal(describeLifetime({ ...sample, remainingSeconds: 0 }), "stale");
  assert.equal(describeLifetime({ ...sample, error: "boom" }), "error: boom");
});

test("formatReport puts one line per url", () => {
  assert.equal(formatReport([sample]), '200 fresh for 50s "v1" https://a.test/x');
  assert.equal(formatReport([]), "");
});
