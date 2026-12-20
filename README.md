# Chess Master — Master Upgrade

This is an integration upgrade to the existing React + Vite + Firebase project. Existing authentication, profiles, Firestore match recording, leveling, local two-player mode, and online room flow are retained.

## Included

- Stockfish 19 Lite single-threaded engine in a dedicated Web Worker for bot matches. Difficulty maps to Stockfish Skill Level 1, 5, and 15.
- 3-minute, 5-minute, 10-minute, and unlimited controls for local and Stockfish matches.
- Separate active-player clocks, timeout result handling, and result recording through the existing `onGameEnd` pathway.
- HTML audio event engine for move, capture, check, win, loss, and draw sounds.
- Last-move SVG arrow and square highlights, colored gold for White's move and blue for Black's move.
- Vite PWA configuration, generated manifest/service worker, and PNG app icons for Android/iOS installation.

## Install and run (Windows PowerShell or CMD)

1. Open a terminal in this project folder.
2. Install/synchronize dependencies and copy the Stockfish engine assets into `public/stockfish`:

   ```bash
   npm install
   ```

   The project's `postinstall` script copies the two Stockfish files from the installed `stockfish@19.0.1` package. If you prefer explicit commands, use:

   ```bash
   npm install stockfish@19.0.1
   npm install -D vite-plugin-pwa workbox-window
   npm install
   ```

3. Start the development server:

   ```bash
   npm run dev
   ```

4. Create a production build (the PWA manifest and service worker are generated during build):

   ```bash
   npm run build
   npm run preview
   ```

## Add sound effects

Place your own licensed MP3 files in `public/sounds/` using these names:

- `move.mp3`
- `capture.mp3`
- `check.mp3`
- `win.mp3`
- `lose.mp3`
- `draw.mp3`

Alternatively, edit `DEFAULT_SOUNDS` in `src/AudioPlayer.jsx` to use your HTTPS URLs. Browser audio can be blocked until the user interacts with the page.

## Stockfish assets

The bot worker expects these files at these exact paths:

- `public/stockfish/stockfish-19-lite-single.js`
- `public/stockfish/stockfish-19-lite-single.wasm`

Do not rename the files. The engine is single-threaded so it does not require cross-origin isolation headers. It runs in a worker, not on React's main thread.

## PWA icons and installation

The app icon files are `public/icons/chess-master-192.png` and `public/icons/chess-master-512.png`. `vite-plugin-pwa` generates the web manifest and service worker during production builds. Deploy the app over HTTPS for installation. On iOS, use Safari's Share menu → Add to Home Screen; on Android, use the browser's Install app / Add to Home Screen option.

The service worker caches the app shell and built assets, but Firebase authentication and online multiplayer still need an internet connection. The clocks in this upgrade are active in local and Stockfish matches; online room clocks are intentionally not enabled until a server-authoritative, transaction-based timeout flow is added to Firestore.

## Validation note

The updated JSX was parsed and ESLint-checked in this workspace. A full Vite production build could not be completed here because the available preinstalled Vite/Rolldown native optional binding is missing and package installation timed out. Run `npm install` followed by `npm run build` on your development machine to install the required platform packages and verify the generated PWA bundle.
