package app.involvex.sync.termux

import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.InetSocketAddress
import java.net.Socket
import java.nio.charset.StandardCharsets
import java.util.concurrent.Executors

/**
 * Loopback client for the Termux PTY daemon on 127.0.0.1:17394.
 * One live socket. JSON-lines in both directions.
 */
object InvxTermuxTerminal {
  const val HOST = "127.0.0.1"
  const val PORT = 17394

  @Volatile var onData: ((String) -> Unit)? = null
  @Volatile var onClosed: ((String) -> Unit)? = null

  private val io = Executors.newCachedThreadPool()
  private val lock = Any()
  private var socket: Socket? = null
  private var writer: OutputStreamWriter? = null

  fun connect(timeoutMs: Long = 5_000L) {
    closeQuiet(null)
    val deadline = System.currentTimeMillis() + timeoutMs.coerceIn(1_000L, 15_000L)
    var last: Exception? = null
    while (System.currentTimeMillis() < deadline) {
      val sock = Socket()
      try {
        sock.connect(InetSocketAddress(HOST, PORT), 400)
        sock.tcpNoDelay = true
        val out = OutputStreamWriter(sock.getOutputStream(), StandardCharsets.UTF_8)
        synchronized(lock) {
          socket = sock
          writer = out
        }
        startReader(sock)
        return
      } catch (e: Exception) {
        last = e
        try {
          sock.close()
        } catch (_: Exception) {
        }
        try {
          Thread.sleep(120)
        } catch (_: InterruptedException) {
          break
        }
      }
    }
    throw Exception(
      "Could not connect to Termux terminal on $HOST:$PORT. " +
        "Install python in Termux: pkg install python. " +
        (last?.message ?: "daemon did not start"),
    )
  }

  fun sendInput(dataB64: String) {
    writeLine(JSONObject().put("t", "data").put("d", dataB64))
  }

  fun resize(cols: Int, rows: Int) {
    writeLine(JSONObject().put("t", "resize").put("c", cols).put("r", rows))
  }

  fun close() {
    try {
      writeLine(JSONObject().put("t", "close"))
    } catch (_: Exception) {
    }
    closeQuiet("closed")
  }

  private fun startReader(sock: Socket) {
    io.execute {
      var reason = "shell exited"
      try {
        val reader =
          BufferedReader(InputStreamReader(sock.getInputStream(), StandardCharsets.UTF_8))
        while (true) {
          val line = reader.readLine() ?: break
          if (line.isBlank()) continue
          val msg =
            try {
              JSONObject(line)
            } catch (_: Exception) {
              continue
            }
          when (msg.optString("t")) {
            "data" -> {
              val data = msg.optString("d")
              if (data.isNotEmpty()) onData?.invoke(data)
            }
            "exit" -> {
              val code = msg.optInt("code", 0)
              reason = "shell exited ($code)"
              break
            }
          }
        }
      } catch (e: Exception) {
        reason = e.message ?: "terminal socket closed"
      } finally {
        val stillOurs =
          synchronized(lock) {
            socket === sock
          }
        if (stillOurs) {
          closeQuiet(reason)
        }
      }
    }
  }

  private fun closeQuiet(reason: String?) {
    val toClose: Socket?
    synchronized(lock) {
      toClose = socket
      socket = null
      writer = null
    }
    if (toClose != null) {
      try {
        toClose.close()
      } catch (_: Exception) {
      }
      if (reason != null) onClosed?.invoke(reason)
    }
  }

  private fun writeLine(obj: JSONObject) {
    synchronized(lock) {
      val out = writer ?: throw Exception("terminal socket is not connected")
      out.write(obj.toString())
      out.write("\n")
      out.flush()
    }
  }
}
