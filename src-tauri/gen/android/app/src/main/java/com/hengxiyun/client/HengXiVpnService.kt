package com.hengxiyun.client

import android.app.*
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.VpnService
import android.os.*
import java.io.File
import java.net.InetSocketAddress
import java.net.Socket
import hev.htproxy.TProxyService.*
import java.util.concurrent.Executors

class HengXiVpnService : VpnService() {
    companion object {
        @Volatile var activeInstance: HengXiVpnService? = null
        @Synchronized fun prepareAssets(context: android.content.Context) {
            val dir = File(context.filesDir, "mihomo").apply { mkdirs() }
            for (asset in context.assets.list("mihomo").orEmpty()) {
                val dest = File(dir, asset)
                if (!dest.isFile || dest.length() == 0L) {
                    val temp = File(dir, "$asset.tmp")
                    try {
                        context.assets.open("mihomo/$asset").use { input -> temp.outputStream().use { input.copyTo(it) } }
                        check(temp.renameTo(dest)) { "Geo 数据释放失败: $asset" }
                    } finally { temp.delete() }
                }
            }
        }
        const val START = "com.hengxiyun.client.VPN_START"
        const val STOP = "com.hengxiyun.client.VPN_STOP"
        @Volatile var running = false
            private set
        @Volatile var lastError = ""
            private set
    }
    private val worker = Executors.newSingleThreadExecutor()
    private var tun: ParcelFileDescriptor? = null
    private var core: java.lang.Process? = null
    @Volatile private var stopping = false

