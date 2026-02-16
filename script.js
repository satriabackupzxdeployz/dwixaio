const modeYoutubeBtn = document.getElementById('modeYoutube');
const modeTiktokBtn = document.getElementById('modeTiktok');
const urlInput = document.getElementById('urlInput');
const processBtn = document.getElementById('processBtn');
const resultBox = document.getElementById('resultBox');
const downloadBtn = document.getElementById('downloadBtn');

let currentMode = 'youtube';
let currentMedia = null;
let slideImages = [];
let slideIndex = 0;

// Opsional: gunakan proxy jika diperlukan, tapi coba tanpa proxy dulu
const USE_PROXY = false; // set true jika mengalami CORS
const PROXY = 'https://corsproxy.io/?';

// ====================== DETEKSI PLATFORM ======================
function detectPlatform(url) {
  if (url.includes('youtube.com') || url.includes('youtu.be')) return 'youtube';
  if (url.includes('tiktok.com')) return 'tiktok';
  return null;
}

function extractYouTubeId(url) {
  const patterns = [
    /youtube\.com\/watch\?v=([^&]+)/,
    /youtube\.com\/shorts\/([^/?]+)/,
    /youtu\.be\/([^/?]+)/
  ];
  for (const p of patterns) {
    const match = url.match(p);
    if (match) return match[1];
  }
  const match = url.match(/youtube\.com\/embed\/([^/?]+)/);
  if (match) return match[1];
  throw new Error('Gagal mengekstrak ID YouTube');
}

function extractTikTokId(url) {
  const patterns = [
    /tiktok\.com\/@[^/]+\/(?:video|photo|slide)\/(\d+)/,
    /tiktok\.com\/@[^/]+\/video\/(\d+)/,
    /tiktok\.com\/@[^/]+\/photo\/(\d+)/,
    /tiktok\.com\/@[^/]+\/slide\/(\d+)/
  ];
  for (const p of patterns) {
    const match = url.match(p);
    if (match) return match[1];
  }
  const digitMatch = url.match(/(\d{15,19})/);
  if (digitMatch) return digitMatch[1];
  throw new Error('Gagal mengekstrak ID TikTok');
}

function isYouTubeShort(url) {
  return url.includes('/shorts/');
}

// ====================== FETCH DARI API ======================
async function fetchFromAPI(endpoint, url) {
  const apiUrl = `https://api.fromscratch.web.id/v1/api/down/${endpoint}?url=${encodeURIComponent(url)}`;
  
  // Gunakan proxy jika diperlukan
  const finalUrl = USE_PROXY ? PROXY + encodeURIComponent(apiUrl) : apiUrl;
  
  const response = await fetch(finalUrl);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  
  const data = await response.json();
  console.log(`📡 API ${endpoint} response:`, data); // Logging penting!
  
  if (data.error) throw new Error(data.error);
  return data;
}

async function fetchYouTubeData(url) {
  let videoId;
  try {
    videoId = extractYouTubeId(url);
  } catch {
    videoId = '';
  }

  let apiData;
  try {
    apiData = await fetchFromAPI('youtube', url);
  } catch (err) {
    console.warn('Gagal ambil dari API, gunakan data minimal:', err);
    return {
      platform: 'youtube',
      type: isYouTubeShort(url) ? 'short' : 'long',
      title: 'YouTube Video',
      thumbnail: `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`,
      videoId: videoId,
      downloadUrl: null
    };
  }

  if (apiData.status !== 200 || !apiData.data) {
    throw new Error(apiData.message || 'Gagal mengambil data dari API YouTube');
  }

  const data = apiData.data;
  // Sesuaikan field: kemungkinan data.video atau data.downloadUrl
  const downloadUrl = data.downloadUrl || data.url || data.video || null;

  return {
    platform: 'youtube',
    type: isYouTubeShort(url) ? 'short' : 'long',
    title: data.title || 'YouTube Video',
    thumbnail: data.thumbnail || `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`,
    videoId: data.videoId || videoId,
    downloadUrl: downloadUrl
  };
}

