'use strict';

const STORAGE_KEYS = {
  channels: 'cleanM3uPlayer.channels.v1',
  sourceUrl: 'cleanM3uPlayer.sourceUrl.v1',
  cleanM3u: 'cleanM3uPlayer.cleanM3u.v1',
  favorites: 'cleanM3uPlayer.favorites.v1',
  current: 'cleanM3uPlayer.current.v1',
  theme: 'cleanM3uPlayer.theme.v1'
};

const state = {
  channels: [],
  filtered: [],
  favorites: new Set(),
  current: null,
  showFavoritesOnly: false,
  activeGroup: 'all',
  search: '',
  hls: null,
  wakeLock: null,
  deferredPrompt: null
};

const $ = (id) => document.getElementById(id);

const els = {
  installBtn: $('installBtn'),
  themeBtn: $('themeBtn'),
  channelCount: $('channelCount'),
  status: $('status'),
  playlistUrl: $('playlistUrl'),
  playlistText: $('playlistText'),
  playlistFile: $('playlistFile'),
  loadUrlBtn: $('loadUrlBtn'),
  loadTextBtn: $('loadTextBtn'),
  clearTextBtn: $('clearTextBtn'),
  downloadM3uBtn: $('downloadM3uBtn'),
  copyM3uBtn: $('copyM3uBtn'),
  clearPlaylistBtn: $('clearPlaylistBtn'),
  urlTab: $('urlTab'),
  pasteTab: $('pasteTab'),
  fileTab: $('fileTab'),
  urlPanel: $('urlPanel'),
  pastePanel: $('pastePanel'),
  filePanel: $('filePanel'),
  video: $('video'),
  videoOverlay: $('videoOverlay'),
  nowMeta: $('nowMeta'),
  favoriteNowBtn: $('favoriteNowBtn'),
  reloadStreamBtn: $('reloadStreamBtn'),
  openStreamBtn: $('openStreamBtn'),
  wakeLockBtn: $('wakeLockBtn'),
  searchInput: $('searchInput'),
  groupSelect: $('groupSelect'),
  channelsList: $('channelsList'),
  showFavoritesBtn: $('showFavoritesBtn')
};

function init() {
  restoreState();
  bindEvents();
  applyFilters();
  renderGroups();
  renderChannels();
  renderNowPlaying();
  registerServiceWorker();
}

function bindEvents() {
  els.loadUrlBtn.addEventListener('click', loadFromUrl);
  els.loadTextBtn.addEventListener('click', loadFromPastedText);
  els.clearTextBtn.addEventListener('click', () => { els.playlistText.value = ''; setStatus('Paste box cleared.'); });
  els.playlistFile.addEventListener('change', loadFromFile);
  els.downloadM3uBtn.addEventListener('click', downloadCleanM3u);
  els.copyM3uBtn.addEventListener('click', copyCleanM3u);
  els.clearPlaylistBtn.addEventListener('click', clearPlaylist);
  els.searchInput.addEventListener('input', (event) => {
    state.search = event.target.value.trim().toLowerCase();
    applyFilters();
    renderChannels();
  });
  els.groupSelect.addEventListener('change', (event) => {
    state.activeGroup = event.target.value;
    applyFilters();
    renderChannels();
  });
  els.showFavoritesBtn.addEventListener('click', () => {
    state.showFavoritesOnly = !state.showFavoritesOnly;
    els.showFavoritesBtn.textContent = state.showFavoritesOnly ? 'All Channels' : 'Favorites';
    applyFilters();
    renderChannels();
  });
  els.favoriteNowBtn.addEventListener('click', () => {
    if (state.current) toggleFavorite(state.current.id);
  });
  els.reloadStreamBtn.addEventListener('click', () => {
    if (state.current) playChannel(state.current.id, true);
  });
  els.openStreamBtn.addEventListener('click', () => {
    if (state.current?.url) window.open(state.current.url, '_blank', 'noopener,noreferrer');
  });
  els.wakeLockBtn.addEventListener('click', toggleWakeLock);
  els.themeBtn.addEventListener('click', toggleTheme);

  setupTabs();

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    state.deferredPrompt = event;
    els.installBtn.classList.remove('hidden');
  });
  els.installBtn.addEventListener('click', async () => {
    if (!state.deferredPrompt) return;
    state.deferredPrompt.prompt();
    await state.deferredPrompt.userChoice;
    state.deferredPrompt = null;
    els.installBtn.classList.add('hidden');
  });
}

