package id.pmkp.ssoagen

import android.app.Notification
import android.app.RemoteInput
import android.content.Intent
import android.os.Bundle
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import androidx.core.app.NotificationCompat
import org.json.JSONArray
import java.util.concurrent.Executors

/**
 * Bot balas otomatis: membaca notifikasi WhatsApp yang masuk, bertanya ke server SSO (bot-wa),
 * lalu membalas lewat tombol "Balas" di notifikasi (fitur resmi Android).
 * Pengaman: hanya chat pribadi anggota terdaftar, hanya pesan terkait SSO, jam aktif.
 */
class BotService : NotificationListenerService() {
    private val kerja = Executors.newSingleThreadExecutor()
    private val sudah = LinkedHashSet<String>()
    private val terakhirBalas = HashMap<String, Long>()

    override fun onListenerConnected() { Agen.init(this); Agen.logBot("Bot siap mendengar notifikasi WhatsApp.") }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null || sbn.packageName !in Agen.PAKET_WA) return
        Agen.init(this)
        val n = sbn.notification ?: return
        if ((n.flags and Notification.FLAG_GROUP_SUMMARY) != 0) return
        val b = Agen.bot()
        if (!b.optBoolean("aktif") || b.optString("kunci").isEmpty()) return
        if (!Agen.dalamJam(b)) return
        val ex = n.extras ?: return
        // Lewati grup
        if (ex.getBoolean(Notification.EXTRA_IS_GROUP_CONVERSATION, false)) return
        val ms = NotificationCompat.MessagingStyle.extractMessagingStyleFromNotification(n)
        if (ms != null && (ms.isGroupConversation || ms.conversationTitle != null)) return
        // Tombol balas (RemoteInput)
        val aksi = n.actions?.firstOrNull { a -> a.remoteInputs?.any { it.allowFreeFormInput } == true } ?: return
        var judul = (ex.getCharSequence(Notification.EXTRA_TITLE)?.toString() ?: "").replace(Regex("\\s*\\(\\d+ [^)]*\\)$"), "").trim()
        if (judul.isEmpty()) return
        // Riwayat: pesan-pesan dari notifikasi (orang lain = "mereka", diri sendiri = "kita")
        val riwayat = JSONArray()
        var terakhirDariMereka = true; var teksAkhir = ""
        if (ms != null && ms.messages.isNotEmpty()) {
            ms.messages.takeLast(8).forEach { m ->
                val kita = m.person == null || m.person?.name?.toString() == ms.user.name?.toString()
                val t = m.text?.toString() ?: return@forEach
                riwayat.put(org.json.JSONObject().put("dari", if (kita) "kita" else "mereka").put("teks", t))
                terakhirDariMereka = !kita; teksAkhir = t
            }
        } else {
            teksAkhir = ex.getCharSequence(Notification.EXTRA_TEXT)?.toString() ?: return
            riwayat.put(org.json.JSONObject().put("dari", "mereka").put("teks", teksAkhir))
        }
        if (!terakhirDariMereka || teksAkhir.isBlank()) return
        val ttd = b.optJSONObject("setelan")?.optString("tanda_tangan").orEmpty()
        if (teksAkhir.contains("🤖") || (ttd.isNotEmpty() && teksAkhir.contains(ttd.take(18)))) return
        val kunciPesan = judul + "|" + teksAkhir
        synchronized(sudah) { if (!sudah.add(kunciPesan)) return; while (sudah.size > 300) sudah.remove(sudah.first()) }
        val ang = Agen.cocokAnggota(judul, b)
        val hanyaAnggota = b.optJSONObject("setelan")?.optBoolean("hanya_anggota", true) ?: true
        if (ang == null && hanyaAnggota) return
        if (!Agen.relevan(teksAkhir, b)) return
        // jeda antar-balasan per kontak (hindari beruntun)
        val lalu = terakhirBalas[judul] ?: 0L
        if (System.currentTimeMillis() - lalu < 20000) return
        val no = ang?.optString("no").orEmpty()
        kerja.execute {
            val r = Agen.tanyaServer(no, judul, ang != null, riwayat)
            if (r.optString("status") != "ok") { Agen.logBot("Gagal bertanya ke server: " + r.optString("pesan", r.optString("status"))); return@execute }
            r.optJSONObject("setelan")?.let { st -> val bb = Agen.bot(); bb.put("setelan", st); Agen.simpanBot(bb) }
            val tindakan = r.optString("tindakan"); val teks = r.optString("teks")
            if (tindakan == "abaikan" || teks.isBlank()) { Agen.logBot("Diabaikan (bukan urusan SSO): $judul", teksAkhir); return@execute }
            Thread.sleep(1500L + (Math.random() * 2500).toLong())
            val ok = balas(aksi, teks)
            if (ok) terakhirBalas[judul] = System.currentTimeMillis()
            Agen.logBot((if (!ok) "✕ Gagal membalas " else if (tindakan == "jawab") "✓ Menjawab " else "↪ Diteruskan ke panitia: ") + judul, teksAkhir, teks)
        }
    }

    private fun balas(aksi: Notification.Action, teks: String): Boolean = try {
        val ri = aksi.remoteInputs ?: emptyArray()
        val i = Intent(); val hasil = Bundle()
        ri.forEach { hasil.putCharSequence(it.resultKey, teks) }
        RemoteInput.addResultsToIntent(ri, i, hasil)
        aksi.actionIntent.send(this, 0, i); true
    } catch (e: Exception) { false }
}
