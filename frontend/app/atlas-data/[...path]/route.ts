/**
 * Private full-app route for atlas assets (removed from static exports).
 *
 * Only the manifest, verified preview packs and allowlisted license notices are
 * served. Packs are sent as opaque `application/octet-stream` bytes with no
 * `Content-Encoding` header, so the browser verifies the SHA-256 of the gzip
 * container before it decompresses anything. Unknown paths return 404.
 * Static owner-preview builds serve the same `/atlas-data/...` URLs from staged
 * files instead; the default public build has neither this route nor the files.
 */
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ALLOWED_LICENSES = new Set([
  "licenses/APACHE-2.0.txt",
  "licenses/OpenHands-credit.md",
  "licenses/CC-BY-SA-4.0.txt",
]);

interface RawEntry {
  id?: string;
  preview_allowed?: boolean;
  pack_file?: string;
  pack_sha256?: string;
  pack_bytes?: number;
  [key: string]: unknown;
}

function atlasDir(): string {
  if (process.env.ATLAS_DIR) return path.resolve(process.env.ATLAS_DIR);
  const parentDir = path.resolve(process.cwd(), "..", "atlas");
  if (existsSync(path.join(parentDir, "manifest.json"))) return parentDir;
  return path.resolve(process.cwd(), "atlas");
}

async function readManifest(): Promise<{ entries: RawEntry[] } & Record<string, unknown>> {
  const text = await readFile(path.join(atlasDir(), "manifest.json"), "utf8");
  const manifest = JSON.parse(text);
  if (!manifest || manifest.schema !== "orthoscope-atlas-manifest/1" || manifest.version !== 1) {
    throw new Error("unsupported atlas manifest");
  }
  return manifest;
}

function notFound(): NextResponse {
  return NextResponse.json({ error: "not_found", message: "This atlas file is not available." }, { status: 404, headers: { "Cache-Control": "no-store" } });
}

export async function GET(_request: Request, context: { params: Promise<{ path?: string[] }> }) {
  const { path: parts = [] } = await context.params;
  const rel = parts.join("/");
  let manifest: { entries: RawEntry[] } & Record<string, unknown>;
  try {
    manifest = await readManifest();
  } catch {
    return NextResponse.json({ error: "atlas_unavailable", message: "The atlas preview data is not installed." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const entries = Array.isArray(manifest.entries) ? manifest.entries : [];
  // Unknown preview permission is private: only explicit preview_allowed entries are served.
  const preview = entries.filter((e) => e && e.preview_allowed === true && typeof e.id === "string" && typeof e.pack_file === "string");

  if (rel === "manifest.json") {
    const body = {
      schema: manifest.schema,
      version: manifest.version,
      updated: manifest.updated,
      title: manifest.title,
      scope: "owner-preview",
      notice: manifest.notice,
      counts_note: manifest.counts_note,
      processing: manifest.processing,
      license_files: manifest.license_files,
      counts: {
        ct_volumes: preview.filter((e) => e.kind === "ct").length,
        bone_models: preview.filter((e) => e.kind === "mesh").length,
      },
      entries: preview,
    };
    return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
  }

  if (rel.startsWith("packs/")) {
    const packRel = rel;
    const entry = preview.find((e) => e.pack_file === packRel);
    if (!entry) return notFound();
    try {
      const bytes = await readFile(path.join(atlasDir(), packRel));
      if (typeof entry.pack_bytes === "number" && bytes.byteLength !== entry.pack_bytes) return notFound();
      return new NextResponse(new Uint8Array(bytes), {
        status: 200,
        headers: {
          "Content-Type": "application/octet-stream",
          "Content-Length": String(bytes.byteLength),
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    } catch {
      return notFound();
    }
  }

  if (ALLOWED_LICENSES.has(rel)) {
    try {
      const text = await readFile(path.join(atlasDir(), rel), "utf8");
      return new NextResponse(text, {
        status: 200,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
      });
    } catch {
      return notFound();
    }
  }

  return notFound();
}
