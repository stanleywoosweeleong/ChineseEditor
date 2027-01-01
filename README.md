# 墨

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
- Fonts come first in 設定: 加入字型 takes TTF, OTF, WOFF and WOFF2 files (several at once, up to 40 MB each), and on a computer font files can also be dropped anywhere on the window. ZIP archives must be unpacked first. Fonts are listed by their own Chinese name where the file has one (WOFF2 keeps its file name), and the same font added twice is kept once.
- Six calligraphy fonts are built in (顏真卿, 歐陽詢, 柳公權, 趙孟頫, 王羲之, 蘇軾), version 2.9 from the Chinesemasterfonts repository, 24.6 MB in all. See "Built-in master fonts".
- Writing happens straight on the paper, in the chosen font and ink. Characters that an imported font lacks come from the bundled Noto Serif on every device.
- Imported font bytes remain in IndexedDB across browser sessions. Draft and settings use localStorage. Storage is per browser and origin; clearing site data removes it. The app requests persistent storage, but the browser decides whether to grant it.
- 生宣 / 熟宣 inspired procedural textures; four ink colors.
- A4 (2480 × 3508) and Letter (2550 × 3300) PNGs suitable for printing at 300 ppi. Select the corresponding paper dimensions when printing; browser-generated PNG metadata does not enforce print sizing.
- Each paragraph is aligned left, center or right (top, middle or bottom in vertical writing) with the three buttons under the paper.
- The screen and the export use the same layout, so line breaks always match. Exports are blocked when text exceeds the single page; the part that does not fit shows in red beside the paper.
- 匯出 shows the finished PNG itself before it is downloaded or shared; the window keeps its size while the picture is made.
- One button sends the PNG through the system share window, on computers and phones alike; WhatsApp is among the choices and receives the picture itself. Computer browsers that cannot share files get 複製到 WhatsApp in its place: no link can carry a picture into WhatsApp, so it copies the PNG and offers a link to open WhatsApp (or WhatsApp Web) and paste it. Otherwise download and attach manually. No automatic sending or WhatsApp account integration.
- On iPhone and iPad that is the only button, 儲存或分享圖片: the share window there also saves to Photos, and a download would leave the app for a page with the file on it.
- 分享軟件 at the end of 設定 opens the share box for the app itself: QR code, Woo Brothers link, address, WhatsApp, copy and the system share menu. A shared link shows a preview picture in WhatsApp.
- One view, multiple saved pages, and autosave. No server database or analytics.

## Limits

Each saved page has its own title, text and formatting. Each page exports as a single image with character-based Chinese line wrapping. It does not implement full professional Chinese typesetting rules, multi-page pagination, or contextual shaping for complex scripts. Paper effects are visual textures, not a physical ink absorption simulation. The installed app works offline after its initial cache completes.

## Verification

`npm test` runs Playwright checks for persistence, font import/removal, orientation, image dimensions, overflow, mobile sizing, and native-share file payload. The test configuration uses `/usr/bin/chromium`; adjust executablePath for another system. Actual WhatsApp delivery must be tested on a device with WhatsApp installed.

## GitHub Pages

The editable source is in `app/`. Run `npm run publish:prepare` and commit the updated root `index.html` and `assets/` when publishing. These generated files support the existing main-branch Pages setup. Pushes also build and deploy through `.github/workflows/pages.yml`. Vite uses the `/ChineseEditor/` base path. The public app is at https://stanleywoosweeleong.github.io/ChineseEditor/. Run the development server on port 3000 and open `/ChineseEditor/` locally.

## Layout

One header row holds 頁面 and ＋ on the left, 設定 and 匯出 on the right. Below it is the paper, and under the paper one bar with the three alignment buttons and the direction button, which shows the direction in use (直書 or 橫書) and changes it with a tap. Changing direction keeps the text, the caret and each paragraph's alignment. 設定 shows the paper while it is open, so each change is visible at once: a side panel on computers and in landscape, a sheet from the bottom on an upright phone. Panels close with ×, Escape or a tap outside. On a computer the caret then returns to the writing; on a phone the keyboard stays away.

