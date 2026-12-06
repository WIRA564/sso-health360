const $ = (s) => document.querySelector(s);
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function gambar(s) {
  if (!s) return;
  const pct = s.total ? Math.round((s.i / s.total) * 100) : 0; $('#bar').style.width = pct + '%';
  $('#status').innerHTML = s.berjalan ? `<b>Mengirim ${esc(s.i)}/${esc(s.total)}</b>${s.label ? ' · ' + esc(s.label) : ''}<div class="muted">${esc(s.pesan || '')}</div>`
    : s.total ? `<b>${esc(s.pesan || 'Selesai.')}</b>` : 'Belum ada pengiriman. Mulai dari web petugas.';
  $('#stop').hidden = !s.berjalan;
  const h = (s.hasil || []).slice().reverse(); $('#daftar').hidden = !h.length;
  $('#daftar').innerHTML = h.map((x) => `<li><span>${esc(x.nama)}</span><span class="${x.ok ? 'ok' : 'gagal'}">${x.ok ? '✓ terkirim' : '✕ ' + esc(x.alasan)}</span></li>`).join('');
}
chrome.runtime.sendMessage({ jenis: 'status' }, gambar);
chrome.runtime.onMessage.addListener((m) => { if (m && m.jenis === 'progres') chrome.runtime.sendMessage({ jenis: 'status' }, gambar); });
$('#stop').addEventListener('click', () => chrome.runtime.sendMessage({ jenis: 'berhenti' }));

function gambarBot(b) {
  if (!b) return;
  const t = $('#botTgl'); t.textContent = b.aktif ? 'AKTIF' : 'Nonaktif'; t.className = b.aktif ? 'on' : 'ghost'; t.disabled = !b.tersambung;
  $('#botStatus').textContent = !b.tersambung ? 'Belum disambungkan. Buka web petugas › Pengumuman & WA › 🤖 Bot › Sambungkan.' : (b.status ? b.status.teks : '') + (b.anggota ? ' · ' + b.anggota + ' anggota dikenali' : '');
  const L = (b.log || []).slice().reverse(); $('#botLog').hidden = !L.length;
  $('#botLog').innerHTML = L.map((x) => `<li title="${esc(x.jawab || '')}"><span>${esc(x.teks)}</span><span class="muted">${new Date(x.w).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span></li>`).join('');
}
const segarBot = () => chrome.runtime.sendMessage({ jenis: 'bot-status' }, gambarBot);
segarBot(); setInterval(segarBot, 4000);
$('#botTgl').addEventListener('click', () => chrome.runtime.sendMessage({ jenis: 'bot-status' }, (b) => chrome.runtime.sendMessage({ jenis: 'bot-setel', aktif: !(b && b.aktif) }, segarBot)));
