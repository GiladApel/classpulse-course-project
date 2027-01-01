import { lazy, Suspense, useState } from 'react';
import { Sparkles } from '../lib/icons';

const CopilotPanel = lazy(() => import('./CopilotPanel'));

/**
 * The Course Copilot's one place on a screen: a button in the corner that opens its panel (ADR-020). It sits at the end
 * edge, and the page keeps free room under its content, so it never covers an answer or a button.
 */
export default function Copilot({ courseId, lecturer }: { courseId: string; lecturer: boolean }) {
  const [opened, setOpened] = useState(false);
  const [open, setOpen] = useState(false);
  return (
    <>
      <div aria-hidden className="h-16" />
      <button
        onClick={() => {
          setOpened(true);
          setOpen(true);
        }}
        className="fixed end-4 bottom-4 z-20 inline-flex min-h-12 items-center gap-2 rounded-full border border-zinc-300 bg-white px-5 font-medium shadow-lg hover:bg-zinc-50"
      >
        <Sparkles aria-hidden className="size-5" />
        שאלו את החומר
      </button>
      {/* Mounted once it was opened, so closing the panel keeps the conversation. */}
      {opened && (
        <Suspense>
          <CopilotPanel courseId={courseId} lecturer={lecturer} open={open} onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </>
  );
}
