package id.pmkp.ssoagen

import android.content.ComponentName
import android.content.Context
import android.content.SharedPreferences
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.text.Normalizer
import java.util.Calendar

/** Keadaan bersama: setelan bot, antrean kirim massal, dan log. Disimpan di SharedPreferences. */
object Agen {
    const val URL_WEB = "https://wira564.github.io/sso-health360/"
    val PAKET_WA = listOf("com.whatsapp", "com.whatsapp.w4b")
    const val BATAS_HARIAN = 250
    private lateinit var sp: SharedPreferences
    private lateinit var app: Context

    /** Pendengar perubahan (layar Agen & WebView). Dipanggil di thread mana saja. */
    val pendengar = mutableSetOf<(JSONObject) -> Unit>()

    fun init(c: Context) {
        if (::sp.isInitialized) return
        app = c.applicationContext
        sp = app.getSharedPreferences("agen", Context.MODE_PRIVATE)
    }

    // ---------------------------------------------------------------- izin
    fun notifAktif(c: Context) = NotificationManagerCompat.getEnabledListenerPackages(c).contains(c.packageName)
    fun aksesAktif(c: Context): Boolean {
        val s = Settings.Secure.getString(c.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: return false
        val kom = ComponentName(c, KirimService::class.java)
        return s.split(':').any { ComponentName.unflattenFromString(it) == kom }
    }

    // ---------------------------------------------------------------- bot
    fun bot(): JSONObject = try { JSONObject(sp.getString("bot", "{}")!!) } catch (e: Exception) { JSONObject() }
    fun simpanBot(b: JSONObject) { sp.edit().putString("bot", b.toString()).apply(); kabari(JSONObject().put("jenis", "bot")) }

    fun setelBot(m: JSONObject): JSONObject {
        val b = bot()
        m.optString("kunci").takeIf { it.startsWith("ssobot_") }?.let { b.put("kunci", it) }
        m.optString("url").takeIf { Regex("^https://[a-z0-9-]+\\.supabase\\.co/?$").matches(it) }?.let { b.put("url", it.trimEnd('/')) }
        m.optString("anon").takeIf { it.length > 20 }?.let { b.put("anon", it) }
        m.optJSONArray("direktori")?.let { arr ->
            val d = JSONArray()
            for (i in 0 until minOf(arr.length(), 1000)) {
                val o = arr.optJSONObject(i) ?: continue
                val no = o.optString("no").takeIf { Regex("^62\\d{8,13}$").matches(it) } ?: ""
                if (o.optString("nama").isNotBlank()) d.put(JSONObject().put("nama", o.optString("nama").take(100)).put("no", no))
            }
            b.put("direktori", d)
        }
        m.optJSONArray("kataKunci")?.let { b.put("kataKunci", it) }
        m.optJSONObject("setelan")?.let { b.put("setelan", it) }
        if (m.has("aktif")) b.put("aktif", m.optBoolean("aktif") && b.optString("kunci").isNotEmpty())
        simpanBot(b)
        logBot(if (b.optBoolean("aktif")) "Bot aktif (${b.optJSONArray("direktori")?.length() ?: 0} anggota dikenali)." else "Bot nonaktif.")
        return statusBot()
    }

    fun statusBot(): JSONObject {
        val b = bot()
        return JSONObject().put("ok", true).put("aktif", b.optBoolean("aktif")).put("tersambung", b.optString("kunci").isNotEmpty())
            .put("anggota", b.optJSONArray("direktori")?.length() ?: 0)
    }

    fun logBot(teks: String, tanya: String = "", jawab: String = "") {
        val a = try { JSONArray(sp.getString("botLog", "[]")) } catch (e: Exception) { JSONArray() }
        a.put(JSONObject().put("w", System.currentTimeMillis()).put("teks", teks).put("tanya", tanya).put("jawab", jawab))
        val b = JSONArray(); for (i in maxOf(0, a.length() - 60) until a.length()) b.put(a.get(i))
        sp.edit().putString("botLog", b.toString()).apply()
        kabari(JSONObject().put("jenis", "bot"))
    }
    fun logBotDaftar(): JSONArray = try { JSONArray(sp.getString("botLog", "[]")) } catch (e: Exception) { JSONArray() }

    fun dalamJam(b: JSONObject): Boolean {
        val st = b.optJSONObject("setelan") ?: return true
        val a = st.optString("jam_mulai", "00:00").take(5).split(":"); val z = st.optString("jam_selesai", "23:59").take(5).split(":")
        val A = (a.getOrNull(0)?.toIntOrNull() ?: 0) * 60 + (a.getOrNull(1)?.toIntOrNull() ?: 0)
        val B = (z.getOrNull(0)?.toIntOrNull() ?: 23) * 60 + (z.getOrNull(1)?.toIntOrNull() ?: 59)
        val c = Calendar.getInstance(); val m = c.get(Calendar.HOUR_OF_DAY) * 60 + c.get(Calendar.MINUTE)
        return if (A <= B) m in A..B else (m >= A || m <= B)
    }

    fun norm(t: String): String = Normalizer.normalize(t.lowercase(), Normalizer.Form.NFKD)
        .replace(Regex("[^\\p{L}\\p{N}\\s]"), " ").replace(Regex("\\s+"), " ").trim()

    /** Mencocokkan nama kontak (atau nomor) dengan daftar anggota SSO. */
    fun cocokAnggota(judul: String, b: JSONObject): JSONObject? {
        val dir = b.optJSONArray("direktori") ?: return null
        val list = (0 until dir.length()).mapNotNull { dir.optJSONObject(it) }
        val d = judul.filter { it.isDigit() }
        if (d.length >= 9) { val n = if (d.startsWith("0")) "62" + d.substring(1) else d; return list.firstOrNull { it.optString("no") == n } }
        val j = norm(judul); if (j.isEmpty()) return null
        val jt = j.split(" ")
        return list.firstOrNull { x ->
            val n = norm(x.optString("nama")); if (n == j) return@firstOrNull true
            val nt = n.split(" ")
            val sama = jt.count { it.length > 2 && nt.contains(it) }
            sama >= 2 || (jt.size == 1 && nt.firstOrNull() == jt[0] && list.count { norm(it.optString("nama")).split(" ").firstOrNull() == jt[0] } == 1)
        }
    }

    private val KATA_UMUM = listOf("sso", "pmkp", "kapan", "dimana", "di mana", "jam", "bawa", "lokasi", "tempat", "jadwal", "kumpul", "biaya", "iuran", "bayar", "daftar", "link", "maps", "pin", "website", "web", "login", "vote", "acara", "kegiatan", "olahraga", "info", "pengumuman", "berangkat", "izin", "telat", "hadir", "absen", "hasil", "tensi", "skrining")
    fun relevan(teks: String, b: JSONObject): Boolean {
        if (teks.contains('?')) return true
        val p = " " + norm(teks) + " "
        val kk = b.optJSONArray("kataKunci"); val semua = KATA_UMUM.toMutableList()
        if (kk != null) for (i in 0 until kk.length()) semua.add(kk.optString(i))
        return semua.any { it.isNotBlank() && p.contains(" " + norm(it)) }
    }

    /** Memanggil fungsi server bot-wa. Jalankan di thread latar. */
    fun tanyaServer(no: String, nama: String, anggota: Boolean, riwayat: JSONArray): JSONObject {
        val b = bot()
        val url = b.optString("url"); val anon = b.optString("anon"); val kunci = b.optString("kunci")
        if (url.isEmpty() || kunci.isEmpty()) return JSONObject().put("status", "kunci").put("pesan", "Bot belum disambungkan.")
        return try {
            val c = URL("$url/functions/v1/bot-wa").openConnection() as HttpURLConnection
            c.requestMethod = "POST"; c.connectTimeout = 15000; c.readTimeout = 45000; c.doOutput = true
            c.setRequestProperty("Content-Type", "application/json"); c.setRequestProperty("apikey", anon); c.setRequestProperty("Authorization", "Bearer $anon")
            val body = JSONObject().put("kunci", kunci).put("no", no).put("nama", nama).put("anggota", anggota).put("riwayat", riwayat)
            c.outputStream.use { it.write(body.toString().toByteArray()) }
            val s = (if (c.responseCode in 200..299) c.inputStream else c.errorStream).bufferedReader().use { it.readText() }
            JSONObject(s)
        } catch (e: Exception) { JSONObject().put("status", "error").put("pesan", e.message ?: "jaringan") }
    }

    // ---------------------------------------------------------------- kirim massal
    data class Butir(val no: String, val nama: String, val teks: String)
    @Volatile var antrean: List<Butir> = emptyList()
    @Volatile var i = 0
    @Volatile var berjalan = false
    @Volatile var berhentiDiminta = false
    @Volatile var sedang = ""
    val hasil = mutableListOf<JSONObject>()
    var jeda = 10 to 25

    fun hariIni(): String { val c = Calendar.getInstance(); return "%04d-%02d-%02d".format(c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH)) }
    fun terkirimHariIni(): Int = if (sp.getString("harianTgl", "") == hariIni()) sp.getInt("harianN", 0) else 0
    fun tambahHarian() { sp.edit().putString("harianTgl", hariIni()).putInt("harianN", terkirimHariIni() + 1).apply() }

