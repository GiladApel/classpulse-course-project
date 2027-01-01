import type { ReactNode } from 'react';
import { Bidi } from './ui/Bidi';

/** One concept: its name, a few words about how well it is known, and a thin bar. A tap opens its explanation, and what else can be done with it. */
export default function ConceptBar({ name, explanation, level, note, children }: { name: string; explanation: string; level: number; note: ReactNode; children?: ReactNode }) {
  const percent = Math.round(level * 100);
  return (
    <details className="group">
      <summary className="flex min-h-11 list-none flex-col justify-center gap-1.5 rounded-lg py-1 [&::-webkit-details-marker]:hidden">
        <span className="flex items-baseline justify-between gap-3">
          <span className="font-medium group-open:underline group-open:underline-offset-4">
            <Bidi>{name}</Bidi>
          </span>
          <span className="shrink-0 text-sm text-zinc-600">{note}</span>
        </span>
        <span aria-hidden className="block h-1.5 overflow-hidden rounded-full bg-zinc-200">
          <span className="block h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
        </span>
      </summary>
      {explanation && (
        <p className="pt-1 pb-2 text-sm text-zinc-600">
          <Bidi>{explanation}</Bidi>
        </p>
      )}
      {children}
    </details>
  );
}
