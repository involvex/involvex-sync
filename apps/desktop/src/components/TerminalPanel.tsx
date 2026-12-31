import {
  MAX_TERMINAL_DATA_BYTES,
  fromBase64,
  toBase64,
} from "@involvex/protocol";
import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import { useEffect, useRef, useState } from "react";
import type { SyncSession } from "../services/session";
import "@xterm/xterm/css/xterm.css";

export type TerminalSink = {
  onData: (data: { sessionId: string; data: string }) => void;
  onClose: (close: { sessionId: string; reason?: string }) => void;
};

export type TerminalPanelProps = {
  live: boolean;
  peerName: string;
  session: SyncSession | null;
  sinkRef: { current: TerminalSink | null };
};

function newSessionId(): string {
  return crypto.randomUUID().replace(/-/g, "");
}

/** Interactive Termux PTY from the paired phone. LAN only. */
export function TerminalPanel(props: TerminalPanelProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const decoderRef = useRef(new TextDecoder("utf-8", { fatal: false }));
  const sessionIdRef = useRef<string | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  const [status, setStatus] = useState("Idle");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const term = new Terminal({
      convertEol: false,
      cursorBlink: true,
      fontFamily: '"Red Hat Mono", ui-monospace, monospace',
      fontSize: 13,
      theme: {
        background: "#0b0f0c",
        foreground: "#e1e3de",
        cursor: "#93d5ae",
      },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(host);
    fit.fit();
    termRef.current = term;
    fitRef.current = fit;
    decoderRef.current = new TextDecoder("utf-8", { fatal: false });

    const sendResize = () => {
      const id = sessionIdRef.current;
      const session = propsRef.current.session;
      if (!id || !session) return;
      const cols = term.cols;
      const rows = term.rows;
      void session
        .sendTerminalResize({ sessionId: id, cols, rows })
        .catch(() => {
          /* resize is best-effort while the PTY is live */
        });
    };

    const dataDisposable = term.onData((text) => {
      const id = sessionIdRef.current;
      const session = propsRef.current.session;
      if (!id || !session) return;
      const bytes = new TextEncoder().encode(text);
      for (
        let offset = 0;
        offset < bytes.length;
        offset += MAX_TERMINAL_DATA_BYTES
      ) {
        const slice = bytes.subarray(
          offset,
          Math.min(offset + MAX_TERMINAL_DATA_BYTES, bytes.length),
        );
        void session
          .sendTerminalData({ sessionId: id, data: toBase64(slice) })
          .catch((e) => {
            setStatus(e instanceof Error ? e.message : String(e));
          });
      }
    });

    const observer = new ResizeObserver(() => {
      fit.fit();
      sendResize();
    });
    observer.observe(host);

    props.sinkRef.current = {
      onData: (payload) => {
        if (payload.sessionId !== sessionIdRef.current) return;
        const bytes = fromBase64(payload.data);
        term.write(decoderRef.current.decode(bytes, { stream: true }));
      },
      onClose: (payload) => {
        if (payload.sessionId !== sessionIdRef.current) return;
        sessionIdRef.current = null;
        setOpen(false);
        const reason = payload.reason?.trim() || "closed";
        term.writeln(`\r\n[session closed: ${reason}]`);
        setStatus(reason);
      },
    };

    return () => {
      props.sinkRef.current = null;
      const id = sessionIdRef.current;
      const session = propsRef.current.session;
      if (id && session) {
        void session.sendTerminalClose({ sessionId: id }).catch(() => {
          /* ignore */
        });
      }
      sessionIdRef.current = null;
      dataDisposable.dispose();
      observer.disconnect();
      term.dispose();
      termRef.current = null;
      fitRef.current = null;
    };
  }, [props.sinkRef]);

  const connect = async () => {
    const session = props.session;
    const term = termRef.current;
    const fit = fitRef.current;
    if (!session || !term || !fit) return;
    if (!props.live) {
      setStatus("Connect the phone on LAN first");
      return;
    }
    if (!session.activePeerOnLan()) {
      setStatus("Terminal requires LAN");
      return;
    }
    if (sessionIdRef.current) {
      await session
        .sendTerminalClose({ sessionId: sessionIdRef.current })
        .catch(() => {
          /* ignore */
        });
    }
    fit.fit();
    term.reset();
    decoderRef.current = new TextDecoder("utf-8", { fatal: false });
    const sessionId = newSessionId();
    sessionIdRef.current = sessionId;
    setOpen(true);
    setStatus(`Connecting to ${props.peerName}…`);
    try {
      await session.sendTerminalOpen({
        sessionId,
        cols: term.cols || 80,
        rows: term.rows || 24,
      });
      setStatus(`Live · ${props.peerName}`);
      term.focus();
    } catch (e) {
      sessionIdRef.current = null;
      setOpen(false);
      setStatus(e instanceof Error ? e.message : String(e));
    }
  };

  const disconnect = async () => {
    const session = props.session;
    const id = sessionIdRef.current;
    sessionIdRef.current = null;
    setOpen(false);
    if (session && id) {
      await session.sendTerminalClose({ sessionId: id }).catch(() => {
        /* ignore */
      });
    }
    setStatus("Disconnected");
  };

  return (
    <article className="card terminal-card">
      <div className="card-header">
        <h2>Phone terminal</h2>
        <div className="row">
          <button
            type="button"
            disabled={!props.live || open}
            onClick={() => void connect()}
          >
            Connect
          </button>
          <button
            type="button"
            className="ghost"
            disabled={!open}
            onClick={() => void disconnect()}
          >
            Disconnect
          </button>
        </div>
      </div>
      <p className="muted small">
        Interactive InVx Termux shell on this LAN. The phone must enable Allow
        remote terminal. Frames never use the relay. Needs python in Termux
        (`pkg install python`).
      </p>
      <p className="hint">{status}</p>
      <div ref={hostRef} className="terminal-host" />
    </article>
  );
}
