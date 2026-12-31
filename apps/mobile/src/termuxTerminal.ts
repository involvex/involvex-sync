import {
  TERMUX_BASH,
  TERMUX_HOME,
  TERMUX_PREFIX,
  type TermuxRunCommandSpec,
} from "./termux";

/** Loopback port the Termux PTY daemon binds. Never advertised on the LAN. */
export const TERMUX_TERMINAL_PORT = 17394;

export const TERMUX_PYTHON = `${TERMUX_PREFIX}/bin/python3`;

/**
 * Stdlib-only PTY daemon. Started as `python3` with this source on stdin.
 * Serves exactly one Termux bash session, then exits.
 */
export const TERMUX_TERMINAL_DAEMON_PY = `import base64, json, os, pty, select, signal, socket, struct, subprocess, sys, termios, fcntl

PORT = ${TERMUX_TERMINAL_PORT}
HOST = "127.0.0.1"
CHUNK = 8192
BASH = os.environ.get("PREFIX", "${TERMUX_PREFIX}") + "/bin/bash"
HOME = os.environ.get("HOME", "${TERMUX_HOME}")
PREFIX = os.environ.get("PREFIX", "${TERMUX_PREFIX}")

def set_winsize(fd, cols, rows):
    cols = max(1, min(1000, int(cols)))
    rows = max(1, min(1000, int(rows)))
    fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack("HHHH", rows, cols, 0, 0))

def send(sock, obj):
    sock.sendall((json.dumps(obj) + "\\n").encode("utf-8"))

try:
    subprocess.Popen(["termux-wake-lock"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
except Exception:
    pass

srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
srv.bind((HOST, PORT))
srv.listen(1)
srv.settimeout(30)
try:
    conn, _ = srv.accept()
except socket.timeout:
    sys.exit(0)
finally:
    srv.close()

conn.settimeout(None)
master, slave = pty.openpty()
set_winsize(slave, 80, 24)

def preexec():
    os.setsid()
    try:
        fcntl.ioctl(slave, termios.TIOCSCTTY, 0)
    except Exception:
        pass

env = os.environ.copy()
env["TERM"] = "xterm-256color"
env["HOME"] = HOME
env["PREFIX"] = PREFIX
env["PATH"] = PREFIX + "/bin:" + env.get("PATH", "")
shell = BASH if os.path.exists(BASH) else "${TERMUX_BASH}"
proc = subprocess.Popen(
    [shell, "-l"],
    stdin=slave, stdout=slave, stderr=slave,
    preexec_fn=preexec,
    cwd=HOME,
    env=env,
    close_fds=True,
)
os.close(slave)

buf = b""
alive = True

def kill_child():
    try:
        os.killpg(proc.pid, signal.SIGHUP)
    except Exception:
        try:
            proc.terminate()
        except Exception:
            pass

try:
    while alive:
        ready, _, _ = select.select([master, conn], [], [], 0.5)
        if proc.poll() is not None:
            try:
                leftover = os.read(master, CHUNK)
                while leftover:
                    send(conn, {"t": "data", "d": base64.b64encode(leftover).decode("ascii")})
                    r, _, _ = select.select([master], [], [], 0)
                    leftover = os.read(master, CHUNK) if r else b""
            except Exception:
                pass
            code = proc.returncode if proc.returncode is not None else 0
            try:
                send(conn, {"t": "exit", "code": code})
            except Exception:
                pass
            break
        if master in ready:
            try:
                data = os.read(master, CHUNK)
            except OSError:
                data = b""
            if not data:
                code = proc.poll() if proc.poll() is not None else 0
                try:
                    send(conn, {"t": "exit", "code": code})
                except Exception:
                    pass
                break
            send(conn, {"t": "data", "d": base64.b64encode(data).decode("ascii")})
        if conn in ready:
            chunk = conn.recv(65536)
            if not chunk:
                kill_child()
                break
            buf += chunk
            while b"\\n" in buf:
                line, buf = buf.split(b"\\n", 1)
                if not line.strip():
                    continue
                try:
                    msg = json.loads(line.decode("utf-8"))
                except Exception:
                    continue
                t = msg.get("t")
                if t == "data":
                    raw = base64.b64decode(msg.get("d") or "")
                    if raw:
                        os.write(master, raw)
                elif t == "resize":
                    set_winsize(master, msg.get("c", 80), msg.get("r", 24))
                elif t == "close":
                    kill_child()
                    alive = False
                    break
finally:
    try:
        conn.close()
    except Exception:
        pass
    kill_child()
    try:
        os.close(master)
    except Exception:
        pass
`;

/** RUN_COMMAND spec: python3 reads the daemon from stdin. */
export function terminalDaemonSpec(): TermuxRunCommandSpec {
  return {
    commandPath: TERMUX_PYTHON,
    arguments: [],
    stdin: TERMUX_TERMINAL_DAEMON_PY,
    workdir: TERMUX_HOME,
    background: true,
    label: "involvex Sync terminal",
  };
}
