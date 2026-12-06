// Berjalan di web.whatsapp.com. Hanya bekerja saat diminta ekstensi:
// menunggu chat (dari tautan send?phone=..&text=..) terbuka, lalu menekan tombol Kirim.
(() => {
  const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
  const kotakPesan = () => document.querySelector('div[contenteditable="true"][data-tab="10"]') || document.querySelector('footer div[contenteditable="true"]');
  function tombolKirim() {
    const ik = document.querySelector('footer [data-icon="send"], footer [data-icon="wds-ic-send-filled"], [data-icon="wds-ic-send-filled"], span[data-icon="send"]');
    if (ik) return ik.closest('button, [role="button"]') || ik;
    return document.querySelector('footer button[aria-label="Send"], footer button[aria-label="Kirim"], button[aria-label="Send"], button[aria-label="Kirim"]');
  }
  function belumLogin() {
    const c = document.querySelector('canvas[aria-label]');
    return !!c && /scan|pindai|qr/i.test(c.getAttribute('aria-label') || '') && !document.querySelector('#side, #pane-side');
  }
  function popupNomorSalah() {
    const kand = Array.from(document.querySelectorAll('div[role="dialog"], [data-animate-modal-popup="true"], div[data-testid="popup-contents"]'));
    return kand.find((d) => /invalid|tidak valid|tidak terdaftar|isn.t on whatsapp|tidak ada di whatsapp|not on whatsapp/i.test(d.innerText || ''));
  }
  async function kirim() {
    const t0 = Date.now();
    while (Date.now() - t0 < 60000) {
      if (belumLogin()) return { ok: false, alasan: 'belum_login' };
      const dlg = popupNomorSalah();
      if (dlg) { const b = dlg.querySelector('button, [role="button"]'); if (b) b.click(); return { ok: false, alasan: 'nomor tidak terdaftar di WhatsApp' }; }
      const kotak = kotakPesan(), btn = tombolKirim();
      if (kotak && btn && (kotak.innerText || '').trim().length) {
        await tidur(600 + Math.random() * 900); // jeda "manusiawi" sebelum menekan
        btn.click();
        for (let k = 0; k < 16; k++) { await tidur(500); const kb = kotakPesan(); if (!kb || !(kb.innerText || '').trim().length) return { ok: true }; }
        return { ok: false, alasan: 'tombol kirim tidak bereaksi' };
      }
      await tidur(700);
    }
    return { ok: false, alasan: 'waktu habis (chat tidak terbuka)' };
  }
  chrome.runtime.onMessage.addListener((m, _p, balas) => {
    if (m && m.jenis === 'kirim') { kirim().then(balas, (e) => balas({ ok: false, alasan: String(e && e.message || e) })); return true; }
    if (m && m.jenis === 'ping') { balas({ ok: true, login: !belumLogin() }); }
  });
})();
