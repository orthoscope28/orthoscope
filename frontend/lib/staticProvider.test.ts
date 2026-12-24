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
    { path: "assets/flaky.json", sha256: assetHex, bytes: assetBytes.byteLength },
    { path: "assets/tampered.json", sha256: "0".repeat(64), bytes: assetBytes.byteLength },
  ],
  content: {
    health: "assets/health.json",
    capabilities: "assets/health.json",
    datasets: "assets/tampered.json",
    models: "assets/flaky.json",
    anatomy: "assets/health.json",
    cases: "assets/health.json",
    explanations: {},
    comparison: null,
    slices: {},
    model_inputs: {},
    explanation_inputs: {},
    overlays: {},
  },
};

// What a browser with a stale cached manifest would hand the provider first.
const staleManifest = {
  ...manifest,
  files: [
    ...manifest.files,
    { path: "assets/removed-anatomy.json", sha256: assetHex, bytes: assetBytes.byteLength },
  ],
  content: { ...manifest.content, anatomy: "assets/removed-anatomy.json" },
};

const originalFetch = globalThis.fetch;
let manifestAttempts = 0;
let staleAnatomyAttempts = 0;
let flakyAttempts = 0;
let tamperedAttempts = 0;
const manifestCacheModes: Array<string | null> = [];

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
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith("/education-data/manifest.json")) {
      manifestAttempts += 1;
      manifestCacheModes.push(init?.cache ?? null);
      if (manifestAttempts === 1) throw new TypeError("network down");
      return jsonResponse(JSON.stringify(manifestAttempts === 2 ? staleManifest : manifest));
    }
    if (url.endsWith("/education-data/assets/removed-anatomy.json")) {
      staleAnatomyAttempts += 1;
      return new Response("not found", { status: 404 });
    }
    if (url.endsWith("/education-data/assets/health.json")) {
      return jsonResponse(assetText);
    }
    if (url.endsWith("/education-data/assets/flaky.json")) {
      flakyAttempts += 1;
      if (flakyAttempts === 1) return new Response("unavailable", { status: 503 });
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
  test("refreshes a stale manifest and retries a missing asset once", async () => {
    // First manifest request fails; failures are not cached.
    await expectApiError(staticApiFetch("/api/health"), "education_manifest_missing", 0);
    expect(manifestAttempts).toBe(1);

    // Next manifest is stale: its anatomy asset 404s, so the provider drops the
    // manifest, fetches a fresh one, and succeeds on the retry.
    expect(await staticApiFetch("/api/anatomy")).toEqual({ status: "ok" });
    expect(manifestAttempts).toBe(3);
    expect(staleAnatomyAttempts).toBe(1);
    expect(manifestCacheModes).toEqual(["no-store", "no-store", "no-store"]);
  });

  test("refreshes once and retries after a transient asset failure", async () => {
    // The flaky asset returns 503 on the first attempt, then succeeds after the
    // manifest is refreshed and the read is retried.
    expect(await staticApiFetch("/api/models")).toEqual({ status: "ok" });
    expect(flakyAttempts).toBe(2);
    expect(manifestAttempts).toBe(4);
    expect(manifestCacheModes.every((mode) => mode === "no-store")).toBe(true);
  });

  test("rejects writes, private routes and unexported items without fetching", async () => {
    const before = manifestAttempts;
    await expectApiError(staticApiFetch("/api/feedback", { method: "POST" }), "static_read_only", 403);
    await expectApiError(staticApiFetch("/api/owner/analytics"), "static_unavailable", 404);
    await expectApiError(staticApiFetch("/api/research-cases/nope/slices?plane=axial"), "static_unavailable", 404);
    expect(manifestAttempts).toBe(before);
  });

  test("fails closed on an integrity mismatch and retries after eviction", async () => {
    await expectApiError(staticApiFetch("/api/datasets"), "education_asset_corrupt", 502);
    await expectApiError(staticApiFetch("/api/datasets"), "education_asset_corrupt", 502);
    expect(tamperedAttempts).toBe(2);
  });
});
