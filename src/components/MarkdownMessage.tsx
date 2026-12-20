import { Fragment } from 'react';
import { parseChatMarkdownBlocks } from '../utils/chatContext';

function renderInlineMarkdown(text: string) {
  const tokens: Array<{ type: 'text' | 'bold' | 'italic' | 'code'; value: string }> = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'text', value: text.slice(lastIndex, match.index) });
    }
    const raw = match[0];
    if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push({ type: 'bold', value: raw.slice(2, -2) });
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push({ type: 'code', value: raw.slice(1, -1) });
    } else if (raw.startsWith('*') && raw.endsWith('*')) {
      tokens.push({ type: 'italic', value: raw.slice(1, -1) });
    } else {
      tokens.push({ type: 'text', value: raw });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push({ type: 'text', value: text.slice(lastIndex) });
  }

  return tokens.map((tok, idx) => {
    if (tok.type === 'bold') {
      return (
        <strong key={idx} className="font-semibold text-foreground">
          {tok.value}
        </strong>
      );
    }
    if (tok.type === 'italic') {
      return (
        <em key={idx} className="italic">
          {tok.value}
        </em>
      );
    }
    if (tok.type === 'code') {
      return (
        <code
          key={idx}
          className="rounded-md bg-slate-200/75 px-1 py-0.5 font-mono text-[11px] text-slate-900 dark:bg-slate-800 dark:text-emerald-200"
        >
          {tok.value}
        </code>
      );
    }
    return <Fragment key={idx}>{tok.value}</Fragment>;
  });
}

export function MarkdownMessage({ text }: { text: string }) {
  const blocks = parseChatMarkdownBlocks(text);
  if (blocks.length === 0) {
    return <p className="text-[13px] leading-relaxed">{text}</p>;
  }

  return (
    <div className="space-y-2 text-[13px] leading-relaxed">
      {blocks.map((block, bIdx) => {
        if (block.type === 'heading') {
          return (
            <p key={bIdx} className="font-display text-xs font-bold text-foreground">
              {renderInlineMarkdown(block.lines[0])}
            </p>
          );
        }
        if (block.type === 'list') {
          return (
            <ul key={bIdx} className="list-disc space-y-1 pl-4">
              {block.lines.map((line, lIdx) => (
                <li key={lIdx}>{renderInlineMarkdown(line)}</li>
              ))}
            </ul>
          );
        }
        if (block.type === 'table' && block.headers && block.rows) {
          return (
            <div
              key={bIdx}
              className="overflow-x-auto rounded-xl border border-border bg-card/85"
            >
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-muted/70 font-semibold text-foreground">
                  <tr>
                    {block.headers.map((hdr, hIdx) => (
                      <th key={hIdx} className="px-3 py-2">
                        {renderInlineMarkdown(hdr)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {block.rows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-3 py-2 text-slate-700 dark:text-slate-300">
                          {renderInlineMarkdown(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        return <p key={bIdx}>{renderInlineMarkdown(block.lines.join(' '))}</p>;
      })}
    </div>
  );
}
