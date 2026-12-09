// A long message drawn folded to its first lines, with Show more and Show less; render draws the shown text (Slack's
// mentions, links). Copying, sending and drafts always use the whole message.
import { memo, useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { foldText } from '../../shared/fold';

export const Folded = memo(function Folded({ text, render = (t) => t }: { text: string; render?: (text: string) => ReactNode }): ReactElement {
  const [open, setOpen] = useState(false);
  const fold = useMemo(() => foldText(text), [text]);
  if (!fold) return <>{render(text)}</>;
  return (
    <>
      {render(open ? text : fold.preview)}
      <button
        type="button"
        className="fold-more"
        aria-expanded={open}
        onClick={(e) => {
          const message = e.currentTarget.parentElement;
          setOpen(!open);
          if (open) requestAnimationFrame(() => message?.scrollIntoView({ block: 'nearest' }));
        }}
      >
        {open ? 'Show less' : fold.more}
      </button>
    </>
  );
});
