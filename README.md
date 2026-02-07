# Auto Detective

Chrome extension that enhances used car listings on Autotrader and CarGurus with additional vehicle information typically missing from listings.

## Features

- **VIN Detection** — Automatically extracts VINs from listing pages (JSON-LD, DOM elements, page text)
- **NHTSA Decoding** — Decodes VINs using the free NHTSA vPIC API to get full vehicle specs
- **Tesla Analysis** — Identifies Autopilot hardware version (HW1–HW4) and FSD capability/status
- **Page Overlays** — Injects non-intrusive badges and expandable detail panels on listing pages
- **Manual VIN Lookup** — Popup UI for entering VINs manually when not visible on page
- **Smart Caching** — Caches decoded VIN data locally to minimize API calls (7-day TTL)

## Supported Sites

- Autotrader.com (full support)
- CarGurus.com (full support)
- Extensible architecture for adding more sites

## Installation

1. Clone or download this repository
2. Open Chrome and navigate to `chrome://extensions/`
3. Enable **Developer mode** (toggle in top-right)
4. Click **Load unpacked** and select the `Auto-Detective` folder
5. The extension icon appears in your toolbar

## Usage

### Automatic Detection
Navigate to a vehicle listing on Autotrader or CarGurus. If a VIN is visible on the page, the extension automatically:
1. Extracts the VIN
2. Decodes it via the NHTSA API
3. Displays badges and an expandable details panel

### Manual VIN Lookup
1. Click the Auto Detective icon in your Chrome toolbar
2. Enter a 17-character VIN in the input field
3. Click **Decode** to see full vehicle specs and Tesla analysis

### Settings
Access settings via the popup's Settings tab:
- Enable/disable page overlays
- Enable/disable Tesla-specific analysis
- Configure cache behavior

## Project Structure

```
Auto-Detective/
├── manifest.json                  # Chrome extension manifest (MV3)
├── icons/                         # Extension icons
├── styles/
│   ├── overlay.css                # Styles injected into listing pages
│   └── popup.css                  # Popup UI styles
└── src/
    ├── background/
    │   └── service-worker.js      # NHTSA API calls, message handling
    ├── content/
    │   ├── main.js                # Entry point: site detection, orchestration
    │   ├── overlay.js             # UI overlay injection system
    │   ├── adapters/
    │   │   ├── base.js            # Base adapter class
    │   │   ├── autotrader.js      # Autotrader.com adapter
    │   │   └── cargurus.js        # CarGurus.com adapter
    │   └── analyzers/
    │       ├── tesla.js           # Tesla HW version & FSD analysis
    │       └── registry.js        # Analyzer registry
    ├── popup/
    │   ├── popup.html             # Popup UI markup
    │   └── popup.js               # Popup logic
    └── utils/
        └── cache.js               # VIN data cache (chrome.storage.local)
```

## Adding a New Site Adapter

1. Create `src/content/adapters/yoursite.js` extending `SiteAdapter`
2. Implement: `matches()`, `isListingPage()`, `isSearchResultsPage()`, `extractVin()`, `extractVehicleInfo()`, `getOverlayAnchor()`
3. Add the script to `manifest.json` content_scripts
4. Register the adapter in `src/content/main.js`

## Adding a New Vehicle Analyzer

1. Create `src/content/analyzers/yourmake.js` with an `analyze(nhtsaData)` method
2. Add the script to `manifest.json` content_scripts (before `registry.js`)
3. Register it in `registry.js`

## API

Uses the [NHTSA vPIC API](https://vpic.nhtsa.dot.gov/api/) — free, no API key required.
