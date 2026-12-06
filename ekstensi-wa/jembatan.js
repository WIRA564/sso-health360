// Jembatan antara web petugas SSO Health360 dan ekstensi.
// Hanya pesan dari halaman ini sendiri (origin sama) dengan tipe "SSO_WA_*" yang diteruskan.
(() => {
  const versi = chrome.runtime.getManifest().version;
  document.documentElement.dataset.ssoWa = versi;
  const balas = (data) => window.postMessage(Object.assign({}, data), location.origin);
  window.addEventListener('message', (e) => {
    if (e.source !== window || e.origin !== location.origin) return;
    const d = e.data;
    if (!d || typeof d.type !== 'string' || !d.type.startsWith('SSO_WA_') || d.dariEkstensi) return;
    if (d.type === 'SSO_WA_KIRIM') {
      chrome.runtime.sendMessage({ jenis: 'mulai', antrean: d.antrean, jeda: d.jeda, label: d.label }, (r) => {
        balas(Object.assign({ type: 'SSO_WA_TERIMA', dariEkstensi: true }, r || { ok: false, pesan: chrome.runtime.lastError ? chrome.runtime.lastError.message : 'Ekstensi tidak menjawab.' }));
      });
    } else if (d.type === 'SSO_WA_BERHENTI') {
      chrome.runtime.sendMessage({ jenis: 'berhenti' });
    } else if (d.type === 'SSO_WA_BOT_SETEL') {
      chrome.runtime.sendMessage(Object.assign({}, d.data || {}, { jenis: 'bot-setel' }), (r) => balas(Object.assign({ type: 'SSO_WA_BOT_HASIL', dariEkstensi: true }, r || { ok: false })));
    } else if (d.type === 'SSO_WA_BOT_CEK') {
      chrome.runtime.sendMessage({ jenis: 'bot-status' }, (r) => balas(Object.assign({ type: 'SSO_WA_BOT_HASIL', dariEkstensi: true }, r || { ok: false })));
    } else if (d.type === 'SSO_WA_CEK') {
      chrome.runtime.sendMessage({ jenis: 'status' }, (r) => balas(Object.assign({ type: 'SSO_WA_STATUS', dariEkstensi: true }, r || {})));
    }
  });
  chrome.runtime.onMessage.addListener((m) => {
    if (m && m.jenis === 'progres') balas(Object.assign({ type: 'SSO_WA_PROGRES', dariEkstensi: true }, m));
  });
  const umumkan = () => balas({ type: 'SSO_WA_SIAP', dariEkstensi: true, versi });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', umumkan); else umumkan();
})();
