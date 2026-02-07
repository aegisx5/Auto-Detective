/**
 * Main content script entry point for Auto Detective.
 * Coordinates site detection, VIN extraction, API decoding, and overlay injection.
 */
(() => {
  const ADAPTERS = [
    new AutotraderAdapter(),
    new CarGurusAdapter()
  ];

  let currentAdapter = null;

  /**
   * Detect which site adapter matches the current page.
   */
  function detectSite() {
    const url = window.location.href;
    for (const adapter of ADAPTERS) {
      if (adapter.matches(url)) {
        return adapter;
      }
    }
    return null;
  }

  /**
   * Send a message to the background service worker to decode a VIN.
   */
  function decodeVin(vin) {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage({ type: 'DECODE_VIN', vin }, (response) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        if (response && response.success) {
          resolve(response.data);
        } else {
          reject(new Error(response?.error || 'Unknown decode error'));
        }
      });
    });
  }

  /**
   * Process a single listing: extract VIN, decode, analyze, overlay.
   */
  async function processListing(vin, vehicleInfo, anchor) {
    if (!vin && !vehicleInfo) {
      return;
    }

    // If no VIN but we know it's a Tesla, we can show limited info
    if (!vin) {
      if (vehicleInfo && /tesla/i.test(vehicleInfo.make)) {
        Overlay.showError(anchor, 'VIN not found on page. Use the popup to enter VIN manually for full Tesla analysis.');
      }
      return;
    }

    // Check cache first
    let nhtsaData = await VinCache.get(vin);
    let fromCache = !!nhtsaData;

    if (!nhtsaData) {
      const loader = Overlay.showLoading(anchor);
      try {
        nhtsaData = await decodeVin(vin);
        // Cache the result
        await VinCache.set(vin, nhtsaData);
      } catch (err) {
        if (loader) loader.remove();
        Overlay.showError(anchor, `Failed to decode VIN: ${err.message}`);
        return;
      }
      if (loader) loader.remove();
    }

    // Run make-specific analysis
    const makeAnalysis = AnalyzerRegistry.analyze(nhtsaData);

    // Inject overlay
    Overlay.inject(anchor, nhtsaData, makeAnalysis);
  }

  /**
   * Process a listing detail page.
   */
  async function processDetailPage(adapter) {
    const vin = adapter.extractVin();
    const vehicleInfo = adapter.extractVehicleInfo();
    const anchor = adapter.getOverlayAnchor();

    await processListing(vin, vehicleInfo, anchor);
  }

  /**
   * Process a search results page with multiple listings.
   */
  async function processSearchResults(adapter) {
    const cards = adapter.getListingCards();
    // Process cards in parallel but with a concurrency limit
    const BATCH_SIZE = 5;
    for (let i = 0; i < cards.length; i += BATCH_SIZE) {
      const batch = cards.slice(i, i + BATCH_SIZE);
      await Promise.allSettled(
        batch.map(card => {
          const { vin, info, anchor } = adapter.extractFromCard(card);
          return processListing(vin, info, anchor);
        })
      );
    }
  }

  /**
   * Main initialization.
   */
  async function init() {
    // Check if extension is enabled
    const settings = await new Promise(resolve => {
      chrome.storage.local.get('settings', (result) => {
        resolve(result.settings || { enableOverlays: true });
      });
    });

    if (!settings.enableOverlays) return;

    currentAdapter = detectSite();
    if (!currentAdapter) return;

    console.log(`[Auto Detective] Detected site: ${currentAdapter.name}`);

    // Remove any existing overlays (in case of SPA navigation)
    Overlay.removeAll();

    if (currentAdapter.isListingPage()) {
      console.log('[Auto Detective] Processing listing detail page');
      await processDetailPage(currentAdapter);
    } else if (currentAdapter.isSearchResultsPage()) {
      console.log('[Auto Detective] Processing search results page');
      await processSearchResults(currentAdapter);
    }
  }

  // Listen for messages from popup (e.g., GET_VIN query)
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'GET_VIN') {
      const adapter = currentAdapter || detectSite();
      const vin = adapter ? adapter.extractVin() : null;
      sendResponse({ vin: vin || null });
    }
    return false;
  });

  // Run on page load
  init().catch(err => {
    console.error('[Auto Detective] Initialization error:', err);
  });

  // Observe for SPA-style navigation (URL changes without full page reload)
  let lastUrl = window.location.href;
  const observer = new MutationObserver(() => {
    if (window.location.href !== lastUrl) {
      lastUrl = window.location.href;
      // Small delay to let the new page content render
      setTimeout(() => {
        init().catch(err => {
          console.error('[Auto Detective] Navigation re-init error:', err);
        });
      }, 1500);
    }
  });

  observer.observe(document.body, { childList: true, subtree: true });
})();
