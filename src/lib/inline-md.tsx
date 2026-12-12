/**
 * Minimal, safe inline Markdown for step text: **bold**, *italic* / _italic_, [links](https://…), `code`.
 * Produces React nodes, never raw HTML.
 */
import { Fragment, type ReactNode } from 'react';

const TOKEN = /(\*\*([^*]+)\*\*|\*([^*]+)\*|_([^_]+)_|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\))/g;

export function InlineMarkdown({ text }: { text: string }): ReactNode {
  const out: ReactNode[] = [];
  let last = 0;
  let k = 0;
  for (const m of text.matchAll(TOKEN)) {
    if (m.index! > last) out.push(text.slice(last, m.index));
    if (m[2]) out.push(<strong key={k++}>{m[2]}</strong>);
    else if (m[3] || m[4]) out.push(<em key={k++}>{m[3] ?? m[4]}</em>);
    else if (m[5]) out.push(<code key={k++}>{m[5]}</code>);
    else if (m[6]) {
      const href = m[7];
      const safe = /^(https?:\/\/|\/|#)/.test(href) ? href : undefined;
      out.push(safe ? <a key={k++} href={safe}>{m[6]}</a> : m[6]);
    }
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return <Fragment>{out}</Fragment>;
}

/** Strip inline markdown to plain text (JSON-LD, announcements). */
export function stripInlineMarkdown(text: string): string {
  return text.replace(TOKEN, (_, _all, b, i1, i2, c, lt) => b ?? i1 ?? i2 ?? c ?? lt ?? '');
}