async function fetchTikTokData(url) {
  let videoId;
  try {
    videoId = extractTikTokId(url);
  } catch {
    videoId = '';
  }

  let apiData;
  try {
    apiData = await fetchFromAPI('tiktok', url);
  } catch (err) {
    console.warn('Gagal ambil dari API, gunakan data minimal:', err);
    return {
      platform: 'tiktok',
      type: 'video',
      title: `TikTok ${videoId}`,
      thumbnail: '',
      videoId: videoId,
      downloadUrl: null,
      slides: []
    };
  }

  if (apiData.status !== 200 || !apiData.data) {
    throw new Error(apiData.message || 'Gagal mengambil data dari API TikTok');
  }

  const data = apiData.data;
  const isSlide = Array.isArray(data.images) && data.images.length > 0;

  // Prioritas: no_watermark (video tanpa watermark) -> video -> url
  const downloadUrl = data.no_watermark || data.video || data.url || null;

  return {
    platform: 'tiktok',
    type: isSlide ? 'slide' : 'video',
    title: data.title || data.caption || `TikTok ${videoId}`,
    thumbnail: data.thumbnail || '',
    videoId: videoId,
    downloadUrl: downloadUrl,
    slides: data.images || []
  };
}

// ====================== RENDER ======================
function renderMedia(data) {
  resultBox.innerHTML = '';

  if (data.platform === 'youtube') renderYouTube(data);
  else renderTikTok(data);

  downloadBtn.disabled = !(data.downloadUrl || (data.slides?.length > 0));
}

function renderYouTube(data) {
  const isShort = data.type === 'short';
  const container = document.createElement('div');
  container.className = `video-thumbnail ${isShort ? 'vertical' : 'horizontal'}`;

  const iframe = document.createElement('iframe');
  iframe.src = `https://www.youtube.com/embed/${data.videoId}?autoplay=0&rel=0`;
  iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
  iframe.allowFullscreen = true;
  container.appendChild(iframe);
  resultBox.appendChild(container);

  const titleEl = document.createElement('div');
  titleEl.className = 'video-title';
  titleEl.textContent = data.title || 'Tanpa Judul';
  resultBox.appendChild(titleEl);

  currentMedia = {
    type: 'video',
    url: data.downloadUrl,
    filename: `youtube_${data.videoId || 'video'}.mp4`
  };
}

function renderTikTok(data) {
  if (data.type === 'slide') {
    renderTikTokSlide(data);
  } else {
    // Tampilkan thumbnail dengan ikon play
    const container = document.createElement('div');
    container.className = 'video-thumbnail vertical';
    container.style.backgroundImage = `url(${data.thumbnail || 'https://placehold.co/400x700/1e293b/60a5fa?text=TikTok'})`;
    container.style.backgroundSize = 'cover';
    container.style.backgroundPosition = 'center';
    container.style.display = 'flex';
    container.style.alignItems = 'center';
    container.style.justifyContent = 'center';
    container.style.position = 'relative';
    container.style.cursor = 'pointer';
    
    const playIcon = document.createElement('i');
    playIcon.className = 'fas fa-play';
    playIcon.style.fontSize = '48px';
    playIcon.style.color = 'white';
    playIcon.style.textShadow = '0 2px 10px black';
    container.appendChild(playIcon);
    
    container.addEventListener('click', () => {
      if (data.downloadUrl) {
        window.open(data.downloadUrl, '_blank');
      } else {
        alert('Tautan video tidak tersedia');
      }
    });
    
    resultBox.appendChild(container);

    const titleEl = document.createElement('div');
    titleEl.className = 'video-title';
    titleEl.textContent = data.title || 'Tanpa Judul';
    resultBox.appendChild(titleEl);

    const actionDiv = document.createElement('div');
    actionDiv.className = 'slide-actions';
    actionDiv.innerHTML = `
      <button class="btn-select" id="downloadVideoBtn">Unduh Video</button>
      <button class="btn-select-all" id="openVideoBtn">Buka di TikTok</button>
    `;
    resultBox.appendChild(actionDiv);

    document.getElementById('downloadVideoBtn').addEventListener('click', () => {
      if (data.downloadUrl) {
        window.open(data.downloadUrl, '_blank');
      } else {
        alert('Tautan unduhan tidak tersedia');
      }
    });

    document.getElementById('openVideoBtn').addEventListener('click', () => {
      if (urlInput.value.trim()) {
        window.open(urlInput.value.trim(), '_blank');
      } else {
        alert('URL TikTok tidak ditemukan');
      }
    });

    currentMedia = {
      type: 'video',
      url: data.downloadUrl,
      filename: `tiktok_${data.videoId || 'video'}.mp4`
    };
  }
}

