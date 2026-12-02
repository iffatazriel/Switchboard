import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

function renderInline(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /(`[^`]+`|\*\*[^*]+\*\*)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > last) {
      parts.push(text.slice(last, match.index));
    }
    const token = match[0];
    if (token.startsWith('`')) {
      parts.push(
        <code
          key={key++}
          className="font-mono text-[12.5px] text-[#ECECEC] bg-[#0D0D0D] border border-[#161616] px-1.5 py-0.5 rounded-[5px]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**')) {
      parts.push(
        <strong key={key++} className="font-semibold text-[#ECECEC]">
          {token.slice(2, -2)}
        </strong>
      );
    }
    last = regex.lastIndex;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

const CodeBlock: React.FC<{ lang: string; code: string }> = ({ lang, code }) => {
  const [copied, setCopied] = useState(false);
  return (
    <div className="my-2.5 rounded-[9px] border border-[#161616] bg-[#060606] overflow-hidden">
      <div className="px-3 py-1.5 border-b border-[#161616] flex items-center justify-between text-[11px] font-mono text-[#555555]">
        <span>{lang || 'code'}</span>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
          className="inline-flex items-center gap-1 text-[#8E8E8E] hover:text-[#ECECEC]"
        >
          {copied ? <Check size={12} /> : <Copy size={12} />}
          <span>{copied ? 'Disalin' : 'Salin'}</span>
        </button>
      </div>
      <pre className="p-3 font-mono text-[12px] leading-relaxed text-[#D8D8D8] overflow-x-auto">
        <code>{code}</code>
      </pre>
    </div>
  );
};

export const MarkdownContent: React.FC<{ content: string }> = ({ content }) => {
  const blocks: React.ReactNode[] = [];
  const fenceRegex = /```([a-zA-Z0-9_-]*)\r?\n([\s\S]*?)```/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let idx = 0;

  const pushProse = (raw: string) => {
    const lines = raw.split(/\r?\n/);
    for (const line of lines) {
      if (!line.trim()) {
        blocks.push(<div key={idx++} className="h-2" />);
        continue;
      }
      const hMatch = line.match(/^(#{1,3})\s+(.+)$/);
      if (hMatch) {
        blocks.push(
          <div key={idx++} className="text-[14.5px] font-semibold text-[#ECECEC] pt-1">
            {renderInline(hMatch[2])}
          </div>
        );
        continue;
      }
      const liMatch = line.match(/^\s*([-*]|\d+\.)\s+(.+)$/);
      if (liMatch) {
        blocks.push(
          <div key={idx++} className="flex gap-2 pl-1 text-[14px] leading-[1.68] text-[#D8D8D8]">
            <span className="text-[#555555] shrink-0">{liMatch[1]}</span>
            <span className="flex-1">{renderInline(liMatch[2])}</span>
          </div>
        );
        continue;
      }
      blocks.push(
        <p key={idx++} className="text-[14px] leading-[1.68] text-[#D8D8D8]">
          {renderInline(line)}
        </p>
      );
    }
  };

  while ((m = fenceRegex.exec(content)) !== null) {
    if (m.index > last) pushProse(content.slice(last, m.index));
    blocks.push(<CodeBlock key={idx++} lang={m[1]} code={m[2].replace(/\n$/, '')} />);
    last = fenceRegex.lastIndex;
  }
  if (last < content.length) pushProse(content.slice(last));

  return <div className="flex flex-col gap-0.5 break-words">{blocks}</div>;
};
