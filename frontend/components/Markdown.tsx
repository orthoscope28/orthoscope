import { clsx } from "clsx";
import type { ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

function flatten(children: ReactNode): string {
  if (children === null || children === undefined || typeof children === "boolean") return "";
  if (typeof children === "string" || typeof children === "number") return String(children);
  if (Array.isArray(children)) return children.map(flatten).join("");
  return "";
}

/** Markdown renderer with table, code-block and heading styles for docs and model cards. */
export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={clsx("max-w-none text-[13.5px] leading-relaxed text-ink", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children: c }) => <h1 className="mb-3 mt-1 text-[24px] font-semibold leading-tight tracking-tight text-ink">{c}</h1>,
          h2: ({ children: c }) => <h2 className="mb-2 mt-7 border-b border-line pb-1.5 text-[18px] font-semibold leading-snug text-ink first:mt-2">{c}</h2>,
          h3: ({ children: c }) => <h3 className="mb-1.5 mt-5 text-[15px] font-semibold text-ink">{c}</h3>,
          h4: ({ children: c }) => <h4 className="mb-1 mt-4 text-[13.5px] font-semibold text-ink">{c}</h4>,
          p: ({ children: c }) => <p className="my-2.5 text-muted">{c}</p>,
          a: ({ href, children: c }) => {
            const external = Boolean(href && /^https?:\/\//.test(href));
            return (
              <a href={href} target={external ? "_blank" : undefined} rel={external ? "noreferrer noopener" : undefined} className="font-medium text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent">
                {c}
              </a>
            );
          },
          ul: ({ children: c }) => <ul className="my-2.5 list-disc space-y-1 pl-5 text-muted marker:text-faint">{c}</ul>,
          ol: ({ children: c }) => <ol className="my-2.5 list-decimal space-y-1 pl-5 text-muted marker:text-faint">{c}</ol>,
          li: ({ children: c }) => <li className="pl-0.5 [&>p]:my-1">{c}</li>,
          strong: ({ children: c }) => <strong className="font-semibold text-ink">{c}</strong>,
          blockquote: ({ children: c }) => <blockquote className="my-3 rounded-r-lg border-l-[3px] border-teal bg-teal-soft/60 px-4 py-2 text-muted [&>p]:my-1">{c}</blockquote>,
          hr: () => <hr className="my-6 border-line" />,
          table: ({ children: c }) => (
            <div className="scroll-thin my-3 overflow-x-auto rounded-lg border border-line">
              <table className="w-full min-w-max border-collapse text-left text-[12.5px]">{c}</table>
            </div>
          ),
          thead: ({ children: c }) => <thead className="bg-surface2 text-[11px] uppercase tracking-wide text-faint">{c}</thead>,
          th: ({ children: c }) => <th className="whitespace-nowrap border-b border-line px-3 py-2 font-semibold">{c}</th>,
          td: ({ children: c }) => <td className="border-b border-line/70 px-3 py-2 align-top text-muted">{c}</td>,
          tr: ({ children: c }) => <tr className="odd:bg-surface">{c}</tr>,
          code: ({ className: cls, children: c }) => {
            const text = flatten(c);
            const isBlock = Boolean(cls && cls.includes("language-")) || text.includes("\n");
            if (isBlock) {
              return (
                <code className={clsx("block font-mono text-[12px] leading-relaxed text-ink", cls)}>{c}</code>
              );
            }
            return <code className="rounded border border-line bg-surface3 px-1 py-0.5 font-mono text-[12px] text-ink">{c}</code>;
          },
          pre: ({ children: c }) => <pre className="scroll-thin my-3 overflow-x-auto rounded-lg border border-line bg-surface2 p-3.5">{c}</pre>,
          img: ({ src, alt }) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={typeof src === "string" ? src : ""} alt={alt ?? ""} className="my-3 h-auto max-w-full rounded-lg border border-line bg-white" />
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
