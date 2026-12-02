import React, { useEffect, useRef, useState } from 'react';
import { FitAddon } from '@xterm/addon-fit';
import { Terminal } from '@xterm/xterm';
import '@xterm/xterm/css/xterm.css';
import { RefreshCw, Trash2 } from 'lucide-react';

interface XtermTerminalProps {
  workspaceId?: string;
  sessionId: string | null;
}

export const XtermTerminal: React.FC<XtermTerminalProps> = ({ workspaceId, sessionId }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const [status, setStatus] = useState<'connecting' | 'connected' | 'closed'>('connecting');
  const [reconnectKey, setReconnectKey] = useState(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const term = new Terminal({
      cursorBlink: true,
      fontFamily: "'JetBrains Mono', ui-monospace, monospace",
      fontSize: 12.5,
      lineHeight: 1.4,
      theme: {
        background: '#000000',
        foreground: '#E5E5E5',
        cursor: '#EDEDED',
        cursorAccent: '#000000',
        selectionBackground: '#262626',
        black: '#0A0A0A',
        brightBlack: '#555555',
        white: '#DCDCDC',
        brightWhite: '#FFFFFF',
      },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(el);
    termRef.current = term;

    const fitAndResize = () => {
      try {
        fit.fit();
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }));
        }
      } catch {
        // ignore resize errors while unmounted
      }
    };

    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const qs = new URLSearchParams();
    if (workspaceId) qs.set('workspaceId', workspaceId);
    if (sessionId) qs.set('sessionId', sessionId);
    const ws = new WebSocket(`${proto}://${window.location.host}/ws/pty?${qs.toString()}`);
    wsRef.current = ws;
    setStatus('connecting');

    ws.onopen = () => {
      setStatus('connected');
      setTimeout(fitAndResize, 50);
    };
    ws.onmessage = (ev) => {
      if (typeof ev.data === 'string') term.write(ev.data);
    };
    ws.onclose = () => setStatus('closed');
    ws.onerror = () => setStatus('closed');

    const dataDisp = term.onData((data) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'input', data }));
      }
    });

    const ro = new ResizeObserver(() => fitAndResize());
    ro.observe(el);

    return () => {
      ro.disconnect();
      dataDisp.dispose();
      try {
        ws.close();
      } catch {
        // ignore
      }
      term.dispose();
      termRef.current = null;
      wsRef.current = null;
    };
  }, [workspaceId, sessionId, reconnectKey]);

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-black">
      <div className="px-3 py-1.5 border-b border-[#161616] flex items-center justify-between text-[11px] font-mono text-[#8E8E8E]">
        <span>
          PTY ·{' '}
          {status === 'connected'
            ? 'terhubung (interaktif)'
            : status === 'connecting'
              ? 'menghubungkan...'
              : 'terputus'}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => termRef.current?.clear()}
            title="Bersihkan layar terminal"
            className="p-1 rounded hover:bg-[#141414] hover:text-[#ECECEC]"
          >
            <Trash2 size={12} />
          </button>
          <button
            type="button"
            onClick={() => setReconnectKey((k) => k + 1)}
            title="Restart shell PTY"
            className="p-1 rounded hover:bg-[#141414] hover:text-[#ECECEC]"
          >
            <RefreshCw size={12} />
          </button>
        </div>
      </div>
      <div ref={containerRef} className="flex-1 min-h-0 p-2 overflow-hidden bg-black" />
    </div>
  );
};
