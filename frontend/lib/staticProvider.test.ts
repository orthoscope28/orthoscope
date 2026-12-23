import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { ApiError } from "./api";
import { staticApiFetch } from "./staticProvider";

const assetText = JSON.stringify({ status: "ok" });
const assetBytes = new TextEncoder().encode(assetText);
const assetHex = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", assetBytes)), (b) =>
  b.toString(16).padStart(2, "0"),
).join("");

const manifest = {
  schema: "orthoscope-education-manifest/1",
  manifest_version: 1,
  generated_at: "2026-12-22T00:00:00Z",
  profile: {},
  provenance: {},
  limitations: [],
  lesson: null,
  files: [
    { path: "assets/health.json", sha256: assetHex, bytes: assetBytes.byteLength },
    { path: "assets/tampered.json", sha256: "0".repeat(64), bytes: assetBytes.byteLength },
  ],
  content: {
    health: "assets/health.json",
    capabilities: "assets/health.json",
    datasets: "assets/tampered.json",
    models: "assets/health.json",
    anatomy: null,
    cases: "assets/health.json",
    explanations: {},
    comparison: null,
    slices: {},
    model_inputs: {},
    explanation_inputs: {},
    overlays: {},
  },
};

const originalFetch = globalThis.fetch;
let manifestAttempts = 0;
let healthAttempts = 0;
let tamperedAttempts = 0;

function jsonResponse(body: string, status = 200): Response {
  return new Response(body, { status, headers: { "content-type": "application/json" } });
}

async function expectApiError(promise: Promise<unknown>, code: string, status: number) {
  let caught: unknown;
  try {
    await promise;
  } catch (err) {
    caught = err;
  }
  expect(caught).toBeInstanceOf(ApiError);
  expect((caught as ApiError).code).toBe(code);
  expect((caught as ApiError).status).toBe(status);
}

beforeAll(() => {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith("/education-data/manifest.json")) {
      manifestAttempts += 1;
      if (manifestAttempts === 1) throw new TypeError("network down");
      return jsonResponse(JSON.stringify(manifest));
    }
    if (url.endsWith("/education-data/assets/health.json")) {
      healthAttempts += 1;
      if (healthAttempts === 1) return new Response("unavailable", { status: 503 });
      return jsonResponse(assetText);
    }
    if (url.endsWith("/education-data/assets/tampered.json")) {
      tamperedAttempts += 1;
      return jsonResponse(assetText);
    }
    throw new Error(`unexpected fetch: ${url}`);
  }) as typeof fetch;
});

afterAll(() => {
  globalThis.fetch = originalFetch;
});

describe("staticProvider", () => {
  test("fails closed and retries after manifest and asset failures", async () => {
    // Manifest network failure is not cached: the next call fetches it again.
    await expectApiError(staticApiFetch("/api/health"), "education_manifest_missing", 0);
    expect(manifestAttempts).toBe(1);

    // Asset 503 is wrapped and not cached: Retry issues a new asset request.
    await expectApiError(staticApiFetch("/api/health"), "education_asset_missing", 404);
    expect(healthAttempts).toBe(1);

    expect(await staticApiFetch("/api/health")).toEqual({ status: "ok" });
    expect(healthAttempts).toBe(2);
  });

  test("rejects writes, private routes and unexported items without fetching", async () => {
    await expectApiError(staticApiFetch("/api/feedback", { method: "POST" }), "static_read_only", 403);
    await expectApiError(staticApiFetch("/api/owner/analytics"), "static_unavailable", 404);
    await expectApiError(staticApiFetch("/api/research-cases/nope/slices?plane=axial"), "static_unavailable", 404);
  });

  test("fails closed on an integrity mismatch and retries after eviction", async () => {
    await expectApiError(staticApiFetch("/api/datasets"), "education_asset_corrupt", 502);
    await expectApiError(staticApiFetch("/api/datasets"), "education_asset_corrupt", 502);
    expect(tamperedAttempts).toBe(2);
  });
});
