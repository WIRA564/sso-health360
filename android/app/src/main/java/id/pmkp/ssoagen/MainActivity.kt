package id.pmkp.ssoagen

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ContentValues
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.view.Gravity
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.LinearLayout
import android.widget.Toast
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject
import java.io.File

/** Aplikasi utama: web SSO Health360 di dalam aplikasi + jembatan ke agen WhatsApp. */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private var pilihFile: ValueCallback<Array<Uri>>? = null
    @Volatile private var hostSekarang = ""
    private val ASAL = "https://wira564.github.io"

    // Skrip "jembatan" yang meniru ekstensi Chrome, sehingga web petugas langsung mengenali agen Android.
    private val SHIM = """
        (function(){ if (window.__ssoAgen) return; window.__ssoAgen = 1;
          try { document.documentElement.dataset.ssoWa = 'android-1.0'; } catch(e) {}
          window.addEventListener('message', function(e){ var d = e.data;
            if (e.source !== window || !d || typeof d.type !== 'string' || d.type.indexOf('SSO_WA_') !== 0 || d.dariEkstensi) return;
            try { SSOAndroid.post(JSON.stringify(d)); } catch(_) {} });
          var oc = HTMLAnchorElement.prototype.click;
          HTMLAnchorElement.prototype.click = function(){ try { if (this.download) window.__unduhNama = this.download; } catch(_) {} return oc.apply(this, arguments); };
          function siap(){ try { document.documentElement.dataset.ssoWa = 'android-1.0'; } catch(e) {} window.postMessage({ type: 'SSO_WA_SIAP', dariEkstensi: true, versi: 'android-1.0' }, location.origin); }
          if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', siap); else siap();
        })();
    """.trimIndent()

    private val dengar: (JSONObject) -> Unit = { m -> if (m.optString("jenis") == "progres") kePage(m) }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        Agen.init(this)
        window.statusBarColor = Color.parseColor("#0F5C4D")
        val akar = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        web = WebView(this)
        akar.addView(web, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        val bar = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; setBackgroundColor(Color.parseColor("#0F5C4D")) }
        fun tombol(t: String, f: () -> Unit) = Button(this).apply {
            text = t; isAllCaps = false; setTextColor(Color.WHITE); setBackgroundColor(Color.TRANSPARENT); gravity = Gravity.CENTER; setOnClickListener { f() }
        }
        bar.addView(tombol("🌐 Peserta") { web.loadUrl(Agen.URL_WEB + "#masuk") }, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        bar.addView(tombol("🛠 Petugas") { web.loadUrl(Agen.URL_WEB + "#petugas") }, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        bar.addView(tombol("🤖 Agen WA") { startActivity(Intent(this, AgenActivity::class.java)) }, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        akar.addView(bar)
        setContentView(akar)

        with(web.settings) {
            javaScriptEnabled = true; domStorageEnabled = true; databaseEnabled = true
            mediaPlaybackRequiresUserGesture = false; allowFileAccess = false; allowContentAccess = true
            userAgentString = userAgentString + " SSOWAAgen/1.0"
        }
        web.addJavascriptInterface(Jembatan(), "SSOAndroid")
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            WebViewCompat.addDocumentStartJavaScript(web, SHIM, setOf(ASAL))
        }
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
                val u = r.url
                if (u.scheme == "https" && u.host == "wira564.github.io") return false
                bukaLuar(u); return true
            }
            override fun onPageStarted(v: WebView, url: String?, f: android.graphics.Bitmap?) { hostSekarang = Uri.parse(url ?: "").host ?: "" }
            override fun onPageFinished(v: WebView, url: String?) {
                hostSekarang = Uri.parse(url ?: "").host ?: ""
                if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT) && hostSekarang == "wira564.github.io") v.evaluateJavascript(SHIM, null)
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(v: WebView, cb: ValueCallback<Array<Uri>>, p: FileChooserParams): Boolean {
                pilihFile?.onReceiveValue(null); pilihFile = cb
                return try { startActivityForResult(p.createIntent().apply { putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.mode == FileChooserParams.MODE_OPEN_MULTIPLE) }, 41); true }
                catch (e: ActivityNotFoundException) { pilihFile = null; false }
            }
        }
        web.setDownloadListener { url, _, cd, mime, _ ->
            if (url.startsWith("blob:")) {
                web.evaluateJavascript("""(function(){ fetch('$url').then(r=>r.blob()).then(b=>{ var f=new FileReader(); f.onload=function(){ SSOAndroid.simpanFile(window.__unduhNama||'', f.result, b.type||'$mime'); }; f.readAsDataURL(b); }); })();""", null)
            } else bukaLuar(Uri.parse(url))
        }
        Agen.pendengar.add(dengar)
        web.loadUrl(intent?.dataString?.takeIf { it.startsWith(Agen.URL_WEB) } ?: (Agen.URL_WEB + "#petugas"))
    }

    override fun onDestroy() { Agen.pendengar.remove(dengar); super.onDestroy() }
    @Deprecated("Deprecated in Java")
    override fun onBackPressed() { if (web.canGoBack()) web.goBack() else @Suppress("DEPRECATION") super.onBackPressed() }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(req: Int, res: Int, data: Intent?) {
        @Suppress("DEPRECATION") super.onActivityResult(req, res, data)
        if (req == 41) {
            val hasil = if (res == RESULT_OK && data != null) {
                data.clipData?.let { c -> Array(c.itemCount) { c.getItemAt(it).uri } } ?: data.data?.let { arrayOf(it) }
            } else null
            pilihFile?.onReceiveValue(hasil); pilihFile = null
        }
    }

    private fun bukaLuar(u: Uri) {
        try { startActivity(Intent(Intent.ACTION_VIEW, u).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
        catch (e: Exception) { Toast.makeText(this, "Tidak ada aplikasi untuk membuka tautan ini.", Toast.LENGTH_SHORT).show() }
    }

    /** Kirim pesan ke halaman web (window.postMessage), hanya bila halaman SSO yang terbuka. */
    fun kePage(m: JSONObject) {
        runOnUiThread {
            if (hostSekarang != "wira564.github.io") return@runOnUiThread
            m.put("dariEkstensi", true)
            web.evaluateJavascript("window.postMessage(${m}, location.origin);", null)
        }
    }

    inner class Jembatan {
        @JavascriptInterface
        fun post(s: String) {
            if (hostSekarang != "wira564.github.io") return
            val d = try { JSONObject(s) } catch (e: Exception) { return }
            when (d.optString("type")) {
                "SSO_WA_KIRIM" -> kePage(Agen.mulaiKirim(this@MainActivity, d).put("type", "SSO_WA_TERIMA"))
                "SSO_WA_BERHENTI" -> Agen.berhenti()
                "SSO_WA_CEK" -> kePage(JSONObject().put("type", "SSO_WA_STATUS").put("berjalan", Agen.berjalan).put("i", Agen.i).put("total", Agen.antrean.size))
                "SSO_WA_BOT_SETEL" -> kePage(Agen.setelBot(d.optJSONObject("data") ?: JSONObject()).put("type", "SSO_WA_BOT_HASIL"))
                "SSO_WA_BOT_CEK" -> kePage(Agen.statusBot().put("type", "SSO_WA_BOT_HASIL"))
            }
        }

        @JavascriptInterface
        fun simpanFile(nama: String, dataUrl: String, mime: String) {
            if (hostSekarang != "wira564.github.io") return
            try {
                val koma = dataUrl.indexOf(','); val bytes = Base64.decode(dataUrl.substring(koma + 1), Base64.DEFAULT)
                val n = nama.ifBlank { "SSO-" + System.currentTimeMillis() + (if (mime.contains("pdf")) ".pdf" else if (mime.contains("zip")) ".zip" else if (mime.contains("calendar")) ".ics" else "") }
                    .replace(Regex("[^\\p{L}\\p{N} ._-]"), "_")
                if (Build.VERSION.SDK_INT >= 29) {
                    val cv = ContentValues().apply { put(MediaStore.Downloads.DISPLAY_NAME, n); put(MediaStore.Downloads.MIME_TYPE, mime.ifBlank { "application/octet-stream" }); put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS) }
                    val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv) ?: throw Exception("gagal")
                    contentResolver.openOutputStream(uri)?.use { it.write(bytes) }
                } else {
                    val dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)!!; File(dir, n).writeBytes(bytes)
                }
                runOnUiThread { Toast.makeText(this@MainActivity, "Tersimpan di folder Download: $n", Toast.LENGTH_LONG).show() }
            } catch (e: Exception) { runOnUiThread { Toast.makeText(this@MainActivity, "Gagal menyimpan file.", Toast.LENGTH_SHORT).show() } }
        }
    }
}
