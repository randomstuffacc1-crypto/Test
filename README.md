# Clean M3U IPTV Player

A private, ad-free, static IPTV web player for M3U playlists you are authorized to use.

## Features

- Load an M3U playlist URL
- Paste raw M3U playlist text and automatically convert it into a clean M3U playlist
- Import local `.m3u`, `.m3u8`, or `.txt` playlist files
- Search channels
- Filter by `group-title`
- Favorite channels
- Download or copy a cleaned M3U playlist
- HLS playback with hls.js when supported
- PWA support for "Add to Home Screen"
- No ads, no subscription gate, no tracking backend

## Important browser limitation

Some M3U URLs and streams will not load in a browser because of CORS restrictions from the IPTV provider. This is not a bug in the app. If URL loading fails, paste the M3U playlist text into the Paste Text tab.

Some streams may still fail if the stream server blocks browser playback, uses unsupported codecs, or uses DRM.

## How to put this on GitHub Pages

1. Create a new GitHub repository, for example: `clean-m3u-iptv-player`.
2. Upload these files to the repository root:
   - `index.html`
   - `styles.css`
   - `app.js`
   - `manifest.json`
   - `sw.js`
   - `README.md`
3. In GitHub, go to **Settings → Pages**.
4. Under **Build and deployment**, choose:
   - Source: **Deploy from a branch**
   - Branch: **main**
   - Folder: **/root**
5. Save.
6. GitHub will publish the app at a URL similar to:
   `https://YOUR-USERNAME.github.io/clean-m3u-iptv-player/`

## How to use

### M3U URL

Paste an M3U URL into the M3U URL tab and press **Load**.

### Pasted M3U text

Paste text like this into the Paste Text tab:

```m3u
#EXTM3U
#EXTINF:-1 tvg-logo="https://example.com/logo.png" group-title="News",Example News
https://example.com/live/news.m3u8
#EXTINF:-1 group-title="Sports",Example Sports
https://example.com/live/sports.m3u8
```

Then press **Convert & Load Channels**.

### Download cleaned playlist

After importing, press **Download Clean M3U** to save a normalized playlist as `clean-playlist.m3u`.

## Privacy

All playlist data is stored in your browser's localStorage. There is no backend in this version.

## Legal note

Use this only with streams and playlists that you are authorized to access. This project does not bypass authorization, DRM, paywalls, or provider restrictions.
