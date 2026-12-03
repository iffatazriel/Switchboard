import React, { useEffect, useRef } from 'react';
import { FitAddon } from '@xterm/addon-fit';
import { Terminal } from '@xterm/xterm';
import '@xterm/xterm/css/xterm.css';
import { wsUrl } from '../api';

export type TermStatus = 'connecting' | 'connected' | 'exited' | 'closed';

interface XtermTerminalProps {
  termId: string;
  workspaceId?: string;
  sessionId: string | null;
  agentId?: string;
  active: boolean;
  connectKey: number;
  onStatus?: (status: TermStatus) => void;
}

export const XtermTerminal: React.FC<XtermTerminalProps> = ({
  termId,
  workspaceId,
  sessionId,
  agentId,
  active,
  connectKey,
  onStatus,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<(() => void) | null>(null);
  const statusRef = useRef(onStatus);
  statusRef.current = onStatus;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const term = new Terminal({
      cursorBlink: true,
      fontFamily: "'JetBrains Mono', ui-monospace, monospace",
      fontSize: 12.5,
      lineHeight: 1.35,
      scrollback: 5000,
      allowProposedApi: true,
      theme: {
        background: '#000000',
        foreground: '#E5E5E5',
        cursor: '#EDEDED',
        cursorAccent: '#000000',
        selectionBackground: '#2A2A2A',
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
    try {
      fit.fit();
    } catch {
      // container not laid out yet
    }

    const qs = new URLSearchParams({ termId, cols: String(term.cols || 100), rows: String(term.rows || 30) });
    if (workspaceId) qs.set('workspaceId', workspaceId);
    if (sessionId) qs.set('sessionId', sessionId);
    if (agentId) qs.set('agentId', agentId);
    const ws = new WebSocket(wsUrl(`/ws/pty?${qs.toString()}`));
    statusRef.current?.('connecting');

    const fitAndResize = () => {
      if (!el.offsetWidth || !el.offsetHeight) return;
      try {
        fit.fit();
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }));
        }
      } catch {
        // ignore resize errors while unmounted
      }
    };
    fitRef.current = fitAndResize;

    ws.onopen = () => {
      statusRef.current?.('connected');
      setTimeout(fitAndResize, 30);
    };
    ws.onmessage = (ev) => {
      if (typeof ev.data !== 'string') return;
      if (ev.data.startsWith('{"type":"exit"')) {
        statusRef.current?.('exited');
        return;
      }
      term.write(ev.data);
    };
    ws.onclose = () => statusRef.current?.('closed');

    const dataDisp = term.onData((data) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'input', data }));
    });

    const ro = new ResizeObserver(() => fitAndResize());
    ro.observe(el);

    return () => {
      ro.disconnect();
      dataDisp.dispose();
      ws.onclose = null;
      ws.onmessage = null;
      try {
        ws.close();
      } catch {
        // ignore
      }
      term.dispose();
      termRef.current = null;
      fitRef.current = null;
    };
  }, [termId, workspaceId, sessionId, agentId, connectKey]);

  useEffect(() => {
    if (!active) return;
    const id = requestAnimationFrame(() => {
      fitRef.current?.();
      termRef.current?.focus();
    });
    return () => cancelAnimationFrame(id);
  }, [active]);

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 p-2 overflow-hidden bg-black"
      style={{ visibility: active ? 'visible' : 'hidden' }}
    />
  );
};