function setupTabs() {
  const tabs = [
    { tab: els.urlTab, panel: els.urlPanel },
    { tab: els.pasteTab, panel: els.pastePanel },
    { tab: els.fileTab, panel: els.filePanel }
  ];

  tabs.forEach(({ tab, panel }) => {
    tab.addEventListener('click', () => {
      tabs.forEach(({ tab: otherTab, panel: otherPanel }) => {
        otherTab.classList.remove('active');
        otherTab.setAttribute('aria-selected', 'false');
        otherPanel.classList.add('hidden');
      });
      tab.classList.add('active');
      tab.setAttribute('aria-selected', 'true');
      panel.classList.remove('hidden');
    });
  });
}

function restoreState() {
  const savedTheme = localStorage.getItem(STORAGE_KEYS.theme);
  if (savedTheme === 'light') document.body.classList.add('light');

  const savedChannels = safeJson(localStorage.getItem(STORAGE_KEYS.channels), []);
  const savedFavorites = safeJson(localStorage.getItem(STORAGE_KEYS.favorites), []);
  const savedCurrentId = localStorage.getItem(STORAGE_KEYS.current);
  const savedUrl = localStorage.getItem(STORAGE_KEYS.sourceUrl) || '';

  state.channels = Array.isArray(savedChannels) ? savedChannels : [];
  state.favorites = new Set(Array.isArray(savedFavorites) ? savedFavorites : []);
  state.current = state.channels.find(channel => channel.id === savedCurrentId) || null;
  els.playlistUrl.value = savedUrl;
}

function safeJson(value, fallback) {
  try { return value ? JSON.parse(value) : fallback; }
  catch { return fallback; }
}

async function loadFromUrl() {
  const url = els.playlistUrl.value.trim();
  if (!url) {
    setStatus('Paste a valid M3U URL first.', 'bad');
    return;
  }

  try {
    new URL(url);
  } catch {
    setStatus('That does not look like a valid URL.', 'bad');
    return;
  }

  setStatus('Loading playlist URL...');
  els.loadUrlBtn.disabled = true;

  try {
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const text = await response.text();
    importPlaylistText(text, { sourceUrl: url });
  } catch (error) {
    setStatus(`Could not load URL. Browser CORS or the server may be blocking it. Paste the M3U text instead. Details: ${error.message}`, 'bad');
  } finally {
    els.loadUrlBtn.disabled = false;
  }
}

function loadFromPastedText() {
  const text = els.playlistText.value.trim();
  if (!text) {
    setStatus('Paste your M3U playlist text first.', 'bad');
    return;
  }
  importPlaylistText(text, { sourceUrl: '' });
}

async function loadFromFile(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    importPlaylistText(text, { sourceUrl: '' });
    setStatus(`Imported ${file.name}.`, 'good');
  } catch (error) {
    setStatus(`Could not read file: ${error.message}`, 'bad');
  }
}

function importPlaylistText(text, options = {}) {
  const channels = parseM3U(text);
  if (!channels.length) {
    setStatus('No playable channels found. Check that the text has stream URLs after #EXTINF lines.', 'bad');
    return;
  }

  state.channels = channels;
  state.filtered = channels;
  state.current = channels[0] || null;
  state.activeGroup = 'all';
  state.search = '';
  els.searchInput.value = '';
  els.groupSelect.value = 'all';
  const cleanM3u = buildM3U(channels);

  localStorage.setItem(STORAGE_KEYS.channels, JSON.stringify(channels));
  localStorage.setItem(STORAGE_KEYS.cleanM3u, cleanM3u);
  localStorage.setItem(STORAGE_KEYS.sourceUrl, options.sourceUrl || '');
  els.playlistUrl.value = options.sourceUrl || '';

  renderGroups();
  applyFilters();
  renderChannels();
  renderNowPlaying();
  setStatus(`Loaded ${channels.length} channel${channels.length === 1 ? '' : 's'}.`, 'good');
}

