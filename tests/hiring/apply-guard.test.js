import { test } from "node:test";
import assert from "node:assert/strict";
import { APPLY_SOURCES, FIELD_LIMITS, applyRateKey, applySource, clientAddress, readApplyFields } from "../../libs/hiring/apply-guard";
import { jobApplyUrl } from "../../libs/hiring/platform-content";

const form = (fields) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  return fd;
};

test("applySource keeps known platforms and calls everything else direct", () => {
  for (const source of APPLY_SOURCES) assert.equal(applySource(source), source);
  assert.equal(applySource(" LinkedIn "), "linkedin");
  assert.equal(applySource("facebook"), "direct");
  assert.equal(applySource(""), "direct");
  assert.equal(applySource(null), "direct");
  assert.equal(applySource("<script>"), "direct");
});

test("clientAddress prefers Cloudflare's header, then the first forwarded address", () => {
  const headers = (h) => new Headers(h);
  assert.equal(clientAddress(headers({ "cf-connecting-ip": "1.2.3.4", "x-forwarded-for": "9.9.9.9" })), "1.2.3.4");
  assert.equal(clientAddress(headers({ "x-forwarded-for": "5.6.7.8, 10.0.0.1" })), "5.6.7.8");
  assert.equal(clientAddress(headers({ "x-real-ip": "7.7.7.7" })), "7.7.7.7");
  assert.equal(clientAddress(headers({})), "unknown");
  assert.equal(applyRateKey("1.2.3.4"), "rl:apply:1.2.3.4");
});

test("readApplyFields trims, lower-cases the email and reads the source", () => {
  const { fields } = readApplyFields(form({ name: "  Ayesha Khan ", email: " Ayesha@Example.COM ", coverNote: "", source: "rozee" }));
  assert.deepEqual(fields, { name: "Ayesha Khan", email: "ayesha@example.com", linkedinUrl: null, coverNote: null, source: "rozee" });
  assert.equal(readApplyFields(form({ name: "A", email: "a@b.co" })).fields.source, "direct");
});

test("readApplyFields refuses fields longer than their cap", () => {
  assert.match(readApplyFields(form({ name: "x".repeat(FIELD_LIMITS.name + 1), email: "a@b.co" })).error, /Name must be 120 characters or fewer/);
  assert.match(readApplyFields(form({ name: "A", email: "a@b.co", coverNote: "y".repeat(FIELD_LIMITS.coverNote + 1) })).error, /Cover note/);
  assert.equal(readApplyFields(form({ name: "x".repeat(FIELD_LIMITS.name), email: "a@b.co" })).error, undefined);
});

test("jobApplyUrl tags the link with the platform it is posted on", () => {
  const saved = process.env.NEXT_PUBLIC_APP_URL;
  process.env.NEXT_PUBLIC_APP_URL = "https://jobs.example.com/";
  try {
    assert.equal(jobApplyUrl("abc"), "https://jobs.example.com/apply/abc");
    assert.equal(jobApplyUrl("abc", "", "linkedin"), "https://jobs.example.com/apply/abc?src=linkedin");
    assert.equal(jobApplyUrl("abc", "", "Rozee"), "https://jobs.example.com/apply/abc?src=rozee");
  } finally {
    if (saved === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = saved;
  }
});
