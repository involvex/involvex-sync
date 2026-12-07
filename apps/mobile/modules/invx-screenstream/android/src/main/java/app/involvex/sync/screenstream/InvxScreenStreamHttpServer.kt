package app.involvex.sync.screenstream

import android.content.Context
import android.util.Log
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.io.OutputStream
import java.net.Inet4Address
import java.net.InetAddress
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.net.SocketException
import java.nio.charset.Charset
import java.util.Collections
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Minimal LAN HTTP server: viewer page, JPEG / MJPEG, PIN cookie exchange.
 */
class InvxScreenStreamHttpServer(
  private val context: Context,
  private val port: Int,
) {
  private val running = AtomicBoolean(false)
  private var serverSocket: ServerSocket? = null
  private val pool = Executors.newCachedThreadPool()
  private var acceptThread: Thread? = null
  private var htmlBytes: ByteArray? = null

  fun start(): List<String> {
    if (!running.compareAndSet(false, true)) {
      return InvxScreenStreamBridge.urls
    }
    htmlBytes = loadAsset("screenstream/index.html")
    val ss = ServerSocket(port, 32, InetAddress.getByName("0.0.0.0"))
    serverSocket = ss
    val urls = discoverUrls(port)
    InvxScreenStreamBridge.urls = urls
    InvxScreenStreamBridge.port = port
    InvxScreenStreamBridge.listening = true

    acceptThread =
      Thread(
        {
          while (running.get()) {
            try {
              val socket = ss.accept()
              pool.execute { handleClient(socket) }
            } catch (_: SocketException) {
              break
            } catch (e: Exception) {
              if (running.get()) Log.w(TAG, "accept: ${e.message}")
            }
          }
        },
        "invx-screenstream-accept",
      ).also { it.isDaemon = true; it.start() }

    return urls
  }

  fun stop() {
    if (!running.compareAndSet(true, false)) return
    InvxScreenStreamBridge.listening = false
    InvxScreenStreamBridge.urls = emptyList()
    try {
      serverSocket?.close()
    } catch (_: Exception) {
    }
    serverSocket = null
    try {
      acceptThread?.join(1000)
    } catch (_: Exception) {
    }
    acceptThread = null
  }

  private fun handleClient(socket: Socket) {
    try {
      socket.soTimeout = 30_000
      val input = BufferedInputStream(socket.getInputStream())
      val output = BufferedOutputStream(socket.getOutputStream())
      val request = readRequest(input) ?: run {
        socket.close()
        return
      }
      val hostOk = hostAllowed(request.headers["host"])
      if (!hostOk) {
        writeResponse(output, 400, "text/plain; charset=utf-8", "bad host".toByteArray())
        return
      }

      val path = request.path.substringBefore('?')
      val query = parseQuery(request.path.substringAfter('?', ""))
      val cookieToken = parseCookie(request.headers["cookie"])
      val hasAccess = !InvxScreenStreamBridge.pinEnabled ||
        cookieToken == InvxScreenStreamBridge.accessToken ||
        query["token"] == InvxScreenStreamBridge.accessToken

      when {
        request.method == "GET" && path == "/" -> {
          val token = query["token"]
          if (
            InvxScreenStreamBridge.pinEnabled &&
            !token.isNullOrBlank() &&
            token == InvxScreenStreamBridge.accessToken
          ) {
            writeRedirectWithCookie(output, "/", InvxScreenStreamBridge.accessToken)
            return
          }
          val html = htmlBytes ?: "missing viewer".toByteArray()
          writeResponse(output, 200, "text/html; charset=utf-8", html)
        }
        request.method == "POST" && path == "/pin" -> {
          handlePin(request, input, output)
        }
        request.method == "GET" && path == "/jpeg" -> {
          if (!hasAccess) {
            writeResponse(output, 401, "text/plain; charset=utf-8", "pin required".toByteArray())
            return
          }
          val jpeg = InvxScreenStreamBridge.latestJpeg
          if (jpeg == null) {
            writeResponse(output, 204, "text/plain; charset=utf-8", ByteArray(0))
          } else {
            writeResponse(output, 200, "image/jpeg", jpeg, cache = false)
          }
        }
        request.method == "GET" && path == "/mjpeg" -> {
          if (!hasAccess) {
            writeResponse(output, 401, "text/plain; charset=utf-8", "pin required".toByteArray())
            return
          }
          streamMjpeg(output)
        }
        request.method == "GET" && path == "/status" -> {
          if (!hasAccess) {
            writeResponse(output, 401, "application/json", """{"ok":false}""".toByteArray())
            return
          }
          val json =
            """{"listening":${InvxScreenStreamBridge.listening},"capturing":${InvxScreenStreamBridge.capturing},"hasImage":${InvxScreenStreamBridge.latestJpeg != null}}"""
          writeResponse(output, 200, "application/json; charset=utf-8", json.toByteArray())
        }
        else -> {
          writeResponse(output, 404, "text/plain; charset=utf-8", "not found".toByteArray())
        }
      }
    } catch (e: Exception) {
      Log.d(TAG, "client: ${e.message}")
    } finally {
      try {
        socket.close()
      } catch (_: Exception) {
      }
    }
  }

  private fun handlePin(
    request: HttpRequest,
    input: InputStream,
    output: OutputStream,
  ) {
    if (InvxScreenStreamBridge.isPinBlocked()) {
      val rem = InvxScreenStreamBridge.pinBlockRemainingMs()
      writeResponse(
        output,
        429,
        "application/json; charset=utf-8",
        """{"ok":false,"blockedMs":$rem}""".toByteArray(),
      )
      return
    }
    val bodyLen = request.headers["content-length"]?.toIntOrNull() ?: 0
    val bodyBytes =
      if (bodyLen > 0 && bodyLen < 4096) {
        ByteArray(bodyLen).also { input.read(it) }
      } else {
        ByteArray(0)
      }
    val body = String(bodyBytes, Charsets.UTF_8)
    val pin =
      Regex("\"pin\"\\s*:\\s*\"(\\d{4,8})\"").find(body)?.groupValues?.get(1)
        ?: Regex("pin=(\\d{4,8})").find(body)?.groupValues?.get(1)
        ?: body.trim().takeIf { it.matches(Regex("\\d{4,8}")) }
    if (pin != null && pin == InvxScreenStreamBridge.pin) {
      InvxScreenStreamBridge.resetPinGate()
      writeResponse(
        output,
        204,
        "text/plain; charset=utf-8",
        ByteArray(0),
        extraHeaders =
          listOf(
            "Set-Cookie: ${InvxScreenStreamBridge.COOKIE_NAME}=${InvxScreenStreamBridge.accessToken}; Path=/; HttpOnly; SameSite=Strict",
          ),
      )
    } else {
      val blocked = InvxScreenStreamBridge.recordWrongPin()
      writeResponse(
        output,
        403,
        "application/json; charset=utf-8",
        """{"ok":false,"blockedMs":$blocked}""".toByteArray(),
      )
    }
  }

  private fun streamMjpeg(output: OutputStream) {
    val boundary = "invxframe"
    val header =
      buildString {
        append("HTTP/1.1 200 OK\r\n")
        append("Content-Type: multipart/x-mixed-replace; boundary=$boundary\r\n")
        append("Cache-Control: no-store, no-cache, must-revalidate\r\n")
        append("Pragma: no-cache\r\n")
        append("Connection: close\r\n")
        append("\r\n")
      }.toByteArray(Charsets.US_ASCII)
    output.write(header)
    output.flush()

    var version = -1L
    while (running.get() && InvxScreenStreamBridge.listening) {
      val pair = InvxScreenStreamBridge.awaitJpegNewerThan(version, 2_000) ?: continue
      val (jpeg, ver) = pair
      version = ver
      val part =
        buildString {
          append("--$boundary\r\n")
          append("Content-Type: image/jpeg\r\n")
          append("Content-Length: ${jpeg.size}\r\n")
          append("\r\n")
        }.toByteArray(Charsets.US_ASCII)
      try {
        output.write(part)
        output.write(jpeg)
        output.write("\r\n".toByteArray(Charsets.US_ASCII))
        output.flush()
      } catch (_: Exception) {
        break
      }
    }
  }

  private fun writeRedirectWithCookie(output: OutputStream, location: String, token: String) {
    val bytes =
      buildString {
        append("HTTP/1.1 303 See Other\r\n")
        append("Location: $location\r\n")
        append("Set-Cookie: ${InvxScreenStreamBridge.COOKIE_NAME}=$token; Path=/; HttpOnly; SameSite=Strict\r\n")
        append("Content-Length: 0\r\n")
        append("Connection: close\r\n")
        append("\r\n")
      }.toByteArray(Charsets.US_ASCII)
    output.write(bytes)
    output.flush()
  }

  private fun writeResponse(
    output: OutputStream,
    code: Int,
    contentType: String,
    body: ByteArray,
    cache: Boolean = true,
    extraHeaders: List<String> = emptyList(),
  ) {
    val status =
      when (code) {
        200 -> "OK"
        204 -> "No Content"
        303 -> "See Other"
        400 -> "Bad Request"
        401 -> "Unauthorized"
        403 -> "Forbidden"
        404 -> "Not Found"
        429 -> "Too Many Requests"
        else -> "OK"
      }
    val bytes =
      buildString {
        append("HTTP/1.1 $code $status\r\n")
        append("Content-Type: $contentType\r\n")
        append("Content-Length: ${body.size}\r\n")
        if (!cache) {
          append("Cache-Control: no-store, no-cache, must-revalidate\r\n")
          append("Pragma: no-cache\r\n")
        }
        for (h in extraHeaders) append("$h\r\n")
        append("Connection: close\r\n")
        append("\r\n")
      }.toByteArray(Charsets.US_ASCII)
    output.write(bytes)
    if (body.isNotEmpty()) output.write(body)
    output.flush()
  }

  private fun hostAllowed(hostHeader: String?): Boolean {
    if (hostHeader.isNullOrBlank()) return false
    val host = hostHeader.substringBefore(':').trim().lowercase()
    if (host == "localhost" || host == "127.0.0.1") return true
    // Strip IPv6 brackets
    val bare = host.removePrefix("[").removeSuffix("]")
    if (bare.matches(Regex("""\d{1,3}(\.\d{1,3}){3}"""))) return true
    if (bare.contains(':')) return true // IPv6 literal
    return false
  }

  private fun parseCookie(header: String?): String? {
    if (header.isNullOrBlank()) return null
    for (part in header.split(';')) {
      val kv = part.trim().split('=', limit = 2)
      if (kv.size == 2 && kv[0] == InvxScreenStreamBridge.COOKIE_NAME) {
        return kv[1]
      }
    }
    return null
  }

  private fun parseQuery(raw: String): Map<String, String> {
    if (raw.isBlank()) return emptyMap()
    return raw.split('&').mapNotNull { pair ->
      val parts = pair.split('=', limit = 2)
      if (parts.isEmpty() || parts[0].isBlank()) null
      else parts[0] to (parts.getOrNull(1) ?: "")
    }.toMap()
  }

  private fun readRequest(input: InputStream): HttpRequest? {
    val lineBytes = ByteArrayOutputStream()
    val headers = linkedMapOf<String, String>()
    var requestLine: String? = null
    while (true) {
      val b = input.read()
      if (b < 0) return null
      if (b == '\n'.code) {
        var line = lineBytes.toString(Charset.forName("US-ASCII"))
        if (line.endsWith("\r")) line = line.dropLast(1)
        lineBytes.reset()
        if (requestLine == null) {
          if (line.isBlank()) continue
          requestLine = line
        } else if (line.isEmpty()) {
          break
        } else {
          val idx = line.indexOf(':')
          if (idx > 0) {
            headers[line.substring(0, idx).trim().lowercase()] =
              line.substring(idx + 1).trim()
          }
        }
      } else {
        lineBytes.write(b)
        if (lineBytes.size() > 8192) return null
      }
    }
    val rl = requestLine ?: return null
    val parts = rl.split(' ')
    if (parts.size < 2) return null
    return HttpRequest(parts[0].uppercase(), parts[1], headers)
  }

  private fun loadAsset(path: String): ByteArray {
    context.assets.open(path).use { input ->
      return input.readBytes()
    }
  }

  companion object {
    private const val TAG = "InvxScreenStreamHttp"

    fun discoverUrls(port: Int): List<String> {
      val out = mutableListOf<String>()
      try {
        val ifaces = Collections.list(NetworkInterface.getNetworkInterfaces())
        for (iface in ifaces) {
          if (!iface.isUp || iface.isLoopback) continue
          for (addr in Collections.list(iface.inetAddresses)) {
            if (addr is Inet4Address && !addr.isLoopbackAddress) {
              out.add("http://${addr.hostAddress}:$port/")
            }
          }
        }
      } catch (e: Exception) {
        Log.w(TAG, "address discovery: ${e.message}")
      }
      if (out.isEmpty()) out.add("http://127.0.0.1:$port/")
      return out.distinct()
    }
  }

  private data class HttpRequest(
    val method: String,
    val path: String,
    val headers: Map<String, String>,
  )
}