function parseM3U(input) {
  const text = input.replace(/^\uFEFF/, '').replace(/\r/g, '');
  const lines = text.split('\n').map(line => line.trim()).filter(Boolean);
  const channels = [];
  let pending = null;

  for (const line of lines) {
    if (line.startsWith('#EXTM3U')) continue;

    if (line.startsWith('#EXTINF')) {
      pending = parseExtinf(line);
      continue;
    }

    if (line.startsWith('#')) continue;

    if (isLikelyStreamUrl(line)) {
      const channel = pending || { name: `Channel ${channels.length + 1}`, attrs: {} };
      const url = line;
      const name = cleanChannelName(channel.name || channel.attrs['tvg-name'] || `Channel ${channels.length + 1}`);
      const group = cleanChannelName(channel.attrs['group-title'] || 'Ungrouped');
      const logo = channel.attrs['tvg-logo'] || '';
      const tvgId = channel.attrs['tvg-id'] || '';
      const tvgName = channel.attrs['tvg-name'] || name;
      const id = makeChannelId(name, url, channels.length);
      channels.push({ id, name, url, group, logo, tvgId, tvgName });
      pending = null;
    }
  }

  return dedupeChannels(channels);
}

function parseExtinf(line) {
  const commaIndex = line.indexOf(',');
  const meta = commaIndex >= 0 ? line.slice(0, commaIndex) : line;
  const rawName = commaIndex >= 0 ? line.slice(commaIndex + 1).trim() : '';
  const attrs = {};
  const attrPattern = /([\w-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"]+))/g;
  let match;
  while ((match = attrPattern.exec(meta)) !== null) {
    attrs[match[1]] = match[3] ?? match[4] ?? match[5] ?? '';
  }
  return { name: rawName || attrs['tvg-name'] || 'Unnamed Channel', attrs };
}

function isLikelyStreamUrl(line) {
  if (/^(https?|rtmp|rtsp):\/\//i.test(line)) return true;
  return line.startsWith('/');
}

function cleanChannelName(value) {
  return String(value || '')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim() || 'Unnamed';
}

function makeChannelId(name, url, index) {
  let hash = 0;
  const key = `${name}|${url}|${index}`;
  for (let i = 0; i < key.length; i += 1) {
    hash = ((hash << 5) - hash) + key.charCodeAt(i);
    hash |= 0;
  }
  return `ch_${Math.abs(hash)}_${index}`;
}

function dedupeChannels(channels) {
  const seen = new Set();
  return channels.filter(channel => {
    const key = `${channel.name}||${channel.url}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function buildM3U(channels) {
  const lines = ['#EXTM3U'];
  for (const channel of channels) {
    const attrs = [
      channel.tvgId ? `tvg-id="${escapeAttr(channel.tvgId)}"` : '',
      channel.tvgName ? `tvg-name="${escapeAttr(channel.tvgName)}"` : '',
      channel.logo ? `tvg-logo="${escapeAttr(channel.logo)}"` : '',
      channel.group ? `group-title="${escapeAttr(channel.group)}"` : ''
    ].filter(Boolean).join(' ');
    lines.push(`#EXTINF:-1 ${attrs},${channel.name}`.replace(' -1 ,', ' -1,'));
    lines.push(channel.url);
  }
  return `${lines.join('\n')}\n`;
}

function escapeAttr(value) {
  return String(value ?? '').replace(/"/g, '&quot;');
}

function applyFilters() {
  state.filtered = state.channels.filter(channel => {
    const matchesSearch = !state.search || channel.name.toLowerCase().includes(state.search) || channel.group.toLowerCase().includes(state.search);
    const matchesGroup = state.activeGroup === 'all' || channel.group === state.activeGroup;
    const matchesFavorite = !state.showFavoritesOnly || state.favorites.has(channel.id);
    return matchesSearch && matchesGroup && matchesFavorite;
  });
  els.channelCount.textContent = `${state.channels.length} channel${state.channels.length === 1 ? '' : 's'}`;
}

function renderGroups() {
  const groups = [...new Set(state.channels.map(channel => channel.group || 'Ungrouped'))].sort((a, b) => a.localeCompare(b));
  els.groupSelect.innerHTML = '<option value="all">All groups</option>';
  for (const group of groups) {
    const option = document.createElement('option');
    option.value = group;
    option.textContent = group;
    els.groupSelect.appendChild(option);
  }
}

function renderChannels() {
  els.channelsList.innerHTML = '';

  if (!state.filtered.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = state.channels.length ? 'No channels match your filters.' : 'Load an M3U playlist to see channels here.';
    els.channelsList.appendChild(empty);
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const channel of state.filtered) {
    const card = document.createElement('article');
    card.className = `channel-card${state.current?.id === channel.id ? ' active' : ''}`;
    card.setAttribute('role', 'listitem');
    card.tabIndex = 0;

    const logo = createLogo(channel);
    const details = document.createElement('div');
    const name = document.createElement('p');
    name.className = 'channel-name';
    name.textContent = channel.name;
    const group = document.createElement('p');
    group.className = 'channel-group';
    group.textContent = channel.group || 'Ungrouped';
    const url = document.createElement('p');
    url.className = 'channel-url';
    url.textContent = channel.url;
    details.append(name, group, url);

    const fav = document.createElement('button');
    fav.className = `favorite-btn${state.favorites.has(channel.id) ? ' is-favorite' : ''}`;
    fav.type = 'button';
    fav.textContent = state.favorites.has(channel.id) ? '★' : '☆';
    fav.title = 'Toggle favorite';
    fav.addEventListener('click', (event) => {
      event.stopPropagation();
      toggleFavorite(channel.id);
    });

    card.append(logo, details, fav);
    card.addEventListener('click', () => playChannel(channel.id));
    card.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        playChannel(channel.id);
      }
    });
    fragment.appendChild(card);
  }
  els.channelsList.appendChild(fragment);
}

function createLogo(channel) {
  if (channel.logo) {
    const img = document.createElement('img');
    img.className = 'logo';
    img.src = channel.logo;
    img.alt = '';
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    img.onerror = () => {
      const fallback = fallbackLogo(channel.name);
      img.replaceWith(fallback);
    };
    return img;
  }
  return fallbackLogo(channel.name);
}

function fallbackLogo(name) {
  const div = document.createElement('div');
  div.className = 'logo fallback';
  div.textContent = (name || '?').trim().slice(0, 1).toUpperCase();
  return div;
}

function playChannel(channelId, forceReload = false) {
  const channel = state.channels.find(item => item.id === channelId);
  if (!channel) return;

  state.current = channel;
  localStorage.setItem(STORAGE_KEYS.current, channel.id);
  renderNowPlaying();
  renderChannels();

  const video = els.video;
  els.videoOverlay.classList.add('hidden');

  if (state.hls) {
    state.hls.destroy();
    state.hls = null;
  }

  if (forceReload) {
    video.pause();
    video.removeAttribute('src');
    video.load();
  }

  const streamUrl = channel.url;
  const looksLikeHls = /\.m3u8(\?|$)/i.test(streamUrl) || streamUrl.includes('m3u8');

  if (looksLikeHls && window.Hls && window.Hls.isSupported()) {
    state.hls = new Hls({
      enableWorker: true,
      lowLatencyMode: true,
      backBufferLength: 90
    });
    state.hls.loadSource(streamUrl);
    state.hls.attachMedia(video);
    state.hls.on(Hls.Events.ERROR, (_event, data) => {
      if (data?.fatal) {
        setStatus(`Stream error: ${data.type || 'unknown'}. This can happen with CORS, codec, or provider blocking.`, 'bad');
        try { state.hls.destroy(); } catch {}
        state.hls = null;
      }
    });
    state.hls.on(Hls.Events.MANIFEST_PARSED, () => {
      video.play().catch(() => setStatus('Press play to start the stream.'));
    });
  } else {
    video.src = streamUrl;
    video.play().catch(() => setStatus('Press play to start the stream.'));
  }
}

function renderNowPlaying() {
  if (!state.current) {
    els.nowMeta.textContent = 'Choose a channel to start.';
    els.favoriteNowBtn.disabled = true;
    els.reloadStreamBtn.disabled = true;
    els.openStreamBtn.disabled = true;
    els.videoOverlay.classList.remove('hidden');
    return;
  }

  els.nowMeta.textContent = `${state.current.name} · ${state.current.group || 'Ungrouped'}`;
  els.favoriteNowBtn.disabled = false;
  els.reloadStreamBtn.disabled = false;
  els.openStreamBtn.disabled = false;
  els.favoriteNowBtn.textContent = state.favorites.has(state.current.id) ? '★ Favorited' : '☆ Favorite';
}

function toggleFavorite(channelId) {
  if (state.favorites.has(channelId)) state.favorites.delete(channelId);
  else state.favorites.add(channelId);

  localStorage.setItem(STORAGE_KEYS.favorites, JSON.stringify([...state.favorites]));
  applyFilters();
  renderChannels();
  renderNowPlaying();
}

function downloadCleanM3u() {
  const m3u = localStorage.getItem(STORAGE_KEYS.cleanM3u) || buildM3U(state.channels);
  if (!m3u || state.channels.length === 0) {
    setStatus('Load a playlist first.', 'bad');
    return;
  }
  const blob = new Blob([m3u], { type: 'audio/x-mpegurl;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'clean-playlist.m3u';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  setStatus('Downloaded clean-playlist.m3u.', 'good');
}

async function copyCleanM3u() {
  const m3u = localStorage.getItem(STORAGE_KEYS.cleanM3u) || buildM3U(state.channels);
  if (!m3u || state.channels.length === 0) {
    setStatus('Load a playlist first.', 'bad');
    return;
  }
  try {
    await navigator.clipboard.writeText(m3u);
    setStatus('Clean M3U copied to clipboard.', 'good');
  } catch {
    els.playlistText.value = m3u;
    els.pasteTab.click();
    setStatus('Clipboard was blocked, so I placed the clean M3U in the paste box.', 'bad');
  }
}

function clearPlaylist() {
  if (!confirm('Clear saved playlist, current channel, and source URL from this browser?')) return;
  state.channels = [];
  state.filtered = [];
  state.current = null;
  state.activeGroup = 'all';
  state.search = '';
  localStorage.removeItem(STORAGE_KEYS.channels);
  localStorage.removeItem(STORAGE_KEYS.cleanM3u);
  localStorage.removeItem(STORAGE_KEYS.sourceUrl);
  localStorage.removeItem(STORAGE_KEYS.current);
  els.playlistUrl.value = '';
  els.searchInput.value = '';
  if (state.hls) state.hls.destroy();
  state.hls = null;
  els.video.pause();
  els.video.removeAttribute('src');
  els.video.load();
  renderGroups();
  applyFilters();
  renderChannels();
  renderNowPlaying();
  setStatus('Playlist cleared. Favorites were kept.', 'good');
}

function setStatus(message, type = '') {
  els.status.textContent = message;
  els.status.className = `status ${type}`.trim();
}

async function toggleWakeLock() {
  if (!('wakeLock' in navigator)) {
    setStatus('Screen wake lock is not supported on this browser.', 'bad');
    return;
  }

  try {
    if (state.wakeLock) {
      await state.wakeLock.release();
      state.wakeLock = null;
      els.wakeLockBtn.textContent = 'Keep Screen Awake';
      setStatus('Screen wake lock released.');
    } else {
      state.wakeLock = await navigator.wakeLock.request('screen');
      els.wakeLockBtn.textContent = 'Screen Awake On';
      state.wakeLock.addEventListener('release', () => {
        state.wakeLock = null;
        els.wakeLockBtn.textContent = 'Keep Screen Awake';
      });
      setStatus('Screen will stay awake while the app remains open.', 'good');
    }
  } catch (error) {
    setStatus(`Could not keep screen awake: ${error.message}`, 'bad');
  }
}

function toggleTheme() {
  document.body.classList.toggle('light');
  const value = document.body.classList.contains('light') ? 'light' : 'dark';
  localStorage.setItem(STORAGE_KEYS.theme, value);
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    });
  }
}

init();