    fun mulaiKirim(c: Context, m: JSONObject): JSONObject {
        if (berjalan) return JSONObject().put("ok", false).put("pesan", "Masih ada pengiriman yang berjalan. Tunggu selesai atau hentikan dulu.")
        if (!aksesAktif(c) || KirimService.instance == null) return JSONObject().put("ok", false).put("pesan", "Aktifkan dulu izin Aksesibilitas \"SSO WA Agen: kirim massal\" (buka tab Agen WA).")
        val arr = m.optJSONArray("antrean") ?: JSONArray()
        val list = (0 until arr.length()).mapNotNull { arr.optJSONObject(it) }
            .filter { Regex("^62\\d{8,13}$").matches(it.optString("no")) && it.optString("teks").trim().length >= 2 && it.optString("teks").length <= 3000 }
            .map { Butir(it.optString("no"), it.optString("nama").take(100), it.optString("teks")) }
        if (list.isEmpty()) return JSONObject().put("ok", false).put("pesan", "Tidak ada penerima yang valid.")
        if (list.size > 300) return JSONObject().put("ok", false).put("pesan", "Maksimal 300 penerima sekali kirim.")
        if (terkirimHariIni() + list.size > BATAS_HARIAN) return JSONObject().put("ok", false).put("pesan", "Batas aman harian $BATAS_HARIAN pesan (hari ini sudah ${terkirimHariIni()}). Lanjutkan besok.")
        val j = m.optJSONArray("jeda")
        jeda = (j?.optInt(0, 10) ?: 10).coerceIn(8, 120) to (j?.optInt(1, 25) ?: 25).coerceIn(10, 180)
        antrean = list; i = 0; hasil.clear(); berhentiDiminta = false; berjalan = true; sedang = ""
        KirimService.instance?.mulai()
        progres()
        return JSONObject().put("ok", true).put("total", list.size)
    }

    fun berhenti() { berhentiDiminta = true; progres() }

    fun progres(ekstra: JSONObject? = null) {
        val m = JSONObject().put("jenis", "progres").put("type", "SSO_WA_PROGRES").put("dariEkstensi", true)
            .put("berjalan", berjalan).put("i", i).put("total", antrean.size).put("sedang", sedang)
        synchronized(hasil) { if (hasil.isNotEmpty()) m.put("hasil", hasil.last()) }
        ekstra?.keys()?.forEach { k -> m.put(k, ekstra.get(k)) }
        kabari(m)
    }

    fun kabari(m: JSONObject) { pendengar.toList().forEach { try { it(m) } catch (_: Exception) {} } }
}
