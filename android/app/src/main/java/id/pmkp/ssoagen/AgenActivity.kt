package id.pmkp.ssoagen

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.provider.Settings
import android.view.ViewGroup
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Layar "Agen WA": status izin, tombol bot, progres kirim massal, dan log. */
class AgenActivity : Activity() {
    private val h = Handler(Looper.getMainLooper())
    private lateinit var isi: LinearLayout
    private val segar = object : Runnable { override fun run() { gambar(); h.postDelayed(this, 2000) } }

    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        Agen.init(this)
        window.statusBarColor = Color.parseColor("#0F5C4D")
        val gulir = ScrollView(this).apply { setBackgroundColor(Color.parseColor("#F7F5F0")) }
        isi = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(16), dp(16), dp(16), dp(32)) }
        gulir.addView(isi); setContentView(gulir)
    }
    override fun onResume() { super.onResume(); h.post(segar) }
    override fun onPause() { h.removeCallbacks(segar); super.onPause() }

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()
    private fun teks(t: String, ukuran: Float = 14f, tebal: Boolean = false, warna: String = "#17211E") = TextView(this).apply {
        text = t; textSize = ukuran; setTextColor(Color.parseColor(warna)); if (tebal) setTypeface(typeface, Typeface.BOLD); setPadding(0, dp(4), 0, dp(4))
    }
    private fun kartu(): LinearLayout = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL; setPadding(dp(14), dp(12), dp(14), dp(12))
        background = GradientDrawable().apply { setColor(Color.WHITE); cornerRadius = dp(16).toFloat(); setStroke(dp(1), Color.parseColor("#E1E7E4")) }
        layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { bottomMargin = dp(12) }
    }
    private fun tombol(t: String, utama: Boolean = true, f: () -> Unit) = Button(this).apply {
        text = t; isAllCaps = false; setTextColor(if (utama) Color.WHITE else Color.parseColor("#0F5C4D"))
        background = GradientDrawable().apply { setColor(Color.parseColor(if (utama) "#0F5C4D" else "#E8F5F0")); cornerRadius = dp(22).toFloat() }
        setOnClickListener { f() }
        layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(6) }
    }
    private val jam = SimpleDateFormat("HH:mm", Locale("id"))

    @SuppressLint("BatteryLife")
    private fun gambar() {
        isi.removeAllViews()
        isi.addView(teks("🤖 Agen WhatsApp SSO", 22f, true, "#0F5C4D"))
        isi.addView(teks("Bot balas otomatis & kirim massal dari WhatsApp di HP ini. Server: SSO Health360 (online 24 jam).", 13f, warna = "#55625E"))

        // 1. Izin
        val k1 = kartu(); isi.addView(k1)
        k1.addView(teks("1 · Izin yang dibutuhkan", 16f, true))
        val notif = Agen.notifAktif(this); val akses = Agen.aksesAktif(this)
        val pm = getSystemService(POWER_SERVICE) as PowerManager; val baterai = pm.isIgnoringBatteryOptimizations(packageName)
        k1.addView(teks((if (notif) "✅" else "⬜") + " Akses notifikasi: untuk bot membaca & membalas pesan"))
        if (!notif) k1.addView(tombol("Buka izin notifikasi") { startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)) })
        k1.addView(teks((if (akses) "✅" else "⬜") + " Aksesibilitas: untuk menekan Kirim saat kirim massal"))
        if (!akses) k1.addView(tombol("Buka pengaturan Aksesibilitas") { startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)) })
        if (!akses || !notif) {
            k1.addView(teks("Kalau izinnya tidak bisa dinyalakan / abu-abu (\"setelan terbatas\"): buka Info aplikasi SSO WA Agen › titik tiga ⋮ di kanan atas › Izinkan setelan terbatas, lalu coba lagi.", 12f, warna = "#7A4A00"))
            k1.addView(tombol("Buka Info aplikasi", false) { startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))) })
        }
        k1.addView(teks((if (baterai) "✅" else "⬜") + " Tidak dibatasi penghemat baterai (agar bot tetap jalan)"))
        if (!baterai) k1.addView(tombol("Izinkan jalan di latar") { try { startActivity(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:$packageName"))) } catch (e: Exception) { startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)) } })

        // 2. Bot
        val b = Agen.bot(); val k2 = kartu(); isi.addView(k2)
        k2.addView(teks("2 · Bot balas otomatis", 16f, true))
        if (b.optString("kunci").isEmpty()) {
            k2.addView(teks("Belum disambungkan. Buka 🛠 Petugas › Pengumuman & WA › 🤖 Bot balas otomatis › Setelan & sambung › Sambungkan & aktifkan bot.", 13f, warna = "#55625E"))
        } else {
            val aktif = b.optBoolean("aktif")
            k2.addView(teks((if (aktif) "🟢 AKTIF" else "⚪ Nonaktif") + " · ${b.optJSONArray("direktori")?.length() ?: 0} anggota dikenali" + (if (!Agen.dalamJam(b)) " · di luar jam aktif" else ""), 14f, true))
            if (aktif && !notif) k2.addView(teks("⚠️ Akses notifikasi belum diizinkan, jadi bot belum bisa membaca pesan.", 13f, warna = "#A3271C"))
            k2.addView(tombol(if (aktif) "⏸ Matikan bot" else "▶ Nyalakan bot", !aktif) { val bb = Agen.bot(); bb.put("aktif", !aktif); Agen.simpanBot(bb); Agen.logBot(if (!aktif) "Bot dinyalakan." else "Bot dimatikan."); gambar() })
            k2.addView(teks("Bot hanya membalas chat pribadi anggota terdaftar tentang urusan SSO. Pertanyaan yang jawabannya tidak ada di data diteruskan ke panitia (lihat Riwayat di web petugas).", 12f, warna = "#55625E"))
        }
        val log = Agen.logBotDaftar()
        for (i in log.length() - 1 downTo maxOf(0, log.length() - 15)) {
            val o = log.optJSONObject(i) ?: continue
            k2.addView(teks(jam.format(Date(o.optLong("w"))) + "  " + o.optString("teks"), 12f, warna = "#33413D"))
        }

        // 3. Kirim massal
        val k3 = kartu(); isi.addView(k3)
        k3.addView(teks("3 · Kirim massal", 16f, true))
        if (Agen.berjalan) {
            k3.addView(teks("Mengirim ${Agen.i}/${Agen.antrean.size}" + (if (Agen.sedang.isNotEmpty()) " · ${Agen.sedang}" else ""), 14f, true))
            k3.addView(tombol("Hentikan pengiriman", false) { Agen.berhenti() })
        } else {
            val ok = synchronized(Agen.hasil) { Agen.hasil.count { it.optBoolean("ok") } }
            k3.addView(teks(if (Agen.antrean.isEmpty()) "Belum ada pengiriman. Mulai dari 🛠 Petugas › Pengumuman & WA › 💬 Ingatkan via WA › 🧩 Otomatis." else "Terakhir: $ok dari ${Agen.antrean.size} terkirim.", 13f, warna = "#55625E"))
        }
        synchronized(Agen.hasil) { Agen.hasil.takeLast(10).reversed().forEach { o -> k3.addView(teks((if (o.optBoolean("ok")) "✓ " else "✕ ") + o.optString("nama") + (if (o.optBoolean("ok")) "" else " — " + o.optString("alasan")), 12f, warna = if (o.optBoolean("ok")) "#1D6B3F" else "#A3271C")) } }
        k3.addView(teks("Selama mengirim: biarkan layar menyala & tidak terkunci, jangan sentuh HP. Jeda acak 10–25 detik per orang, maks ${Agen.BATAS_HARIAN} pesan/hari (hari ini ${Agen.terkirimHariIni()}).", 12f, warna = "#55625E"))
        isi.addView(tombol("← Kembali ke web SSO", false) { finish() })
    }
}