    override fun onCreate() {
        super.onCreate()
        activeInstance = this
        val manager = getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(NotificationChannel("vpn", "恒汐云 VPN", NotificationManager.IMPORTANCE_LOW))
        val stop = PendingIntent.getService(this, 1, Intent(this, HengXiVpnService::class.java).setAction(STOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val open = PendingIntent.getActivity(this, 2, Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val notification = Notification.Builder(this, "vpn")
            .setSmallIcon(android.R.drawable.stat_sys_warning)
            .setContentTitle("恒汐云 · 安全加速运行中")
            .setContentText("VPN 正在保护网络连接").setOngoing(true)
            .setContentIntent(open).addAction(Notification.Action.Builder(null, "断开", stop).build()).build()
        if (Build.VERSION.SDK_INT >= 34)
            startForeground(19090, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        else startForeground(19090, notification)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action != START) {
            forceStopNow()
            return START_NOT_STICKY
        }
        val configPath = intent.getStringExtra("configPath")
        worker.execute {
            if (stopping) { notifyUi("error", "VPN 正在断开，请稍后重试"); return@execute }
            if (running) { notifyUi("started", ""); return@execute }
            try {
                lastError = ""
                val dir = File(filesDir, "mihomo").apply { mkdirs() }
                File(dir, "mihomo.log").writeText("")
                val config = File(configPath ?: error("配置路径为空")).canonicalFile
                require(config == File(dir, "config.yaml").canonicalFile && config.isFile) { "配置路径必须为应用私有 config.yaml" }
                val useIpv6 = Regex("(?m)^ipv6: true\\s*$").containsMatchIn(config.readText())
                prepareAssets(applicationContext)
                val pb = ProcessBuilder(applicationInfo.nativeLibraryDir + "/libmihomo.so",
                    "-d", dir.absolutePath, "-f", config.absolutePath)
                    .directory(dir).redirectErrorStream(true)
                    .redirectOutput(ProcessBuilder.Redirect.to(File(dir, "mihomo.log")))
                val certDirs = listOf("/apex/com.android.conscrypt/cacerts", "/system/etc/security/cacerts")
                    .filter { File(it).isDirectory }
                if (certDirs.isNotEmpty()) pb.environment()["SSL_CERT_DIR"] = certDirs.joinToString(":")
                val process = pb.start()
                synchronized(this) {
                    if (stopping) { process.destroyForcibly(); return@execute }
                    core = process
                }
                val deadline = SystemClock.elapsedRealtime() + 8000
                var ready = false
                while (!stopping && SystemClock.elapsedRealtime() < deadline) {
                    check(process.isAlive) { "Mihomo 已退出，请查看 mihomo.log" }
                    ready = listOf(17890, 19090).any { port ->
                        try {
                            Socket().use { it.connect(InetSocketAddress("127.0.0.1", port), 150) }
                            true
                        } catch (_: Exception) { false }
                    }
                    if (ready) break
                    Thread.sleep(50)
                }
                if (stopping) return@execute
                check(ready) { "Mihomo 监听启动超时 (8s)，请查看 mihomo.log" }
                val tproxyFile = File(dir, "tproxy.yml")
                tproxyFile.writeText("""
                    tunnel:
                      mtu: 8500
                      ${if (useIpv6) "ipv6: 'fd00:198:18::1'" else ""}
                    socks5:
                      port: 17890
                      address: 127.0.0.1
                      udp: "udp"
                    mapdns:
                      address: 198.18.0.2
                      port: 53
                      network: 240.0.0.0
                      netmask: 240.0.0.0
                      cache-size: 10000
                    misc:
                      log-file: ${File(dir, "hev.log").absolutePath}
                      log-level: warn
                """.trimIndent() + "\n")
                val builder = Builder().setSession("恒汐云").addAddress("198.18.0.1", 30)
                    .addRoute("0.0.0.0", 0).addDnsServer("198.18.0.2")
                    .setMtu(8500).addDisallowedApplication(packageName)
                if (useIpv6) builder.addAddress("fd00:198:18::1", 126).addRoute("::", 0)
                if (Build.VERSION.SDK_INT >= 29) builder.setMetered(false)
                val pfd = builder.establish() ?: error("系统未授权 VPN")
                synchronized(this) {
                    if (stopping) { pfd.close(); return@execute }
                    tun = pfd
                    check(TProxyStartService(tproxyFile.absolutePath, pfd.fd)) { "hev JNI 启动失败" }
                }
                // JNI start creates a worker; detect an immediate config/init failure.
                Thread.sleep(100)
                if (stopping) return@execute
                check(TProxyIsRunning()) { "hev 转发线程退出，请查看 hev.log" }
                val child = synchronized(this) {
                    if (stopping) return@execute
                    running = true
                    core ?: return@execute
                }
                Handler(Looper.getMainLooper()).post {
                    synchronized(this) { if (!stopping && running) notifyUi("started", "") }
                }
                Thread {
                    while (child.isAlive && !stopping && TProxyIsRunning()) Thread.sleep(200)
                    val exit = if (child.isAlive) "hev stopped" else child.exitValue().toString()
                    synchronized(this) {
                        if (!stopping && core === child) {
                            lastError = "Mihomo 已退出 ($exit)，请查看 mihomo.log"
                            notifyUi("error", lastError)
                            forceStopNow()
                        }
                    }
                }.apply { isDaemon = true; start() }
            } catch (e: Exception) {
                lastError = e.message ?: e.toString()
                try {
                    File(filesDir, "mihomo").mkdirs()
                    File(filesDir, "mihomo/mihomo.log").appendText("\nVPN: $lastError\n")
                    notifyUi("error", lastError)
                } finally { forceStopNow() }
            }
        }
        return START_NOT_STICKY
    }

    private fun notifyUi(state: String, error: String) {
        sendBroadcast(Intent("com.hengxiyun.client.VPN_STATE").setPackage(packageName)
            .putExtra("state", state).putExtra("error", error))
    }
    // Teardown never queues behind startup; JNI joins its forwarding worker before fd close.
    // Only short resource publication sections share this lock; no startup I/O does.
    @Synchronized fun forceStopNow() {
        stopping = true
        running = false
        try { TProxyStopService() } catch (_: UnsatisfiedLinkError) {}
        val t = tun
        tun = null
        try { t?.close() } catch (_: Exception) {}
        val p = core
        core = null
        try { p?.destroyForcibly() } catch (_: Exception) {}
        try { stopForeground(STOP_FOREGROUND_REMOVE) } catch (_: Exception) {}
        try { notifyUi("stopped", lastError) } finally { stopSelf() }
    }
    override fun onRevoke() { forceStopNow(); super.onRevoke() }
    override fun onDestroy() {
        forceStopNow()
        if (activeInstance === this) activeInstance = null
        worker.shutdownNow()
        super.onDestroy()
    }
}
