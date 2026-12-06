package id.pmkp.ssoagen

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import org.json.JSONObject
import java.net.URLEncoder
import kotlin.random.Random

/**
 * Kirim massal: membuka chat WhatsApp (api.whatsapp.com/send?phone=..&text=..) satu per satu,
 * lalu menekan tombol Kirim. Hanya aktif saat antrean berjalan; selain itu diam.
 * Layanan aksesibilitas boleh membuka aktivitas dari latar (dikecualikan oleh Android).
 */
class KirimService : AccessibilityService() {
    companion object { @Volatile var instance: KirimService? = null }

    private val h = Handler(Looper.getMainLooper())
    private var menunggu = false
    private var batasWaktu: Runnable? = null
    private var paketWa = "com.whatsapp"
    private var kunciLayar: PowerManager.WakeLock? = null

    override fun onServiceConnected() { instance = this; Agen.init(this) }
    override fun onDestroy() { instance = null; lepasLayar(); super.onDestroy() }
    override fun onInterrupt() {}

    fun mulai() {
        paketWa = Agen.PAKET_WA.firstOrNull { pkgAda(it) } ?: "com.whatsapp"
        @Suppress("DEPRECATION")
        kunciLayar = (getSystemService(POWER_SERVICE) as PowerManager)
            .newWakeLock(PowerManager.SCREEN_BRIGHT_WAKE_LOCK or PowerManager.ACQUIRE_CAUSES_WAKEUP, "ssoagen:kirim").apply { acquire(3 * 60 * 60 * 1000L) }
        h.post { langkah() }
    }

    private fun pkgAda(p: String) = try { packageManager.getPackageInfo(p, 0); true } catch (e: Exception) { false }
    private fun lepasLayar() { try { kunciLayar?.let { if (it.isHeld) it.release() } } catch (_: Exception) {}; kunciLayar = null }

    private fun langkah() {
        if (Agen.berhentiDiminta || Agen.i >= Agen.antrean.size) { selesai(); return }
        val b = Agen.antrean[Agen.i]
        Agen.sedang = b.nama; Agen.progres()
        val uri = Uri.parse("https://api.whatsapp.com/send?phone=${b.no}&text=" + URLEncoder.encode(b.teks, "UTF-8").replace("+", "%20"))
        val it = Intent(Intent.ACTION_VIEW, uri).setPackage(paketWa).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        try { startActivity(it) } catch (e: Exception) { catat(false, "WhatsApp tidak bisa dibuka: ${e.message}"); return }
        menunggu = true
        batasWaktu = Runnable { if (menunggu) { menunggu = false; catat(false, "waktu habis (chat tidak terbuka / layar terkunci)") } }.also { h.postDelayed(it, 30000) }
        h.postDelayed({ periksa() }, 2500)
    }

    override fun onAccessibilityEvent(e: AccessibilityEvent?) {
        if (!menunggu || e == null) return
        if ((e.packageName?.toString() ?: "") !in Agen.PAKET_WA) return
        periksa()
    }

    private fun periksa() {
        if (!menunggu) return
        val akar = rootInActiveWindow ?: return
        if ((akar.packageName?.toString() ?: "") !in Agen.PAKET_WA) return
        // Nomor tidak terdaftar di WhatsApp → tutup dialog
        val salah = listOf("isn't on WhatsApp", "is not on WhatsApp", "tidak terdaftar", "tidak ada di WhatsApp", "not on WhatsApp", "invalid").firstNotNullOfOrNull { t -> akar.findAccessibilityNodeInfosByText(t).firstOrNull() }
        if (salah != null) {
            menunggu = false
            (akar.findAccessibilityNodeInfosByText("OK").firstOrNull { it.isClickable } ?: akar.findAccessibilityNodeInfosByViewId("android:id/button1").firstOrNull())?.performAction(AccessibilityNodeInfo.ACTION_CLICK)
            catat(false, "nomor tidak terdaftar di WhatsApp"); return
        }
        val kirim = akar.findAccessibilityNodeInfosByViewId("$paketWa:id/send").firstOrNull { it.isVisibleToUser && it.isEnabled }
            ?: cariDeskripsi(akar, setOf("Send", "Kirim"))
        val isian = akar.findAccessibilityNodeInfosByViewId("$paketWa:id/entry").firstOrNull()
        if (kirim == null || (isian != null && isian.text.isNullOrBlank())) return
        menunggu = false
        h.postDelayed({
            val ok = kirim.performAction(AccessibilityNodeInfo.ACTION_CLICK) || (kirim.parent?.performAction(AccessibilityNodeInfo.ACTION_CLICK) ?: false)
            h.postDelayed({
                val sisa = rootInActiveWindow?.findAccessibilityNodeInfosByViewId("$paketWa:id/entry")?.firstOrNull()?.text
                catat(ok && sisa.isNullOrBlank(), if (ok) "isian tidak terkirim" else "tombol kirim tidak bereaksi")
            }, 1200)
        }, (500 + Random.nextInt(900)).toLong())
    }

    private fun cariDeskripsi(n: AccessibilityNodeInfo?, d: Set<String>): AccessibilityNodeInfo? {
        if (n == null) return null
        if ((n.contentDescription?.toString() ?: "") in d && n.isClickable) return n
        for (k in 0 until n.childCount) cariDeskripsi(n.getChild(k), d)?.let { return it }
        return null
    }

    private fun catat(ok: Boolean, alasan: String) {
        batasWaktu?.let { h.removeCallbacks(it) }
        val b = Agen.antrean.getOrNull(Agen.i) ?: return
        synchronized(Agen.hasil) { Agen.hasil.add(JSONObject().put("nama", b.nama).put("no", b.no).put("ok", ok).put("alasan", if (ok) "" else alasan)) }
        if (ok) Agen.tambahHarian()
        Agen.i++
        Agen.progres()
        if (Agen.berhentiDiminta || Agen.i >= Agen.antrean.size) { h.postDelayed({ selesai() }, 800); return }
        val (a, z) = Agen.jeda
        val ms = (a * 1000L) + Random.nextLong(((z - a).coerceAtLeast(1)) * 1000L)
        Agen.sedang = "jeda ${ms / 1000} detik…"; Agen.progres()
        h.postDelayed({ langkah() }, ms)
    }

    private fun selesai() {
        if (!Agen.berjalan) return
        Agen.berjalan = false; menunggu = false; lepasLayar()
        val sukses = synchronized(Agen.hasil) { Agen.hasil.count { it.optBoolean("ok") } }
        Agen.sedang = ""
        Agen.progres(JSONObject().put("selesai", true).put("sukses", sukses))
        // kembali ke aplikasi agar petugas melihat ringkasannya
        try { startActivity(Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)) } catch (_: Exception) {}
    }
}
