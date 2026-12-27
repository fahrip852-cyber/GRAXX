/* =====================================================================
   GRAXX - Kompres Foto & Video (100% Lokal di Perangkat)
   - Foto: Canvas re-encode JPEG/WebP + resize proporsional + perbandingan asli
   - Video: Video + Canvas + MediaRecorder bitrate rendah + progress & batal
   ===================================================================== */

(function initCompressor() {
  const segmentBtns = Array.from(document.querySelectorAll('.segment-btn[data-comp-type]'));
  const fileInput = document.getElementById('comp-file-input');
  const uploadLabel = document.getElementById('comp-upload-label');
  const fileMeta = document.getElementById('comp-file-meta');
  const imageOptions = document.getElementById('comp-image-options');
  const videoOptions = document.getElementById('comp-video-options');
  const qualityRange = document.getElementById('comp-quality-range');
  const qualityValue = document.getElementById('comp-quality-value');
  const imagePresetBtns = Array.from(document.querySelectorAll('#comp-image-options .preset-btn'));
  const videoPresetBtns = Array.from(document.querySelectorAll('#comp-video-options .preset-btn'));
  const resizeSelect = document.getElementById('comp-resize-select');
  const formatSelect = document.getElementById('comp-format-select');
  const vScaleSelect = document.getElementById('comp-vscale-select');
  const runBtn = document.getElementById('comp-run-btn');
  const cancelBtn = document.getElementById('comp-cancel-btn');
  const progressWrap = document.getElementById('comp-progress-wrap');
  const progressBar = document.getElementById('comp-progress-bar');
  const progressText = document.getElementById('comp-progress-text');
  const statusEl = document.getElementById('comp-status');
  const outputCard = document.getElementById('comp-output');
  const sizeBeforeEl = document.getElementById('comp-size-before');
  const sizeAfterEl = document.getElementById('comp-size-after');
  const sizeDiffEl = document.getElementById('comp-size-diff');
  const previewContainer = document.getElementById('comp-preview-container');
  const outputInfo = document.getElementById('comp-output-info');
  const downloadBtn = document.getElementById('comp-download-btn');

  if (!fileInput || !runBtn) return;

  let activeType = 'image'; // 'image' | 'video'
  let selectedFile = null;
  let videoBitrate = 1000000;
  let outputBlob = null;
  let outputFilename = '';
  let previewUrl = null;
  let activeCancelFn = null;

  function clearOutput() {
    outputBlob = null;
    outputFilename = '';
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      previewUrl = null;
    }
    previewContainer.innerHTML = '';
    outputCard.classList.add('hidden');
    window.GraxxUtils.hideProgress(progressWrap);
  }

  function resetSelection() {
    selectedFile = null;
    fileInput.value = '';
    fileMeta.textContent = '';
    fileMeta.classList.add('hidden');
    uploadLabel.textContent = activeType === 'image'
      ? 'Tambah foto (JPG, PNG, WebP)'
      : 'Tambah video (MP4, WebM, MOV)';
    clearOutput();
    window.GraxxUtils.hideStatus(statusEl);
  }

  segmentBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (activeCancelFn) return;
      activeType = btn.dataset.compType;
      segmentBtns.forEach((b) => {
        const isActive = b === btn;
        b.classList.toggle('active', isActive);
        b.setAttribute('aria-selected', String(isActive));
      });
      imageOptions.classList.toggle('hidden', activeType !== 'image');
      videoOptions.classList.toggle('hidden', activeType !== 'video');
      fileInput.setAttribute(
        'accept',
        activeType === 'image'
          ? 'image/jpeg,image/png,image/webp'
          : 'video/mp4,video/webm,video/quicktime,video/*'
      );
      resetSelection();
    });
  });

  imagePresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      imagePresetBtns.forEach((b) => b.classList.toggle('active', b === btn));
      const q = Number(btn.dataset.quality);
      qualityRange.value = String(q);
      qualityValue.textContent = `${q}%`;
    });
  });

  qualityRange.addEventListener('input', () => {
    qualityValue.textContent = `${qualityRange.value}%`;
    imagePresetBtns.forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.quality) === Number(qualityRange.value));
    });
  });

  videoPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      videoPresetBtns.forEach((b) => b.classList.toggle('active', b === btn));
      videoBitrate = Number(btn.dataset.vbitrate);
    });
  });

  fileInput.addEventListener('change', () => {
    clearOutput();
    window.GraxxUtils.hideStatus(statusEl);
    const file = fileInput.files && fileInput.files[0];
    if (!file) {
      resetSelection();
      return;
    }

    const isImage = file.type.startsWith('image/');
    const isVideo = file.type.startsWith('video/');

    if (activeType === 'image' && !isImage) {
      window.GraxxUtils.showStatus(statusEl, 'Pilih file gambar yang valid (JPG, PNG, atau WebP).', 'error');
      return;
    }
    if (activeType === 'video' && !isVideo) {
      window.GraxxUtils.showStatus(statusEl, 'Pilih file video yang valid (MP4, WebM, atau MOV).', 'error');
      return;
    }

    selectedFile = file;
    uploadLabel.textContent = activeType === 'image' ? 'Ganti foto' : 'Ganti video';
    fileMeta.textContent = `${file.name} (${window.GraxxUtils.formatBytes(file.size)})`;
    fileMeta.classList.remove('hidden');
  });

  function showComparison(beforeBytes, afterBytes) {
    sizeBeforeEl.textContent = window.GraxxUtils.formatBytes(beforeBytes);
    sizeAfterEl.textContent = window.GraxxUtils.formatBytes(afterBytes);
    const pct = ((beforeBytes - afterBytes) / beforeBytes) * 100;
    if (afterBytes < beforeBytes) {
      sizeDiffEl.textContent = `-${pct.toFixed(1)}%`;
      sizeDiffEl.style.color = '#22c55e';
    } else {
      sizeDiffEl.textContent = `+${Math.abs(pct).toFixed(1)}%`;
      sizeDiffEl.style.color = '#f59e0b';
    }
  }

  // ---------- Kompres Foto ----------
  async function compressImage(file) {
    window.GraxxUtils.setProgress(progressWrap, progressBar, progressText, 20);

    const imgUrl = URL.createObjectURL(file);
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Gagal membaca foto. File mungkin rusak.'));
      i.src = imgUrl;
    });
    URL.revokeObjectURL(imgUrl);

    const maxWidth = Number(resizeSelect.value) || 0;
    let targetW = img.naturalWidth || img.width;
    let targetH = img.naturalHeight || img.height;

    if (maxWidth > 0 && targetW > maxWidth) {
      const ratio = maxWidth / targetW;
      targetW = maxWidth;
      targetH = Math.round(targetH * ratio);
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');

    const outputMime = formatSelect.value || 'image/jpeg';
    if (outputMime === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);
    window.GraxxUtils.setProgress(progressWrap, progressBar, progressText, 75);

    const quality = Number(qualityRange.value) / 100;
    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Gagal mengompres gambar di perangkat ini.'))),
        outputMime,
        quality
      );
    });

    window.GraxxUtils.setProgress(progressWrap, progressBar, progressText, 100);
    const ext = outputMime === 'image/webp' ? 'webp' : 'jpg';
    return {
      blob,
      ext,
      width: targetW,
      height: targetH
    };
  }

  // ---------- Kompres Video ----------
  function pickVideoMime() {
    const candidates = [
      { mime: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
      { mime: 'video/mp4', ext: 'mp4' },
      { mime: 'video/webm;codecs=vp8,opus', ext: 'webm' },
      { mime: 'video/webm;codecs=vp8', ext: 'webm' },
      { mime: 'video/webm', ext: 'webm' }
    ];
    if (typeof MediaRecorder === 'undefined') return null;
    for (const c of candidates) {
      if (MediaRecorder.isTypeSupported(c.mime)) return c;
    }
    return null;
  }

  async function compressVideo(file) {
    const codec = pickVideoMime();
    if (!codec) {
      throw new Error('Perangkat/WebView ini belum mendukung perekaman video (MediaRecorder).');
    }

    const videoUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.src = videoUrl;
    video.playsInline = true;
    video.muted = false;
    video.crossOrigin = 'anonymous';

    await new Promise((resolve, reject) => {
      video.onloadedmetadata = resolve;
      video.onerror = () => reject(new Error('Gagal membaca metadata video. Format mungkin tidak didukung.'));
    });

    const maxHeight = Number(vScaleSelect.value) || 0;
    let w = video.videoWidth;
    let h = video.videoHeight;
    if (maxHeight > 0 && h > maxHeight) {
      const ratio = maxHeight / h;
      h = maxHeight;
      w = Math.round(w * ratio);
    }
    // Pastikan dimensi genap untuk kompatibilitas encoder
    w = Math.max(2, Math.floor(w / 2) * 2);
    h = Math.max(2, Math.floor(h / 2) * 2);

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    const canvasStream = canvas.captureStream(24);
    const combinedTracks = [...canvasStream.getVideoTracks()];

    // Ambil trek audio jika browser mendukung captureStream()
    if (typeof video.captureStream === 'function') {
      try {
        const audioTracks = video.captureStream().getAudioTracks();
        if (audioTracks.length > 0) combinedTracks.push(audioTracks[0]);
      } catch {
        // lanjutkan tanpa audio jika dibatasi
      }
    }

    const stream = new MediaStream(combinedTracks);
    const recorder = new MediaRecorder(stream, {
      mimeType: codec.mime,
      videoBitsPerSecond: videoBitrate
    });

    const chunks = [];
    let cancelled = false;
    let rafId = null;

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    return new Promise((resolve, reject) => {
      function cleanup() {
        if (rafId) cancelAnimationFrame(rafId);
        video.pause();
        stream.getTracks().forEach((t) => t.stop());
        URL.revokeObjectURL(videoUrl);
        activeCancelFn = null;
        cancelBtn.classList.add('hidden');
      }

      activeCancelFn = () => {
        cancelled = true;
        if (recorder.state !== 'inactive') recorder.stop();
        cleanup();
        reject(new Error('Proses kompresi video dibatalkan oleh pengguna.'));
      };

      cancelBtn.classList.remove('hidden');

      recorder.onstop = () => {
        if (cancelled) return;
        cleanup();
        window.GraxxUtils.setProgress(progressWrap, progressBar, progressText, 100);
        resolve({
          blob: new Blob(chunks, { type: codec.mime.split(';')[0] }),
          ext: codec.ext,
          width: w,
          height: h
        });
      };

      recorder.onerror = () => {
        cleanup();
        reject(new Error('Terjadi kesalahan saat merekam ulang video.'));
      };

      video.onended = () => {
        if (recorder.state !== 'inactive') recorder.stop();
      };

      function drawFrame() {
        if (cancelled || video.ended || video.paused) return;
        ctx.drawImage(video, 0, 0, w, h);
        if (video.duration > 0) {
          window.GraxxUtils.setProgress(progressWrap, progressBar, progressText, (video.currentTime / video.duration) * 98);
        }
        rafId = requestAnimationFrame(drawFrame);
      }

      recorder.start(250);
      video.play()
        .then(() => drawFrame())
        .catch(() => {
          cleanup();
          reject(new Error('Gagal memutar video untuk dikompres. Coba video lain dengan format MP4 standar.'));
        });
    });
  }

  cancelBtn.addEventListener('click', () => {
    if (activeCancelFn) activeCancelFn();
  });

  runBtn.addEventListener('click', async () => {
    clearOutput();
    window.GraxxUtils.hideStatus(statusEl);

    if (!selectedFile) {
      window.GraxxUtils.showStatus(statusEl, 'Silakan pilih file terlebih dahulu.', 'error');
      return;
    }

    runBtn.disabled = true;
    const origText = runBtn.textContent;
    runBtn.textContent = 'Mengompres...';

    try {
      const baseName = window.GraxxUtils.stripExtension(selectedFile.name);
      if (activeType === 'image') {
        const res = await compressImage(selectedFile);
        outputBlob = res.blob;
        outputFilename = `${baseName}-graxx.${res.ext}`;
        previewUrl = URL.createObjectURL(outputBlob);
        const img = document.createElement('img');
        img.src = previewUrl;
        img.alt = 'Hasil kompresi foto';
        previewContainer.appendChild(img);
        showComparison(selectedFile.size, outputBlob.size);
        outputInfo.textContent = `${outputFilename} • ${res.width}x${res.height}`;
        outputCard.classList.remove('hidden');

        if (outputBlob.size < selectedFile.size) {
          window.GraxxUtils.showStatus(statusEl, 'Foto berhasil dikompres lebih kecil!', 'success');
        } else {
          window.GraxxUtils.showStatus(
            statusEl,
            'Hasil tidak lebih kecil dari file asli karena foto sudah cukup optimal. Coba turunkan kualitas, perkecil lebar maksimum, atau pilih format WebP.',
            'warn'
          );
        }
      } else {
        const res = await compressVideo(selectedFile);
        outputBlob = res.blob;
        outputFilename = `${baseName}-graxx.${res.ext}`;
        previewUrl = URL.createObjectURL(outputBlob);
        const video = document.createElement('video');
        video.src = previewUrl;
        video.controls = true;
        video.playsInline = true;
        previewContainer.appendChild(video);
        showComparison(selectedFile.size, outputBlob.size);
        outputInfo.textContent = `${outputFilename} • ${res.width}x${res.height}`;
        outputCard.classList.remove('hidden');

        if (outputBlob.size < selectedFile.size) {
          window.GraxxUtils.showStatus(statusEl, 'Video berhasil dikompres lebih kecil!', 'success');
        } else {
          window.GraxxUtils.showStatus(
            statusEl,
            'Ukuran hasil tidak lebih kecil dari asli. Coba pilih tingkat "Kecil" atau resolusi 480p.',
            'warn'
          );
        }
      }
    } catch (err) {
      window.GraxxUtils.hideProgress(progressWrap);
      window.GraxxUtils.showStatus(statusEl, err.message || 'Kompresi gagal dilakukan.', 'error');
    } finally {
      runBtn.disabled = false;
      runBtn.textContent = origText;
      cancelBtn.classList.add('hidden');
    }
  });

  downloadBtn.addEventListener('click', async () => {
    if (!outputBlob) return;
    try {
      const res = await window.GraxxUtils.saveBlob(outputBlob, outputFilename);
      window.GraxxUtils.showStatus(statusEl, res.message, 'success');
    } catch (err) {
      window.GraxxUtils.showStatus(statusEl, err.message || 'Gagal menyimpan file.', 'error');
    }
  });
})();
