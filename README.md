# Inkstone 墨石

A minimalist Chinese writing editor built with Vite and browser APIs.

## Run

```sh
npm ci
npm run dev -- --host 0.0.0.0 --port 3000 --strictPort
```

Build with `npm run build`. Serve `dist/` over HTTPS for native file sharing.

## Features

- Vertical columns advance right to left; horizontal writing advances left to right.
- Noto Serif and Noto Sans Chinese fonts bundled locally through Fontsource.
- Import individual TTF, OTF, WOFF and WOFF2 font files (multiple files at once, up to 40 MB each). ZIP archives are not supported.
- Imported font bytes remain in IndexedDB across browser sessions. Draft and settings use localStorage. Storage is per browser and origin; clearing site data removes it. The app requests persistent storage, but the browser decides whether to grant it.
- 生宣 / 熟宣 inspired procedural textures; four ink colors.
- A4 (2480 × 3508) and Letter (2550 × 3300) PNGs suitable for printing at 300 ppi. Select the corresponding paper dimensions when printing; browser-generated PNG metadata does not enforce print sizing.
- Preview and export use the same canvas renderer. Exports are blocked when text exceeds the single page.
- Web Share API sends the PNG through the device share sheet. Choose WhatsApp where installed and available. Otherwise download and attach manually. No automatic sending or WhatsApp account integration.
- Responsive layout, focus mode, and draft autosave. No server database or analytics.

## Limits

This is a single-page editor with character-based Chinese line wrapping. It does not implement full professional Chinese typesetting rules, multi-page pagination, or contextual shaping for complex scripts. Paper effects are visual textures, not a physical ink absorption simulation. Built-in fonts are bundled, but the app is not an offline PWA.

## Verification

`npm test` runs Playwright checks for persistence, font import/removal, orientation, image dimensions, overflow, mobile sizing, and native-share file payload. The test configuration uses `/usr/bin/chromium`; adjust executablePath for another system. Actual WhatsApp delivery must be tested on a device with WhatsApp installed.

## GitHub Pages

The editable source is in `app/`. Run `npm run publish:prepare` and commit the updated root `index.html` and `assets/` when publishing. These generated files support the existing main-branch Pages setup. Pushes also build and deploy through `.github/workflows/pages.yml`. Vite uses the `/ChineseEditor/` base path. The public app is at https://stanleywoosweeleong.github.io/ChineseEditor/. Run the development server on port 3000 and open `/ChineseEditor/` locally.

## Mobile layout

Below 768 px, Write / Preview / Style navigation keeps the editor close at hand without scrolling past the paper. These views share the same draft and controls. Form fields use readable sizes, interactive controls have at least 44 px touch targets, and export dialogs fit the available viewport. Wider screens retain the side-by-side editor. `tests/mobile.spec.js` covers phone widths, tablet layout, rotation, draft retention, and export dimensions.