On computers and tablets the whole page is shown as a sheet. On a phone there is no sheet: everything between header and bar is the chosen paper, edge to edge, and the page's own margins, which the exported picture keeps, shrink to 14 px. Lines break exactly as in the exported picture, because the page is scaled so that its text area fills the screen's width. Writing keeps its size when the keyboard opens, unless it would be under 15 px; then it is enlarged and follows the caret. A faint line marks the page's end once there is writing past it. A touch screen has one row, at the top, and no bar under the paper: 頁面, ＋, alignment, direction, 設定, 匯出. The alignment is one button there: it shows the alignment in use and a tap changes to the next. Nothing in the row moves when the keyboard opens or closes. `?keyboard=380` in the address shows that layout on a computer, with 380 px left above a pretended keyboard. The height is `100dvh`; `app/viewport.js` measures only what the keyboard covers, and never uses `visualViewport.scale`, which is not 1 on an iPhone with a page zoom. The grey bar above the iPhone keyboard belongs to iOS and cannot be removed by a web app.

Opening: `app/last-page.js` keeps a picture of the page as last drawn in its own cache on the device, with a fingerprint of everything it was drawn from. The next opening shows it at once if the page still matches, and replaces it when the font is ready. Any change is drawn live at once. The font, then the service worker, the release check and the saving of other fonts start only after the first frame. `?timing` in the address lists the opening times over the page; nothing is sent.

### Writing on the paper

`app/text-layout.js` lays the page out once: lines, positions, overflow. The canvas, the caret, the selection and the exported PNG all follow that layout. `app/editor.js` places an invisible textarea over the paper; it takes typing, input methods, clipboard and undo, and lies over the drawn text so that input-method windows and a phone's selection handles appear in the right place. The caret is a thin, steady line that never blinks. Arrow keys, Home and End follow the writing direction. A textarea has one alignment for all its text, so it takes that of the paragraph being written. `app/align.js` keeps each paragraph's alignment in place while text is edited; it is saved as `aligns` with the page, and pages without it are aligned as before. Messages about a full page or failed saving appear under the header only when needed.

Controls are at least 44 px tall and text is 17 px or larger. Tests cover narrow screens, tablet layout, rotation with Settings open, dismissal and focus restoration, fonts, drafts and export dimensions.

## Share box

Follows the Woo Brothers share-box standard of the sibling apps (checked by `tests/share-box-test.js` in the WoodVinegar repository, which needs 設定 and then 分享軟件 opened first): QR code, scan hint, 更多軟件 with the Woo Brothers link, address, 用 WhatsApp 分享, 複製連結, 更多選項. Its markup, the QR code included, is in `app/index.html` and is moved into the 設定 panel when the app starts, where it takes over the panel until the back chevron or Escape returns to 設定, so the link is in the page before any script runs and everything but sending works offline. If the app's address changes, replace it there, in the Open Graph tags and in the QR code. The link preview is `app/public/icons/inkstone-preview.jpg` (1200 × 630): 李白's 靜夜思 in the built-in 顏真卿書體 on the app's 生宣 paper.

## Built-in master fonts

`app/public/masters/` holds the complete WOFF2 files and `app/master-list.js` lists them with their sizes, hashes and a tiny sample of each name for the font list. They are not part of the service worker's release cache. Once the app is ready offline, `app/masters.js` saves them one at a time in their own cache (`inkstone-master-fonts-v1`), so opening, writing and later updates never wait for them. Interrupted downloads continue on reconnection or the next launch, devices that ask to save data fetch a font only when it is chosen, and Settings says the app works offline only once they are all saved. Until a chosen font arrives, the page shows in Noto Serif and says so; export waits for the right font.

The six fonts hold Traditional characters, so with them Simplified writing is shown and exported in Traditional (`app/traditional.js`). Only the drawing changes: the text, and what is copied out of the app, stays as typed, and another font shows it as typed again. Conversion goes by phrase, one character to one; a word still being composed is left alone. A paragraph already in Traditional keeps its 后, 里, 干 and the like. Where the choice is wrong, deleting the character and typing it again keeps it as typed (`kept` in the page). The table, `app/public/traditional/`, comes from OpenCC (`licenses/opencc.txt`), is part of the offline release and is read only when such a font is used. `scripts/build-traditional-table.py` builds it and picks the form of each character that the fonts have; when it makes a new file, put its name in `app/traditional.js` and remove the old file.

A copy someone added by hand that is byte-for-byte the same gives way to the built-in font once that one is saved; pages keep their font id and `inkstone-font-aliases` points it to the built-in font. Other versions stay, marked 自行加入. To update the fonts, replace the files and the list together. The sources and credits are in `licenses/six-master-fonts/`.

## Size 字級 and thickness 粗細

Sizes run from 18 to 600, where one character fills the paper; the slider's steps are each about a twentieth of the size. A saved size between two steps stays as it is until the slider is moved. 粗細 runs from 0, the font's own thickness, to 10. Every font here comes in one thickness, so the strokes are drawn with an edge in the ink's color, up to 3% of the size wide; much more would fill in characters such as 愛 and 靈. It changes neither spacing nor line breaks, and the screen, the export and the picture kept for the next opening all use it.

