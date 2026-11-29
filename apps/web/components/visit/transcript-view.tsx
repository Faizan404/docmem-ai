"use client";

import { forwardRef, useMemo } from "react";

export interface MarkedSpan {
  id: string;
  start: number;
  end: number;
}

interface Segment {
  text: string;
  spanId: string | null;
}

interface Line {
  speaker: string | null;
  segments: Segment[];
}

/** Splits the transcript into speaker lines, cutting segments at span edges. */
function parse(transcript: string, spans: MarkedSpan[]): Line[] {
  const lines: Line[] = [];
  let offset = 0;
  for (const raw of transcript.split("\n")) {
    const lineStart = offset;
    offset += raw.length + 1;
    const m = raw.match(/^(Doctor|Patient|Attendant)\s*:\s*/i);
    const bodyStart = lineStart + (m ? m[0].length : 0);
    const body = raw.slice(m ? m[0].length : 0);
    if (!body.trim()) continue;

    const cuts = new Set<number>([bodyStart, bodyStart + body.length]);
    for (const s of spans) {
      if (s.end > bodyStart && s.start < bodyStart + body.length) {
        cuts.add(Math.max(s.start, bodyStart));
        cuts.add(Math.min(s.end, bodyStart + body.length));
      }
    }
    const points = [...cuts].sort((a, b) => a - b);
    const segments: Segment[] = [];
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i]!;
      const b = points[i + 1]!;
      const span = spans.find((s) => s.start <= a && s.end >= b);
      segments.push({ text: transcript.slice(a, b), spanId: span?.id ?? null });
    }
    lines.push({ speaker: m ? m[1]!.replace(/^./, (c) => c.toUpperCase()) : null, segments });
  }
  return lines;
}

export const TranscriptView = forwardRef<
  HTMLDivElement,
  {
    transcript: string;
    spans: MarkedSpan[];
    activeId: string | null;
    onSpanEnter: (id: string | null) => void;
  }
>(function TranscriptView({ transcript, spans, activeId, onSpanEnter }, ref) {
  const lines = useMemo(() => parse(transcript, spans), [transcript, spans]);

  return (
    <div ref={ref} className="flex flex-col gap-4">
      {lines.map((line, i) => (
        <p key={i} className="grid grid-cols-[4.5rem_1fr] gap-3 text-base leading-7">
          <span className={`pt-px text-sm font-semibold ${line.speaker === "Doctor" ? "text-pen" : "text-ink-faint"}`}>
            {line.speaker ?? ""}
          </span>
          <span className={line.speaker === "Doctor" ? "text-ink" : "text-ink-soft"}>
            {line.segments.map((seg, j) =>
              seg.spanId ? (
                <mark
                  key={j}
                  data-span-id={seg.spanId}
                  onMouseEnter={() => onSpanEnter(seg.spanId)}
                  onMouseLeave={() => onSpanEnter(null)}
                  className={`cursor-default bg-transparent text-inherit transition-[background-size] duration-300 ${
                    activeId === seg.spanId
                      ? "marker"
                      : "underline decoration-marker decoration-[3px] underline-offset-4"
                  }`}
                >
                  {seg.text}
                </mark>
              ) : (
                <span key={j}>{seg.text}</span>
              ),
            )}
          </span>
        </p>
      ))}
    </div>
  );
});
