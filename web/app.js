/* =====================================================================
   GRAXX - Logika Utama Aplikasi
   Mengatur: Splash screen, navigasi halaman, drawer kanan-ke-kiri,
   bantuan simpan file (Web + Android Native), dan form Kritik & Saran.
   ===================================================================== */

// Ubah email admin di sini jika perlu
const GRAXX_ADMIN_EMAIL = 'andiandavinci@gmail.com';

window.GraxxUtils = {
  formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return '-';
    if (bytes === 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    const value = bytes / Math.pow(1024, i);
    return `${value.toFixed(i === 0 ? 0 : 2)} ${units[i]}`;
  },

  stripExtension(filename) {
    const idx = filename.lastIndexOf('.');
    return idx > 0 ? filename.slice(0, idx) : filename;
  },

  showStatus(el, message, type = 'info') {
    if (!el) return;
    el.textContent = message;
    el.className = 'status-box';
    if (type === 'error') el.classList.add('is-error');
    else if (type === 'success') el.classList.add('is-success');
    else if (type === 'warn') el.classList.add('is-warn');
    el.classList.remove('hidden');
  },

  hideStatus(el) {
    if (!el) return;
    el.classList.add('hidden');
    el.textContent = '';
  },

  setProgress(wrapEl, barEl, textEl, percent) {
    if (!wrapEl || !barEl || !textEl) return;
    const clamped = Math.max(0, Math.min(100, Math.round(percent)));
    wrapEl.classList.remove('hidden');
    barEl.style.width = `${clamped}%`;
    textEl.textContent = `${clamped}%`;
  },

  hideProgress(wrapEl) {
    if (wrapEl) wrapEl.classList.add('hidden');
  },

  /**
   * Menyimpan Blob ke perangkat pengguna.
   * - Di dalam APK Android (WebView), menggunakan bridge GraxxNative
   *   agar file benar-benar tersimpan ke folder Download / Galeri.
   * - Di browser biasa, menggunakan tag <a download>.
   */
  async saveBlob(blob, filename) {
    const mimeType = blob.type || 'application/octet-stream';

    if (window.GraxxNative && typeof window.GraxxNative.saveBase64File === 'function') {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const result = String(reader.result || '');
            const base64 = result.includes(',') ? result.split(',')[1] : result;
            const savedMessage = window.GraxxNative.saveBase64File(base64, filename, mimeType);
            resolve({ native: true, message: savedMessage || `Tersimpan di folder Download: ${filename}` });
          } catch (err) {
            reject(err);
          }
        };
        reader.onerror = () => reject(new Error('Gagal membaca data file untuk disimpan.'));
        reader.readAsDataURL(blob);
      });
    }

    // Fallback browser standar
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return { native: false, message: `Unduhan dimulai: ${filename}` };
  },

  openExternal(url) {
    if (window.GraxxNative && typeof window.GraxxNative.openExternalUrl === 'function') {
      window.GraxxNative.openExternalUrl(url);
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  }
};