function renderTikTokSlide(data) {
  slideImages = data.slides;
  slideIndex = 0;

  const carouselHtml = `
    <div class="carousel">
      <div class="carousel-inner">
        <img src="${slideImages[0]}" alt="Slide 1" id="carouselImage">
      </div>
      <button class="carousel-prev" id="carouselPrev"><i class="fas fa-chevron-left"></i></button>
      <button class="carousel-next" id="carouselNext"><i class="fas fa-chevron-right"></i></button>
      <div class="carousel-indicator" id="carouselIndicator">1/${slideImages.length}</div>
    </div>
  `;
  resultBox.insertAdjacentHTML('beforeend', carouselHtml);

  const titleEl = document.createElement('div');
  titleEl.className = 'video-title';
  titleEl.textContent = data.title || 'Tanpa Judul';
  resultBox.appendChild(titleEl);

  const actionsDiv = document.createElement('div');
  actionsDiv.className = 'slide-actions';
  actionsDiv.innerHTML = `
    <button class="btn-select" id="selectSlideBtn">Pilih slide ini</button>
    <button class="btn-select-all" id="selectAllBtn">Pilih semua</button>
  `;
  resultBox.appendChild(actionsDiv);

  const prevBtn = document.getElementById('carouselPrev');
  const nextBtn = document.getElementById('carouselNext');
  const img = document.getElementById('carouselImage');
  const ind = document.getElementById('carouselIndicator');

  prevBtn.addEventListener('click', () => {
    slideIndex = (slideIndex - 1 + slideImages.length) % slideImages.length;
    img.src = slideImages[slideIndex];
    ind.textContent = `${slideIndex + 1}/${slideImages.length}`;
  });

  nextBtn.addEventListener('click', () => {
    slideIndex = (slideIndex + 1) % slideImages.length;
    img.src = slideImages[slideIndex];
    ind.textContent = `${slideIndex + 1}/${slideImages.length}`;
  });

  document.getElementById('selectSlideBtn').addEventListener('click', () => {
    window.open(slideImages[slideIndex], '_blank');
  });

  document.getElementById('selectAllBtn').addEventListener('click', () => {
    slideImages.forEach(url => window.open(url, '_blank'));
  });

  currentMedia = {
    type: 'slide',
    images: slideImages,
    filename: `tiktok_slide_${data.videoId || 'slide'}.zip`
  };
}

// ====================== EVENT LISTENER ======================
modeYoutubeBtn.addEventListener('click', () => {
  setActiveMode('youtube');
  currentMode = 'youtube';
  resetUI();
});

modeTiktokBtn.addEventListener('click', () => {
  setActiveMode('tiktok');
  currentMode = 'tiktok';
  resetUI();
});

function setActiveMode(mode) {
  modeYoutubeBtn.classList.toggle('active', mode === 'youtube');
  modeTiktokBtn.classList.toggle('active', mode === 'tiktok');
}

function resetUI() {
  resultBox.innerHTML = '<div class="placeholder">Masukkan URL dan tekan Proses</div>';
  downloadBtn.disabled = true;
  currentMedia = null;
}

processBtn.addEventListener('click', async () => {
  const url = urlInput.value.trim();
  if (!url) {
    alert('Masukkan URL terlebih dahulu');
    return;
  }

  const platform = detectPlatform(url);
  if (!platform) {
    alert('URL tidak didukung. Gunakan YouTube atau TikTok.');
    return;
  }

  if (currentMode !== platform) {
    setActiveMode(platform);
    currentMode = platform;
  }

  resultBox.innerHTML = '<div class="loading">Memproses . . .</div>';
  downloadBtn.disabled = true;

  try {
    let mediaData;
    if (platform === 'youtube') {
      mediaData = await fetchYouTubeData(url);
    } else {
      mediaData = await fetchTikTokData(url);
    }
    renderMedia(mediaData);
  } catch (error) {
    resultBox.innerHTML = `<div class="placeholder">Error: ${error.message}</div>`;
  }
});

downloadBtn.addEventListener('click', () => {
  console.log('🔍 Current Media:', currentMedia); // Logging
  if (!currentMedia) {
    alert('⚠️ Tidak ada media yang dipilih');
    return;
  }
  if (currentMedia.type === 'video') {
    if (currentMedia.url) {
      window.open(currentMedia.url, '_blank');
    } else {
      alert('❌ URL download tidak tersedia');
    }
  } else {
    if (currentMedia.images?.length) {
      currentMedia.images.forEach(url => window.open(url, '_blank'));
    }
  }
});

resetUI();