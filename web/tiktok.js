/* =====================================================================
   GRAXX - TikTok Downloader (Jujur & Transparan)
   - Pratinjau asli menggunakan oEmbed resmi TikTok (thumbnail, kreator, caption)
   - Tidak memalsukan hasil atau melewati DRM / konten privat
   - Mendukung endpoint API eksternal opsional jika pengguna/developer
     ingin menghubungkan backend sendiri di masa depan.
   ===================================================================== */

(function initTikTokTool() {
  const STORAGE_KEY = 'graxx_tiktok_api_endpoint';

  const urlInput = document.getElementById('tt-url-input');
  const pasteBtn = document.getElementById('tt-paste-btn');
  const fetchBtn = document.getElementById('tt-fetch-btn');
  const statusEl = document.getElementById('tt-status');
  const thumbImg = document.getElementById('tt-thumb-img');
  const thumbPlaceholder = document.getElementById('tt-thumb-placeholder');
  const authorEl = document.getElementById('tt-author');
  const captionEl = document.getElementById('tt-caption');
  const resultActions = document.getElementById('tt-result-actions');
  const openBtn = document.getElementById('tt-open-btn');
  const copyBtn = document.getElementById('tt-copy-btn');
  const apiInput = document.getElementById('tt-api-input');
  const saveApiBtn = document.getElementById('tt-save-api-btn');

  if (!urlInput || !fetchBtn) return;

  let currentUrl = '';

  // Muat pengaturan API opsional (jika sebelumnya pernah diisi)
  try {
    const savedApi = localStorage.getItem(STORAGE_KEY) || '';
    if (apiInput) apiInput.value = savedApi;
  } catch {
    // abaikan jika storage dibatasi
  }

  function isValidTikTokUrl(raw) {
    try {
      const parsed = new URL(raw);
      const host = parsed.hostname.toLowerCase();
      return (
        host === 'tiktok.com' ||
        host.endsWith('.tiktok.com')
      );
    } catch {
      return false;
    }
  }

  if (pasteBtn) {
    pasteBtn.addEventListener('click', async () => {
      try {
        const text = await navigator.clipboard.readText();
        if (text) {
          urlInput.value = text.trim();
          window.GraxxUtils.hideStatus(statusEl);
        }
      } catch {
        window.GraxxUtils.showStatus(statusEl, 'Tempel tautan secara manual dengan tekan lama di kolom URL.', 'warn');
      }
    });
  }

  if (saveApiBtn && apiInput) {
    saveApiBtn.addEventListener('click', () => {
      const val = apiInput.value.trim();
      if (val && !val.startsWith('https://') && !val.startsWith('http://')) {
        window.GraxxUtils.showStatus(statusEl, 'URL API harus diawali https:// atau http://', 'error');
        return;
      }
      try {
        localStorage.setItem(STORAGE_KEY, val);
        window.GraxxUtils.showStatus(
          statusEl,
          val ? 'Endpoint API eksternal disimpan.' : 'Pengaturan API eksternal dikosongkan.',
          'success'
        );
      } catch {
        window.GraxxUtils.showStatus(statusEl, 'Tidak dapat menyimpan pengaturan di perangkat ini.', 'error');
      }
    });
  }

  if (openBtn) {
    openBtn.addEventListener('click', (e) => {
      if (!currentUrl) return;
      e.preventDefault();
      window.GraxxUtils.openExternal(currentUrl);
    });
  }

  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      if (!currentUrl) return;
      try {
        await navigator.clipboard.writeText(currentUrl);
        window.GraxxUtils.showStatus(statusEl, 'Tautan TikTok berhasil disalin.', 'success');
      } catch {
        window.GraxxUtils.showStatus(statusEl, 'Gagal menyalin tautan.', 'warn');
      }
    });
  }

  function extractVideoUrlFromJson(data) {
    if (!data || typeof data !== 'object') return null;
    return (
      data.videoUrl ||
      data.play ||
      data.url ||
      (data.data && (data.data.play || data.data.videoUrl || data.data.url)) ||
      null
    );
  }

  fetchBtn.addEventListener('click', async () => {
    const rawUrl = urlInput.value.trim();
    if (!rawUrl) {
      window.GraxxUtils.showStatus(statusEl, 'Masukkan tautan video TikTok terlebih dahulu.', 'error');
      return;
    }

    if (!isValidTikTokUrl(rawUrl)) {
      window.GraxxUtils.showStatus(statusEl, 'Tautan tidak valid. Pastikan URL berasal dari tiktok.com.', 'error');
      return;
    }

    currentUrl = rawUrl;
    fetchBtn.disabled = true;
    const origText = fetchBtn.textContent;
    fetchBtn.textContent = 'Memuat info...';
    window.GraxxUtils.showStatus(statusEl, 'Menghubungi oEmbed resmi TikTok...');

    try {
      // 1. Ambil pratinjau resmi via TikTok oEmbed
      const oembedRes = await fetch(`https://www.tiktok.com/oembed?url=${encodeURIComponent(rawUrl)}`);
      if (!oembedRes.ok) {
        throw new Error('Tidak dapat mengambil info video. Pastikan tautan publik dan koneksi internet aktif.');
      }
      const meta = await oembedRes.json();

      authorEl.textContent = meta.author_name ? `@${meta.author_name}` : 'Kreator TikTok';
      captionEl.textContent = meta.title || 'Tidak ada caption yang tersedia.';

      if (meta.thumbnail_url) {
        thumbImg.src = meta.thumbnail_url;
        thumbImg.classList.remove('hidden');
        thumbPlaceholder.classList.add('hidden');
      } else {
        thumbImg.classList.add('hidden');
        thumbPlaceholder.classList.remove('hidden');
      }

      openBtn.href = rawUrl;
      resultActions.classList.remove('hidden');

      // 2. Cek apakah pengguna mengatur API eksternal pribadi untuk download MP4
      let apiEndpoint = '';
      try {
        apiEndpoint = (localStorage.getItem(STORAGE_KEY) || '').trim();
      } catch {
        apiEndpoint = '';
      }

      if (!apiEndpoint) {
        window.GraxxUtils.showStatus(
          statusEl,
          'Pratinjau resmi berhasil dimuat! Unduhan MP4 tanpa watermark memerlukan API eksternal/backend sendiri (belum diatur).',
          'warn'
        );
        return;
      }

      // Panggil API eksternal milik pengguna jika dikonfigurasi
      window.GraxxUtils.showStatus(statusEl, 'Pratinjau dimuat. Mengambil tautan unduhan dari API eksternal...');
      const requestUrl = apiEndpoint.includes('{url}')
        ? apiEndpoint.replace('{url}', encodeURIComponent(rawUrl))
        : `${apiEndpoint}${encodeURIComponent(rawUrl)}`;

      const apiRes = await fetch(requestUrl);
      if (!apiRes.ok) {
        throw new Error(`API eksternal mengembalikan status error (${apiRes.status}).`);
      }
      const apiJson = await apiRes.json();
      const videoUrl = extractVideoUrlFromJson(apiJson);

      if (!videoUrl) {
        throw new Error('Respons API eksternal tidak mengandung URL video (play / videoUrl / url).');
      }

      window.GraxxUtils.openExternal(videoUrl);
      window.GraxxUtils.showStatus(statusEl, 'Tautan video dari API eksternal ditemukan dan dibuka untuk diunduh.', 'success');
    } catch (err) {
      window.GraxxUtils.showStatus(statusEl, err.message || 'Gagal memproses tautan TikTok.', 'error');
    } finally {
      fetchBtn.disabled = false;
      fetchBtn.textContent = origText;
    }
  });
})();
