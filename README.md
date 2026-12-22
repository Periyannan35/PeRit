# PeRit - Perfect Ritardando

PeRit is a browser-based personal audio studio for enhancing, visualizing, and exporting local music. It processes audio entirely in the browser and does not upload user tracks to a server.

## Features

- Local MP3, WAV, FLAC, OGG, AAC, and other browser-supported audio playback
- Real-time equalizer with earphone, bass boost, vocal clarity, flat, and custom controls
- Audio enhancement processing, reverb, stereo width, compression, limiting, and high-pass filtering
- Frequency bars, waveform, circular spectrum, and liquid visualizer modes
- Dark, Light, and Universe themes
- Music-reactive stars and visual motion
- Drag-and-drop playlist support
- Shuffle, repeat, seek, volume, playback speed, and keyboard shortcuts
- Original-versus-enhanced A/B comparison
- Offline processing and 16-bit WAV export
- Responsive desktop and mobile layouts
- Progressive Web App support

## Project Structure

```text
landing.html               Marketing and landing page
studio/index.html          Audio studio application
studio/app.js              Application controller and UI state
studio/audio-engine.js     Web Audio processing and WAV export
studio/visualizer.js       2D visualizer modes
studio/scene.js            WebGL liquid visualizer
studio/style.css           Application themes and layout
studio/manifest.webmanifest PWA manifest
studio/sw.js               Service worker
```

## Run Locally

Open `landing.html` directly for the landing page.

For the studio, serve the workspace with a local HTTP server:

```powershell
python -m http.server 8080
```

Then open:

```text
http://localhost:8080/studio/index.html
```

A local HTTP server is recommended because service workers and browser modules behave more consistently over HTTP than from `file://` URLs.

## Browser Support

PeRit uses Web Audio, Canvas, and optional WebGL APIs. Visualization features adapt to browser support and device performance. Offline PWA support requires HTTPS or localhost.

## Privacy

Audio files are decoded and processed locally in the browser. PeRit does not send uploaded tracks to a backend.

## License

No license file is currently included. All rights remain with the repository owner until a license is added.