## An iPhone with a separate keyboard

iOS floats the choices for the word being typed under that word, on glass, and in dark mode they are white, whatever the page's `color-scheme`. `app/choices.js` shows a dark strip behind them while a word is being typed, only on iPhone and iPad, in dark mode, with no keyboard on the screen. Where iOS puts the choices follows from the lines of the invisible textarea; the heights were measured on an iPhone screenshot. In 直書, and when iOS puts them above the line, the place is an assumption. The strip is never part of the picture. How to take it out again is at the top of the file.

## Character spacing 字距

Settings includes a character-spacing adjustment from −0.10 to +1.00 em, with a reset to zero. Horizontal and vertical values are saved separately, independent of line/column spacing. Horizontal text is shaped as complete lines with the selected font; zero preserves its natural kerning. Current browsers apply additional spacing with Canvas letterSpacing, and wrapping measures the same font and spacing used for drawing. Older browsers without Canvas letterSpacing use measured grapheme positions when spacing is nonzero; zero still uses whole shaped lines.

Vertical Chinese uses upright em cells because Canvas does not expose OpenType vertical advances. For imported fonts, which often have no vertical punctuation, brackets, dashes and ellipses are the font's own marks turned a quarter, and low-left commas and stops move to the upper right. Zero means one em between character centers; this is not native vertical-metric kerning. Existing drafts migrate to +0.28 em vertically to preserve the previous 1.28-em rhythm. New drafts start at zero. Fonts with unusual ink overhangs or missing characters can still require adjustment. The screen and the export share the same layout and wait for the font to load.


## Installable app and offline mode

- Dedicated Inkstone icon: SVG source, 192/512 px app icons, a maskable icon, 180 px Apple touch icon and 32 px favicon. Regenerate with `npm run icons` (Chromium required).
- Stable manifest ID: `/ChineseEditor/inkstone`. Scope: `/ChineseEditor/`. Launch URL: `/ChineseEditor/?source=pwa`. This identity is separate from ChineseBible and should remain unchanged across releases.
- `npm run build` creates a content-versioned service worker and precaches the shell, icons and all bundled font subsets (about 12 MB). Offline readiness appears in Settings only after installation. First use needs internet; clearing browser site data removes offline files, drafts and imported fonts.
- Updates install quietly as a complete release and never reload the page in front of anyone. Once the app is out of sight the new release takes over, without a reload, unless Chinese input is unfinished or saving fails, and the next opening uses it. A computer window left open reloads by itself after five minutes out of sight, if no panel is open and everything is saved. Checks run every five minutes while visible, and on visibility restoration and reconnection. Background/suspended browsers may delay checks; network access is required to download updates. Font files that have not changed are taken from the release already on the device, so an update downloads only what is new. While a newer release downloads, waits or fails, 設定 goes on saying 可離線使用, because the saved one still works offline; 正在準備 is only for a first save. The previous cache is retained for older tabs; cleanup only touches Inkstone's namespaced caches.
- Install using the browser menu where supported. On iPhone, use Safari's Share → Add to Home Screen. Browser install UI varies. Sending a WhatsApp message still requires connectivity.
- Both the workflow artifact and branch-based Pages output include the manifest, worker and icons. `npm run publish:prepare` refreshes the committed published files.

## Interface language and readability

The interface and installation name use Traditional Chinese (`zh-Hant`). Controls, accessibility labels, sharing messages and offline/update status are localized. Technical file-format identifiers and the A4 designation remain where necessary; user writing, custom titles and imported font filenames are not translated. The two legacy built-in English document titles migrate to Chinese. The manifest ID and storage keys remain stable.

UI labels use dark colors and medium/semibold system fonts, and representative labels are tested against a 4.5:1 contrast minimum. Artwork still uses the selected custom font and ink settings.


## Saved pages

頁面 in the header opens the saved-page list. ＋ (新增一頁) first saves the current page and then creates a blank one; it never clears an existing page. The title of the open page is edited at the top of this panel and names the exported file. Each page stores its title, text, alignment and typography/paper settings in `inkstone-pages-v1`. The legacy single draft migrates into the first page, while the old `inkstone-draft` snapshot remains for compatibility. Deletion requires confirmation and at least one page remains. Storage failures block page creation/switching and automatic reload so unsaved text remains on screen. Pages are local to this browser; clearing site data removes them. Multiple saved pages are separate works, not automatic pagination of a long work.
