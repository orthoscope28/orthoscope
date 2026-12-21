"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BookOpen, FileText } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { SelectInput } from "@/components/ui/Field";
import { Markdown } from "@/components/Markdown";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { EmptyState, ErrorPanel, LoadingBlock } from "@/components/ui/States";
import { useApi, usePageView } from "@/lib/hooks";
import { track } from "@/lib/analytics";
import type { DocResponse, DocsListResponse } from "@/lib/api";
import { fmtDateTime } from "@/lib/format";

export default function DocsPage() {
  return (
    <Suspense fallback={<div className="p-2"><LoadingBlock rows={6} label="Loading documentation" /></div>}>
      <DocsInner />
    </Suspense>
  );
}

function DocsInner() {
  usePageView("docs");
  const searchParams = useSearchParams();
  const router = useRouter();
  const queryDoc = searchParams.get("doc");
  const listRes = useApi<DocsListResponse>("/api/docs");
  const docs = useMemo(() => [...(listRes.data?.docs ?? [])].sort((a, b) => a.order - b.order), [listRes.data]);
  const [slug, setSlug] = useState("");
  const articleRef = useRef<HTMLDivElement>(null);
  const viewed = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (docs.length === 0) return;
    if (slug && docs.some((d) => d.slug === slug)) return;
    const wanted = queryDoc && docs.some((d) => d.slug === queryDoc) ? queryDoc : docs[0].slug;
    setSlug(wanted);
  }, [docs, slug, queryDoc]);

  const docRes = useApi<DocResponse>(slug ? `/api/docs/${encodeURIComponent(slug)}` : null);
  const doc = docRes.data;

  useEffect(() => {
    if (!doc?.slug) return;
    if (viewed.current.has(doc.slug)) return;
    viewed.current.add(doc.slug);
    track("docs_view", "docs", { doc: doc.slug });
  }, [doc?.slug]);

  const selectDoc = (next: string) => {
    setSlug(next);
    router.replace(`/docs?doc=${encodeURIComponent(next)}`, { scroll: false });
    articleRef.current?.scrollIntoView({ block: "start" });
  };

  const activeMeta = docs.find((d) => d.slug === slug);

  return (
    <div>
      <PageHeader
        eyebrow="Methods and reproducibility"
        title="Research Documentation"
        subtitle="Installation, dataset setup, training, evaluation, reproduction, methodology, citations and contribution guidelines. These are the same markdown files that live in the repository's docs/ folder."
      />

      {listRes.loading && <LoadingBlock rows={4} label="Loading documentation index" />}
      {!listRes.loading && listRes.error && <ErrorPanel error={listRes.error} onRetry={listRes.reload} title="Documentation index could not be loaded" />}
      {!listRes.loading && !listRes.error && docs.length === 0 && (
        <EmptyState icon={<BookOpen size={22} aria-hidden />} title="No documentation files found" description="Documentation is served from docs/docs.json and the markdown files it lists." />
      )}

      {docs.length > 0 && (
        <div className="grid gap-5 lg:grid-cols-[264px_minmax(0,1fr)]">
          {/* Navigation */}
          <div className="space-y-3 lg:sticky lg:top-6 lg:self-start">
            <div className="lg:hidden">
              <label htmlFor="doc-select" className="mb-1 block text-xs font-semibold text-muted">
                Documentation section
              </label>
              <SelectInput id="doc-select" value={slug} onChange={(e) => selectDoc(e.target.value)}>
                {docs.map((d) => (
                  <option key={d.slug} value={d.slug}>
                    {d.order}. {d.title}
                  </option>
                ))}
              </SelectInput>
            </div>
            <nav aria-label="Documentation sections" className="hidden rounded-xl border border-line bg-surface p-2 card-shadow lg:block">
              <div className="px-2.5 pb-1.5 pt-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-faint">Sections</div>
              <ul className="space-y-0.5">
                {docs.map((d) => {
                  const active = d.slug === slug;
                  return (
                    <li key={d.slug}>
                      <button
                        type="button"
                        onClick={() => selectDoc(d.slug)}
                        aria-current={active ? "page" : undefined}
                        className={`flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] leading-snug transition-colors ${active ? "bg-accent-soft font-semibold text-accent" : "text-muted hover:bg-surface2 hover:text-ink"}`}
                      >
                        <span className="mt-0.5 w-4 shrink-0 text-right font-mono text-[10.5px] text-faint">{d.order}</span>
                        <span className="min-w-0">
                          {d.title}
                          {active && d.description && <span className="mt-0.5 block text-[11px] font-normal leading-snug text-muted">{d.description}</span>}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </nav>
          </div>

          {/* Article */}
          <div ref={articleRef} className="min-w-0 scroll-mt-6">
            <Panel padded={false}>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-6">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="teal">
                      <FileText size={11} aria-hidden /> {doc?.filename ?? activeMeta?.filename ?? `${slug}.md`}
                    </Badge>
                    <span className="text-[11px] text-muted">Section {doc?.order ?? activeMeta?.order ?? "—"} of {docs.length}</span>
                  </div>
                  <div className="mt-1.5 text-sm font-semibold text-ink">{activeMeta?.title ?? doc?.title ?? ""}</div>
                  {(activeMeta?.description || doc?.description) && <p className="mt-0.5 max-w-3xl text-xs leading-relaxed text-muted">{doc?.description ?? activeMeta?.description}</p>}
                </div>
                {doc?.updated_at && <span className="text-[11px] text-faint">Updated {fmtDateTime(doc.updated_at)}</span>}
              </div>
              <div className="px-4 py-5 sm:px-6 sm:py-6">
                {docRes.loading && !doc && <LoadingBlock rows={8} label="Loading document" />}
                {!docRes.loading && docRes.error && <ErrorPanel error={docRes.error} onRetry={docRes.reload} title="This document could not be loaded" />}
                {doc && <Markdown>{doc.markdown}</Markdown>}
              </div>
            </Panel>
            <p className="mt-3 px-1 text-[11px] leading-relaxed text-muted">
              Documentation describes a research prototype and is not medical guidance. If a command or number in the docs disagrees with the live platform, the stored experiment artifacts and API responses are authoritative.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