(function initGraxxApp() {
  const splash = document.getElementById('splash-screen');
  const drawer = document.getElementById('nav-drawer');
  const drawerOpenBtn = document.getElementById('drawer-open');
  const drawerCloseBtn = document.getElementById('drawer-close');
  const pages = Array.from(document.querySelectorAll('.page'));
  const navButtons = Array.from(document.querySelectorAll('[data-nav]'));
  const drawerLinks = Array.from(document.querySelectorAll('.drawer-link[data-nav]'));

  let currentPage = 'home';
  let drawerAnimatingClose = false;

  // ---------- Splash / Intro Screen ----------
  function hideSplash() {
    if (!splash || splash.classList.contains('fade-out')) return;
    splash.classList.add('fade-out');
    setTimeout(() => splash.remove(), 450);
  }

  if (splash) {
    splash.addEventListener('click', hideSplash);
    setTimeout(hideSplash, 1600);
  }

  // ---------- Navigasi Halaman ----------
  function navigateTo(pageKey) {
    const targetId = `page-${pageKey}`;
    const targetEl = document.getElementById(targetId);
    if (!targetEl) return;

    currentPage = pageKey;
    pages.forEach((p) => p.classList.toggle('active', p === targetEl));
    drawerLinks.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.nav === pageKey);
    });

    closeDrawer();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  navButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.nav;
      if (target) navigateTo(target);
    });
  });

  // ---------- Navigation Drawer (<dialog> Kanan ke Kiri) ----------
  function openDrawer() {
    if (!drawer || drawer.open) return;
    drawerAnimatingClose = false;
    drawer.showModal();
    document.body.classList.add('drawer-open');
    drawerOpenBtn.setAttribute('aria-expanded', 'true');
    // Trigger animasi slide masuk pada frame berikutnya
    requestAnimationFrame(() => {
      drawer.classList.add('is-open');
    });
  }

  function closeDrawer() {
    if (!drawer || !drawer.open || drawerAnimatingClose) return;
    drawerAnimatingClose = true;
    drawer.classList.remove('is-open');
    drawerOpenBtn.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('drawer-open');
    setTimeout(() => {
      if (drawer.open) drawer.close();
      drawerAnimatingClose = false;
    }, 260);
  }

  if (drawerOpenBtn) drawerOpenBtn.addEventListener('click', openDrawer);
  if (drawerCloseBtn) drawerCloseBtn.addEventListener('click', closeDrawer);

  if (drawer) {
    // Tutup jika mengetuk area luar panel (backdrop)
    drawer.addEventListener('click', (e) => {
      if (e.target === drawer) closeDrawer();
    });
    // Tangani tombol Escape agar tetap ada animasi tutup
    drawer.addEventListener('cancel', (e) => {
      e.preventDefault();
      closeDrawer();
    });
  }

  // Dukungan tombol Back Android (dipanggil oleh MainActivity.java)
  window.GraxxHandleBack = function GraxxHandleBack() {
    if (drawer && drawer.open) {
      closeDrawer();
      return true;
    }
    if (currentPage !== 'home') {
      navigateTo('home');
      return true;
    }
    return false;
  };

  // ---------- Kritik & Saran ----------
  const emailDisplay = document.getElementById('admin-email-display');
  const fbForm = document.getElementById('feedback-form');
  const fbName = document.getElementById('fb-name');
  const fbMessage = document.getElementById('fb-message');
  const fbCopyBtn = document.getElementById('fb-copy-btn');
  const fbStatus = document.getElementById('fb-status');

  if (emailDisplay) emailDisplay.textContent = GRAXX_ADMIN_EMAIL;

  function buildFeedbackText() {
    const name = fbName.value.trim();
    const message = fbMessage.value.trim();
    if (!name) return { error: 'Mohon isi nama kamu terlebih dahulu.' };
    if (!message) return { error: 'Mohon tulis kritik, saran, atau pertanyaan kamu.' };
    const subject = `[GRAXX] Kritik & Saran dari ${name}`;
    const body = `Nama: ${name}\n\nPesan:\n${message}\n\n-- Dikirim dari aplikasi GRAXX --`;
    return { name, message, subject, body };
  }

  if (fbForm) {
    fbForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const data = buildFeedbackText();
      if (data.error) {
        window.GraxxUtils.showStatus(fbStatus, data.error, 'error');
        return;
      }

      const mailtoUrl = `mailto:${GRAXX_ADMIN_EMAIL}?subject=${encodeURIComponent(data.subject)}&body=${encodeURIComponent(data.body)}`;
      window.GraxxUtils.showStatus(
        fbStatus,
        `Membuka aplikasi email untuk mengirim ke ${GRAXX_ADMIN_EMAIL}. Jika aplikasi email tidak terbuka, gunakan tombol "Salin Pesan".`,
        'success'
      );

      if (window.GraxxNative && typeof window.GraxxNative.openExternalUrl === 'function') {
        window.GraxxNative.openExternalUrl(mailtoUrl);
      } else {
        window.location.href = mailtoUrl;
      }
    });
  }

  if (fbCopyBtn) {
    fbCopyBtn.addEventListener('click', async () => {
      const data = buildFeedbackText();
      if (data.error) {
        window.GraxxUtils.showStatus(fbStatus, data.error, 'error');
        return;
      }
      const fullText = `Kepada: ${GRAXX_ADMIN_EMAIL}\nSubjek: ${data.subject}\n\n${data.body}`;
      try {
        await navigator.clipboard.writeText(fullText);
        window.GraxxUtils.showStatus(fbStatus, 'Pesan berhasil disalin. Silakan tempel di aplikasi email pilihan Anda.', 'success');
      } catch {
        window.GraxxUtils.showStatus(fbStatus, 'Gagal menyalin otomatis. Silakan salin teks secara manual.', 'warn');
      }
    });
  }
})();
