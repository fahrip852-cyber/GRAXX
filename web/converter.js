/* =====================================================================
   GRAXX - File Converter (100% Lokal di Perangkat)
   Mendukung:
   - JPG -> PNG (nyata via Canvas)
   - PNG -> JPG (nyata via Canvas + latar putih untuk area transparan)
   - MP4 -> MP3 (nyata via AudioContext + lamejs MP3 Encoder)
   - GIF -> MP4 (nyata via ImageDecoder/Canvas + MediaRecorder jika didukung)
   ===================================================================== */

(function initConverter() {
  const modeButtons = Array.from(document.querySelectorAll('.mode-item[data-mode]'));
  const fileInput = document.getElementById('conv-file-input');
  const uploadLabel = document.getElementById('conv-upload-label');
  const fileMeta = document.getElementById('conv-file-meta');
  const activeModeLabel = document.getElementById('conv-active-mode-label');
  const runBtn = document.getElementById('conv-run-btn');
  const progressWrap = document.getElementById('conv-progress-wrap');
  const progressBar = document.getElementById('conv-progress-bar');
  const progressText = document.getElementById('conv-progress-text');
  const statusEl = document.getElementById('conv-status');
  const outputCard = document.getElementById('conv-output');
  const previewContainer = document.getElementById('conv-preview-container');
  const outputInfo = document.getElementById('conv-output-info');
  const downloadBtn = document.getElementById('conv-download-btn');

  if (!fileInput || !runBtn) return;

  const MODES = {
    'jpg-to-png': {
      label: 'JPG TO PNG',
      accept: 'image/jpeg,.jpg,.jpeg',
      uploadText: 'Tambah file JPG / JPEG',
      validExts: ['jpg', 'jpeg'],
      validMimes: ['image/jpeg']
    },
    'png-to-jpg': {
      label: 'PNG TO JPG',
      accept: 'image/png,.png',
      uploadText: 'Tambah file PNG',
      validExts: ['png'],
      validMimes: ['image/png']
    },
    'mp4-to-mp3': {
      label: 'MP4 TO MP3',
      accept: 'video/mp4,video/*,.mp4',
      uploadText: 'Tambah file video MP4',
      validExts: ['mp4', 'm4v', 'mov', 'webm'],
      validMimes: ['video/mp4', 'video/quicktime', 'video/webm']
    },
    'gif-to-mp4': {
      label: 'GIF TO MP4',
      accept: 'image/gif,.gif',
      uploadText: 'Tambah file GIF animasi',
      validExts: ['gif'],
      validMimes: ['image/gif']
    }
  };

  let activeMode = 'jpg-to-png';
  let selectedFile = null;
  let outputBlob = null;
  let outputFilename = '';
  let previewUrl = null;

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

  function resetFileSelection() {
    selectedFile = null;
    fileInput.value = '';
    fileMeta.textContent = '';
    fileMeta.classList.add('hidden');
    uploadLabel.textContent = MODES[activeMode].uploadText;
    clearOutput();
    window.GraxxUtils.hideStatus(statusEl);
  }

  function setMode(modeKey) {
    if (!MODES[modeKey]) return;
    activeMode = modeKey;
    modeButtons.forEach((btn) => {
      const isSelected = btn.dataset.mode === modeKey;
      btn.classList.toggle('active', isSelected);
      btn.setAttribute('aria-checked', String(isSelected));
    });
    fileInput.setAttribute('accept', MODES[modeKey].accept);
    activeModeLabel.textContent = MODES[modeKey].label;
    resetFileSelection();
  }

  modeButtons.forEach((btn) => {
    btn.addEventListener('click', () => setMode(btn.dataset.mode));
  });

  function isFileValidForMode(file, mode) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const mime = (file.type || '').toLowerCase();
    return mode.validExts.includes(ext) || mode.validMimes.includes(mime);
  }

  fileInput.addEventListener('change', () => {
    clearOutput();
    window.GraxxUtils.hideStatus(statusEl);
    const file = fileInput.files && fileInput.files[0];
    if (!file) {
      resetFileSelection();
      return;
    }

    const mode = MODES[activeMode];
    if (!isFileValidForMode(file, mode)) {
      selectedFile = null;
      fileMeta.classList.add('hidden');
      window.GraxxUtils.showStatus(
        statusEl,
        `Format file tidak sesuai untuk mode ${mode.label}. Pilih file yang valid.`,
        'error'
      );
      return;
    }

    selectedFile = file;
    uploadLabel.textContent = 'Ganti file';
    fileMeta.textContent = `${file.name} (${window.GraxxUtils.formatBytes(file.size)})`;
    fileMeta.classList.remove('hidden');
  });

  // ---------- Konversi Gambar: JPG <-> PNG ----------
  function loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Gagal membaca gambar. File mungkin rusak atau tidak didukung.'));
      };
      img.src = url;
    });
  }

  async function convertImage(file, targetMime, fillWhiteBg) {
    window.GraxxUtils.setProgress(progressWrap, progressBar, progressText, 25);
    const img = await loadImageFromFile(file);
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext('2d');
    if (fillWhiteBg) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0);
    window.GraxxUtils.setProgress(progressWrap, progressBar, progressText, 75);

    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Browser gagal menghasilkan file gambar baru.'))),
        targetMime,
        targetMime === 'image/jpeg' ? 0.92 : undefined
      );
    });
    window.GraxxUtils.setProgress(progressWrap, progressBar, progressText, 100);
    return {
      blob,
      width: canvas.width,
      height: canvas.height
    };
  }

  // ---------- Konversi MP4 -> MP3 menggunakan AudioContext + lamejs ----------
  function floatTo16BitPCM(float32Array) {
    const out = new Int16Array(float32Array.length);
    for (let i = 0; i < float32Array.length; i++) {
      const s = Math.max(-1, Math.min(1, float32Array[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }

  async function convertVideoToMp3(file) {
    if (typeof window.lamejs === 'undefined' || !window.lamejs.Mp3Encoder) {
      throw new Error('Library encoder MP3 (lamejs) tidak ditemukan.');
    }

    const maxBytes = 120 * 1024 * 1024;
    if (file.size > maxBytes) {
      throw new Error('Ukuran video terlalu besar (maks. 120 MB) untuk diproses di memori HP.');
    }

    window.GraxxUtils.setProgress(progressWrap, progressBar, progressText, 10);
    const arrayBuffer = await file.arrayBuffer();

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      throw new Error('Perangkat Anda tidak mendukung Web Audio API untuk mengekstrak audio.');
    }

    const audioCtx = new AudioCtx();
    let audioBuffer;
    try {
      audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
    } catch {
      await audioCtx.close().catch(() => {});
      throw new Error('Audio tidak dapat diekstrak. Pastikan video memiliki trek suara dengan codec yang didukung.');
    }

    const channels = Math.min(audioBuffer.numberOfChannels, 2);
    const sampleRate = audioBuffer.sampleRate;
    const kbps = 128;
    const encoder = new window.lamejs.Mp3Encoder(channels, sampleRate, kbps);

    const left = floatTo16BitPCM(audioBuffer.getChannelData(0));
    const right = channels === 2 ? floatTo16BitPCM(audioBuffer.getChannelData(1)) : null;

    const blockSize = 1152;
    const mp3Chunks = [];
    const total = left.length;

    for (let i = 0; i < total; i += blockSize) {
      const leftChunk = left.subarray(i, i + blockSize);
      const encoded = channels === 2
        ? encoder.encodeBuffer(leftChunk, right.subarray(i, i + blockSize))
        : encoder.encodeBuffer(leftChunk);
      if (encoded.length > 0) {
        mp3Chunks.push(new Int8Array(encoded));
      }

      // Yield ke UI secara berkala supaya aplikasi tidak membeku
      if (i % (blockSize * 40) === 0) {
        const pct = 20 + (i / total) * 75;
        window.GraxxUtils.setProgress(progressWrap, progressBar, progressText, pct);
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    const flushed = encoder.flush();
    if (flushed.length > 0) {
      mp3Chunks.push(new Int8Array(flushed));
    }

    await audioCtx.close().catch(() => {});
    window.GraxxUtils.setProgress(progressWrap, progressBar, progressText, 100);

    return {
      blob: new Blob(mp3Chunks, { type: 'audio/mpeg' }),
      duration: audioBuffer.duration,
      sampleRate,
      channels
    };
  }

  // ---------- Konversi GIF -> MP4 (MediaRecorder + deteksi codec jujur) ----------
  function pickVideoMimeType() {
    const candidates = [
      { mime: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4', label: 'MP4' },
      { mime: 'video/mp4', ext: 'mp4', label: 'MP4' },
      { mime: 'video/webm;codecs=vp9', ext: 'webm', label: 'WebM' },
      { mime: 'video/webm;codecs=vp8', ext: 'webm', label: 'WebM' },
      { mime: 'video/webm', ext: 'webm', label: 'WebM' }
    ];
    if (typeof MediaRecorder === 'undefined') return null;
    for (const c of candidates) {
      if (MediaRecorder.isTypeSupported(c.mime)) return c;
    }
    return null;
  }

  async function convertGifToVideo(file) {
    const codec = pickVideoMimeType();
    if (!codec) {
      throw new Error('WebView/browser perangkat ini belum mendukung perekaman video (MediaRecorder).');
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    let usedWebmFallback = codec.ext !== 'mp4';

    // Gunakan ImageDecoder jika tersedia (Chromium Android 94+) untuk timing frame akurat
    if (typeof window.ImageDecoder === 'function') {
      const arrayBuffer = await file.arrayBuffer();
      const decoder = new window.ImageDecoder({ data: arrayBuffer, type: 'image/gif' });
      await decoder.tracks.ready;
      const track = decoder.tracks.selectedTrack;
      const frameCount = Math.min(track.frameCount || 1, 300);

      // Baca frame pertama untuk dimensi canvas
      const first = await decoder.decode({ frameIndex: 0 });
      canvas.width = first.image.displayWidth || first.image.codedWidth;
      canvas.height = first.image.displayHeight || first.image.codedHeight;
      ctx.drawImage(first.image, 0, 0);
      first.image.close();

      const stream = canvas.captureStream(30);
      const recorder = new MediaRecorder(stream, {
        mimeType: codec.mime,
        videoBitsPerSecond: 1800000
      });
      const chunks = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      const stopped = new Promise((resolve) => {
        recorder.onstop = resolve;
      });

      recorder.start();
      for (let i = 0; i < frameCount; i++) {
        const result = await decoder.decode({ frameIndex: i });
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(result.image, 0, 0, canvas.width, canvas.height);
        const durationMs = Math.max(20, Math.round((result.image.duration || 100000) / 1000));
        result.image.close();

        window.GraxxUtils.setProgress(progressWrap, progressBar, progressText, 10 + ((i + 1) / frameCount) * 85);
        await new Promise((r) => setTimeout(r, durationMs));
      }

      recorder.stop();
      await stopped;
      decoder.close();
      stream.getTracks().forEach((t) => t.stop());

      window.GraxxUtils.setProgress(progressWrap, progressBar, progressText, 100);
      return {
        blob: new Blob(chunks, { type: codec.mime.split(';')[0] }),
        ext: codec.ext,
        label: codec.label,
        usedWebmFallback,
        frameCount
      };
    }

    // Fallback tanpa ImageDecoder: rekam tampilan GIF selama 3 detik via canvas
    const img = await loadImageFromFile(file);
    canvas.width = img.naturalWidth || 480;
    canvas.height = img.naturalHeight || 480;
    const stream = canvas.captureStream(24);
    const recorder = new MediaRecorder(stream, { mimeType: codec.mime });
    const chunks = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };
    const stopped = new Promise((resolve) => {
      recorder.onstop = resolve;
    });

    recorder.start();
    const durationMs = 3000;
    const start = performance.now();
    await new Promise((resolve) => {
      function tick() {
        const elapsed = performance.now() - start;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        window.GraxxUtils.setProgress(progressWrap, progressBar, progressText, (elapsed / durationMs) * 95);
        if (elapsed >= durationMs) resolve();
        else requestAnimationFrame(tick);
      }
      tick();
    });

    recorder.stop();
    await stopped;
    stream.getTracks().forEach((t) => t.stop());
    window.GraxxUtils.setProgress(progressWrap, progressBar, progressText, 100);

    return {
      blob: new Blob(chunks, { type: codec.mime.split(';')[0] }),
      ext: codec.ext,
      label: codec.label,
      usedWebmFallback,
      frameCount: null
    };
  }

  // ---------- Jalankan Konversi ----------
  runBtn.addEventListener('click', async () => {
    clearOutput();
    window.GraxxUtils.hideStatus(statusEl);

    if (!selectedFile) {
      window.GraxxUtils.showStatus(statusEl, 'Silakan pilih file terlebih dahulu.', 'error');
      return;
    }

    runBtn.disabled = true;
    const originalText = runBtn.textContent;
    runBtn.textContent = 'Sedang memproses...';

    try {
      const baseName = window.GraxxUtils.stripExtension(selectedFile.name);

      if (activeMode === 'jpg-to-png') {
        const result = await convertImage(selectedFile, 'image/png', false);
        outputBlob = result.blob;
        outputFilename = `${baseName}.png`;
        previewUrl = URL.createObjectURL(outputBlob);
        const img = document.createElement('img');
        img.src = previewUrl;
        img.alt = 'Hasil konversi PNG';
        previewContainer.appendChild(img);
        outputInfo.textContent = `${outputFilename} • ${result.width}x${result.height} • ${window.GraxxUtils.formatBytes(outputBlob.size)}`;
        outputCard.classList.remove('hidden');
        window.GraxxUtils.showStatus(statusEl, 'Berhasil mengonversi JPG ke PNG secara lokal.', 'success');
      } else if (activeMode === 'png-to-jpg') {
        const result = await convertImage(selectedFile, 'image/jpeg', true);
        outputBlob = result.blob;
        outputFilename = `${baseName}.jpg`;
        previewUrl = URL.createObjectURL(outputBlob);
        const img = document.createElement('img');
        img.src = previewUrl;
        img.alt = 'Hasil konversi JPG';
        previewContainer.appendChild(img);
        outputInfo.textContent = `${outputFilename} • ${result.width}x${result.height} • ${window.GraxxUtils.formatBytes(outputBlob.size)}`;
        outputCard.classList.remove('hidden');
        window.GraxxUtils.showStatus(statusEl, 'Berhasil mengonversi PNG ke JPG secara lokal.', 'success');
      } else if (activeMode === 'mp4-to-mp3') {
        const result = await convertVideoToMp3(selectedFile);
        outputBlob = result.blob;
        outputFilename = `${baseName}.mp3`;
        previewUrl = URL.createObjectURL(outputBlob);
        const audio = document.createElement('audio');
        audio.src = previewUrl;
        audio.controls = true;
        previewContainer.appendChild(audio);
        outputInfo.textContent = `${outputFilename} • ${result.duration.toFixed(1)} dtk • 128 kbps • ${window.GraxxUtils.formatBytes(outputBlob.size)}`;
        outputCard.classList.remove('hidden');
        window.GraxxUtils.showStatus(statusEl, 'Audio MP3 berhasil diekstrak dan dienkode secara lokal.', 'success');
      } else if (activeMode === 'gif-to-mp4') {
        const result = await convertGifToVideo(selectedFile);
        outputBlob = result.blob;
        outputFilename = `${baseName}.${result.ext}`;
        previewUrl = URL.createObjectURL(outputBlob);
        const video = document.createElement('video');
        video.src = previewUrl;
        video.controls = true;
        video.loop = true;
        video.playsInline = true;
        previewContainer.appendChild(video);
        const frameText = result.frameCount ? ` • ${result.frameCount} frame` : '';
        outputInfo.textContent = `${outputFilename}${frameText} • ${window.GraxxUtils.formatBytes(outputBlob.size)}`;
        outputCard.classList.remove('hidden');

        if (result.usedWebmFallback) {
          window.GraxxUtils.showStatus(
            statusEl,
            'Perangkat/WebView ini belum mendukung encoding MP4 langsung tanpa FFmpeg, sehingga output asli disimpan sebagai WebM (bukan ekstensi MP4 palsu).',
            'warn'
          );
        } else {
          window.GraxxUtils.showStatus(statusEl, 'Berhasil mengonversi GIF ke video MP4 secara lokal.', 'success');
        }
      }
    } catch (err) {
      window.GraxxUtils.hideProgress(progressWrap);
      window.GraxxUtils.showStatus(statusEl, err.message || 'Terjadi kesalahan saat mengonversi file.', 'error');
    } finally {
      runBtn.disabled = false;
      runBtn.textContent = originalText;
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
