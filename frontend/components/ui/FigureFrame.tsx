import type { FigureRef } from "@/lib/api";

export function FigureFrame({ figure, onOpen }: { figure: FigureRef; onOpen?: () => void }) {
  return (
    <figure className="overflow-hidden rounded-lg border border-line bg-surface">
      <a href={figure.png_url} target="_blank" rel="noreferrer" onClick={onOpen} className="block bg-white" aria-label={`Open ${figure.title} as PNG`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={figure.png_url} alt={figure.title} loading="lazy" className="mx-auto h-auto w-full object-contain" />
      </a>
      <figcaption className="flex items-start justify-between gap-3 border-t border-line bg-surface2 px-3 py-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-ink">{figure.title}</div>
          <div className="mt-0.5 text-[11px] leading-snug text-muted">{figure.description}</div>
        </div>
        <div className="flex shrink-0 gap-2 text-[11px]">
          <a className="font-medium text-accent hover:underline" href={figure.svg_url} target="_blank" rel="noreferrer">
            SVG
          </a>
          <a className="font-medium text-accent hover:underline" href={figure.png_url} target="_blank" rel="noreferrer" onClick={onOpen}>
            PNG
          </a>
        </div>
      </figcaption>
    </figure>
  );
}
