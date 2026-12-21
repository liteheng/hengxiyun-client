package com.hengxiyun.client

import android.Manifest
import android.app.Activity
import android.content.*
import android.net.VpnService
import android.net.Uri
import android.graphics.Color
import java.net.URI
import androidx.core.view.WindowInsetsControllerCompat
import android.os.*
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.core.view.WindowCompat
import org.json.JSONObject
import java.io.File

class MainActivity : TauriActivity() {
    private var web: WebView? = null
    private var pendingPath: String? = null
    private val receiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            event(intent?.getStringExtra("state") ?: "error", intent?.getStringExtra("error") ?: "")
        }
    }
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Thread {
            try { HengXiVpnService.prepareAssets(applicationContext) }
            catch (e: Exception) { android.util.Log.e("HengXiVPN", "Geo asset prewarm failed", e) }
        }.apply { name = "mihomo-assets"; isDaemon = true; start() }
        // SDK 34: keep WebView inside status/cutout and navigation bars.
        applySystemBars()
        pendingPath = savedInstanceState?.getString("vpnConfig")
        if (Build.VERSION.SDK_INT >= 33)
            registerReceiver(receiver, IntentFilter("com.hengxiyun.client.VPN_STATE"), RECEIVER_NOT_EXPORTED)
        else @Suppress("DEPRECATION") registerReceiver(receiver, IntentFilter("com.hengxiyun.client.VPN_STATE"))
    }
    private fun applySystemBars() {
        WindowCompat.setDecorFitsSystemWindows(window, true)
        window.statusBarColor = Color.parseColor("#070b12")
        window.navigationBarColor = Color.parseColor("#070b12")
        window.decorView.setBackgroundColor(Color.parseColor("#070b12"))
        WindowInsetsControllerCompat(window, window.decorView).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }
    }
    override fun onWebViewCreate(webView: WebView) {
        super.onWebViewCreate(webView)
        webView.settings.cacheMode = android.webkit.WebSettings.LOAD_NO_CACHE
        webView.clearCache(true)
        webView.setBackgroundColor(Color.parseColor("#070b12"))
        webView.settings.textZoom = 100
        webView.settings.useWideViewPort = true
        webView.settings.loadWithOverviewMode = false
        applySystemBars()
        web = webView
        webView.addJavascriptInterface(Bridge(), "HengXiAndroid")
    }
    private fun event(state: String, error: String = "") {
        val detail = JSONObject().put("state", state).put("error", error).toString()
        runOnUiThread { web?.evaluateJavascript("window.dispatchEvent(new CustomEvent('hengxi-vpn',{detail:$detail}))", null) }
    }
    private fun startVpn(path: String) {
        try {
            startForegroundService(Intent(this, HengXiVpnService::class.java)
                .setAction(HengXiVpnService.START).putExtra("configPath", path))
        } catch (e: Exception) { event("error", e.message ?: "启动失败") }
    }
    private fun prepareVpn() {
        val path = pendingPath ?: return
        val permission = VpnService.prepare(this)
        if (permission != null) {
            @Suppress("DEPRECATION")
            startActivityForResult(permission, 909)
        } else { pendingPath = null; startVpn(path) }
    }
    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        // Notification denial does not revoke VPN consent; Android still tracks the FGS.
        if (requestCode == 910) prepareVpn()
    }
    inner class Bridge {
        @JavascriptInterface fun openExternal(url: String): Boolean {
            val uri = try { URI(url) } catch (_: Exception) { return false }
            if (!uri.scheme.equals("https", ignoreCase = true) || uri.rawUserInfo != null ||
                uri.host.isNullOrEmpty() || (uri.port != -1 && uri.port != 443) ||
                uri.host.lowercase() !in setOf("account.litehengrui.top", "t.me")) return false
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
                .addCategory(Intent.CATEGORY_BROWSABLE)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            return try {
                if (intent.resolveActivity(packageManager) == null || isFinishing || isDestroyed) return false
                // Never wait for the UI thread here: WebView blocks it during a
                // synchronous JS interface call. Acknowledge the actual launch by event.
                runOnUiThread {
                    val ok = try { startActivity(intent); true } catch (_: Exception) { false }
                    val detail = JSONObject().put("url", url).put("ok", ok).toString()
                    web?.evaluateJavascript("window.dispatchEvent(new CustomEvent('hengxi-external',{detail:$detail}))", null)
                }
                true
            } catch (_: Exception) { false }
        }
        @JavascriptInterface fun prepareAndStartVpn(configPath: String): String {
            val file = File(configPath).canonicalFile
            if (file != File(filesDir, "mihomo/config.yaml").canonicalFile || !file.isFile)
                return JSONObject().put("error", "非法配置路径").toString()
            runOnUiThread {
                if (pendingPath != null) { event("error", "VPN 授权正在进行"); return@runOnUiThread }
                pendingPath = configPath
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED)
                    requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 910)
                else prepareVpn()
            }
            return "{\"status\":\"pending\"}"
        }
        @JavascriptInterface fun stopVpn() {
            HengXiVpnService.activeInstance?.forceStopNow()
            stopService(Intent(this@MainActivity, HengXiVpnService::class.java))
            runOnUiThread {
                pendingPath = null
                event("stopped")
            }
        }
        @JavascriptInterface fun isVpnRunning(): Boolean = HengXiVpnService.running
        @JavascriptInterface fun getWorkDir(): String = File(filesDir, "mihomo").apply { mkdirs() }.absolutePath
    }
    @Deprecated("Android activity result bridge")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == 909) {
            val path = pendingPath
            pendingPath = null
            if (resultCode == Activity.RESULT_OK && path != null) { event("authorized"); startVpn(path) }
            else event("denied", "用户取消 VPN 授权")
        }
    }
    override fun onSaveInstanceState(outState: Bundle) {
        outState.putString("vpnConfig", pendingPath)
        super.onSaveInstanceState(outState)
    }
    override fun onDestroy() {
        unregisterReceiver(receiver)
        web?.removeJavascriptInterface("HengXiAndroid")
        web = null
        super.onDestroy()
    }
}
