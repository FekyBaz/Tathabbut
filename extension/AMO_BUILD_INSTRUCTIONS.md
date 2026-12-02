# Building Tathabbut for Firefox (AMO Reviewer Instructions)

## Prerequisites
- **Node.js:** v20.x or v22.x (tested on Node v22.22.0)
- **npm:** v10.x

## Exact Build Steps
From inside the `extension/` directory:

```bash
npm ci
npm run build:firefox
```

## Output
The compiled Firefox MV3 extension is written to `extension/dist-firefox/`, with:
- `manifest.json` using `background.scripts: ["background.js"]` and `browser_specific_settings` for `gecko` and `gecko_android`.
- `content.js`, `content.css`, `popup.html`, `popup.js`, `background.js`, `chunks/`, and `icons/`.
