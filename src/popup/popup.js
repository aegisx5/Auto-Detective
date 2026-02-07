/**
 * Popup script for Auto Detective.
 * Handles manual VIN lookup, page status display, and settings management.
 */
document.addEventListener('DOMContentLoaded', () => {
  // Tab navigation
  const tabs = document.querySelectorAll('.popup-tab');
  const panels = document.querySelectorAll('.popup-panel');

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      tabs.forEach(t => t.classList.remove('active'));
      panels.forEach(p => p.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById(`panel-${tab.dataset.tab}`).classList.add('active');
    });
  });

  // VIN Lookup
  const vinInput = document.getElementById('vin-input');
  const decodeBtn = document.getElementById('vin-decode-btn');
  const vinError = document.getElementById('vin-error');
  const vinResults = document.getElementById('vin-results');
  const vinLoading = document.getElementById('vin-loading');

  function isValidVin(vin) {
    return /^[A-HJ-NPR-Z0-9]{17}$/i.test(vin.replace(/[\s-]/g, ''));
  }

  decodeBtn.addEventListener('click', () => decodeVin());
  vinInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') decodeVin();
  });

  // Auto-uppercase VIN input
  vinInput.addEventListener('input', () => {
    vinInput.value = vinInput.value.toUpperCase().replace(/[^A-HJ-NPR-Z0-9]/gi, '');
  });

  async function decodeVin() {
    const vin = vinInput.value.replace(/[\s-]/g, '').toUpperCase();

    // Validate
    vinError.style.display = 'none';
    vinResults.style.display = 'none';

    if (!vin) {
      showError('Please enter a VIN.');
      return;
    }
    if (!isValidVin(vin)) {
      showError('Invalid VIN. Must be 17 characters (letters A-H, J-N, P, R-Z and digits 0-9).');
      return;
    }

    // Show loading
    vinLoading.style.display = 'flex';
    decodeBtn.disabled = true;

    try {
      const response = await new Promise((resolve, reject) => {
        chrome.runtime.sendMessage({ type: 'DECODE_VIN', vin }, (resp) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
            return;
          }
          if (resp && resp.success) resolve(resp.data);
          else reject(new Error(resp?.error || 'Decode failed'));
        });
      });

      displayResults(response, vin);
    } catch (err) {
      showError(`Decode failed: ${err.message}`);
    } finally {
      vinLoading.style.display = 'none';
      decodeBtn.disabled = false;
    }
  }

  function showError(msg) {
    vinError.textContent = msg;
    vinError.style.display = 'block';
  }

  function displayResults(data, vin) {
    // Vehicle info table
    const vehicleTable = document.getElementById('vehicle-table');
    vehicleTable.innerHTML = '';
    const v = data.vehicle;
    const vehicleRows = [
      ['VIN', v.vin || vin],
      ['Year', v.year],
      ['Make', v.make],
      ['Model', v.model],
      ['Trim', v.trim],
      ['Body', v.bodyClass],
      ['Drive Type', v.driveType],
      ['Fuel', v.fuelType],
      ['Engine', v.engineCylinders ? `${v.engineCylinders} cyl, ${v.engineDisplacement}L` : v.electrificationLevel || ''],
      ['Horsepower', v.engineHP ? `${v.engineHP} HP` : ''],
      ['Transmission', v.transmission],
      ['Origin', v.plantCity ? `${v.plantCity}, ${v.plantState || v.plantCountry}` : v.plantCountry || '']
    ];

    if (v.batteryKWh) vehicleRows.push(['Battery', `${v.batteryKWh} kWh`]);
    if (v.evDriveUnit) vehicleRows.push(['EV Drive', v.evDriveUnit]);

    for (const [label, value] of vehicleRows) {
      if (!value) continue;
      const tr = document.createElement('tr');
      tr.innerHTML = `<td class="label">${label}</td><td class="value">${escapeHtml(value)}</td>`;
      vehicleTable.appendChild(tr);
    }

    // Tesla analysis
    const teslaSection = document.getElementById('tesla-info');
    teslaSection.style.display = 'none';

    // Inline Tesla analysis for popup (since TeslaAnalyzer isn't loaded in popup context)
    if (isTeslaVin(vin) || /tesla/i.test(v.make)) {
      teslaSection.style.display = 'block';
      displayTeslaAnalysis(vin, v.year);
    }

    // Safety features
    const safetyTable = document.getElementById('safety-table');
    safetyTable.innerHTML = '';
    const s = data.safety;
    const safetyRows = [
      ['ABS', s.abs],
      ['Front Airbags', s.airbagFront],
      ['Side Airbags', s.airbagSide],
      ['ESC', s.esc],
      ['Blind Spot Monitor', s.blindSpotMon],
      ['Forward Collision Warning', s.forwardCollisionWarning],
      ['Lane Departure Warning', s.laneDepartureWarning],
      ['Auto Emergency Braking', s.autoEmergencyBraking],
      ['Adaptive Cruise', s.adaptiveCruise],
      ['Rear Camera', s.rearVisibility],
      ['TPMS', s.tpms]
    ];

    for (const [label, value] of safetyRows) {
      if (!value) continue;
      const tr = document.createElement('tr');
      tr.innerHTML = `<td class="label">${label}</td><td class="value">${escapeHtml(value)}</td>`;
      safetyTable.appendChild(tr);
    }

    vinResults.style.display = 'block';
  }

  // Lightweight Tesla checks for popup context
  const TESLA_WMIS = ['5YJ', '7SA', 'XP7', '7G2', 'LRW', 'SFZ'];

  function isTeslaVin(vin) {
    if (!vin || vin.length < 3) return false;
    return TESLA_WMIS.includes(vin.substring(0, 3).toUpperCase());
  }

  function displayTeslaAnalysis(vin, modelYear) {
    const year = parseInt(modelYear);
    const teslaTable = document.getElementById('tesla-table');
    teslaTable.innerHTML = '';
    const fsdBox = document.getElementById('fsd-status-box');
    fsdBox.innerHTML = '';

    // Model from VIN position 4
    const modelCodes = { 'S': 'Model S', 'X': 'Model X', '3': 'Model 3', 'Y': 'Model Y', 'E': 'Model 3', 'R': 'Roadster', 'T': 'Semi' };
    const model = modelCodes[vin.charAt(3)] || 'Unknown';

    // Drive config from position 5
    const driveCodes = { '1': 'Single Motor (SR)', '2': 'Dual Motor AWD', '3': 'Dual Motor Performance', '4': 'Dual Motor AWD', 'P': 'Performance', 'A': 'Dual Motor AWD', 'E': 'Dual Motor', 'F': 'Performance', 'N': 'Single Motor RWD' };
    const drive = driveCodes[vin.charAt(4)] || 'Unknown';

    // Battery from position 8
    const battCodes = { 'A': 'Standard Range', 'B': 'SR+', 'C': 'SR+ (LFP)', 'D': 'Long Range', 'E': 'Long Range', 'F': 'Long Range', 'K': 'LR (4680)', 'N': 'SR (LFP)', 'P': 'Performance', 'Q': 'Long Range', 'R': 'Long Range', 'V': 'Long Range' };
    const battery = battCodes[vin.charAt(7)] || 'Unknown';

    // Plant from position 11
    const plantCodes = { 'A': 'Austin, TX', 'B': 'Berlin, Germany', 'C': 'Shanghai, China', 'F': 'Fremont, CA' };
    const plant = plantCodes[vin.charAt(10)] || 'Unknown';

    // Hardware version
    let hwVersion, hwConfidence, hwNote;
    if (year < 2014) { hwVersion = 'None'; hwConfidence = 'high'; hwNote = 'Pre-Autopilot'; }
    else if (year <= 2016) { hwVersion = 'HW1'; hwConfidence = year === 2016 ? 'medium' : 'high'; hwNote = year === 2016 ? 'Late 2016 may have HW2.0' : ''; }
    else if (year === 2017) { hwVersion = 'HW2.0/2.5'; hwConfidence = 'medium'; hwNote = 'Mid-2017 transitioned to HW2.5'; }
    else if (year === 2018) { hwVersion = 'HW2.5'; hwConfidence = 'high'; hwNote = ''; }
    else if (year === 2019) { hwVersion = 'HW2.5/HW3'; hwConfidence = 'medium'; hwNote = 'HW3 started April 2019'; }
    else if (year >= 2020 && year <= 2022) { hwVersion = 'HW3'; hwConfidence = 'high'; hwNote = ''; }
    else if (year === 2023) { hwVersion = 'HW3/HW4'; hwConfidence = 'medium'; hwNote = 'Some late 2023 vehicles have HW4'; }
    else { hwVersion = 'HW4'; hwConfidence = 'high'; hwNote = ''; }

    const teslaRows = [
      ['Model', `Tesla ${model}`],
      ['Drive', drive],
      ['Battery', battery],
      ['Plant', plant],
      ['AP Hardware', hwVersion],
      ['HW Confidence', hwConfidence]
    ];

    for (const [label, value] of teslaRows) {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td class="label">${escapeHtml(label)}</td><td class="value">${escapeHtml(value)}</td>`;
      teslaTable.appendChild(tr);
    }

    if (hwNote) {
      const noteEl = document.createElement('div');
      noteEl.className = 'note';
      noteEl.textContent = hwNote;
      teslaTable.parentNode.insertBefore(noteEl, teslaTable.nextSibling);
    }

    // FSD status
    let fsdStatus, fsdDesc, fsdColor, fsdNote;
    if (hwVersion.includes('HW1') || hwVersion === 'None') {
      fsdStatus = 'Not FSD Capable'; fsdColor = 'red'; fsdDesc = 'Hardware does not support FSD.'; fsdNote = '';
    } else if (hwVersion.includes('HW2')) {
      fsdStatus = 'Limited FSD'; fsdColor = 'yellow'; fsdDesc = 'HW2.x supports Enhanced Autopilot but not full FSD Beta.';
      fsdNote = 'If FSD was purchased, Tesla may have upgraded hardware to HW3 for free.';
    } else if (hwVersion.includes('HW3')) {
      fsdStatus = 'FSD Capable (HW3)'; fsdColor = 'green'; fsdDesc = 'Supports Full Self-Driving (Supervised). Purchase ($8k+) or subscribe ($99-199/mo).';
      fsdNote = 'FSD license may or may not transfer with sale. Verify with Tesla.';
    } else if (hwVersion.includes('HW4')) {
      fsdStatus = 'FSD Capable (HW4)'; fsdColor = 'green'; fsdDesc = 'Latest FSD hardware with enhanced capabilities.';
      fsdNote = 'Check if FSD license is included or needs purchase.';
    } else {
      fsdStatus = 'Unknown'; fsdColor = 'yellow'; fsdDesc = 'Unable to determine FSD status.'; fsdNote = '';
    }

    fsdBox.className = `fsd-box fsd-${fsdColor}`;
    fsdBox.innerHTML = `<strong>${escapeHtml(fsdStatus)}</strong><p>${escapeHtml(fsdDesc)}</p>`;
    if (fsdNote) {
      fsdBox.innerHTML += `<p class="fsd-note">${escapeHtml(fsdNote)}</p>`;
    }
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  // Settings
  loadSettings();

  document.getElementById('save-settings').addEventListener('click', saveSettings);
  document.getElementById('clear-cache').addEventListener('click', clearCache);

  function loadSettings() {
    chrome.storage.local.get('settings', (result) => {
      const s = result.settings || {};
      document.getElementById('setting-overlays').checked = s.enableOverlays !== false;
      document.getElementById('setting-tesla').checked = s.enableTeslaAnalysis !== false;
      document.getElementById('setting-cache').checked = s.cacheEnabled !== false;
      document.getElementById('setting-cache-ttl').value = s.cacheTTLDays || 7;
    });
  }

  function saveSettings() {
    const settings = {
      enableOverlays: document.getElementById('setting-overlays').checked,
      enableTeslaAnalysis: document.getElementById('setting-tesla').checked,
      cacheEnabled: document.getElementById('setting-cache').checked,
      cacheTTLDays: parseInt(document.getElementById('setting-cache-ttl').value) || 7
    };
    chrome.storage.local.set({ settings }, () => {
      showStatus('Settings saved.');
    });
  }

  function clearCache() {
    chrome.storage.local.get(null, (all) => {
      const vinKeys = Object.keys(all).filter(k => k.startsWith('vin_cache_'));
      if (vinKeys.length === 0) {
        showStatus('Cache is already empty.');
        return;
      }
      chrome.storage.local.remove(vinKeys, () => {
        showStatus(`Cleared ${vinKeys.length} cached VIN(s).`);
      });
    });
  }

  function showStatus(msg) {
    const el = document.getElementById('settings-status');
    el.textContent = msg;
    el.style.display = 'block';
    setTimeout(() => { el.style.display = 'none'; }, 3000);
  }

  // Page Status tab - detect current page info
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs[0];
    if (!tab || !tab.url) {
      document.getElementById('site-name').textContent = 'No active tab';
      return;
    }

    const url = tab.url;
    let siteName = 'Not a supported site';
    let pageType = '—';

    if (/autotrader\.com/i.test(url)) {
      siteName = 'Autotrader';
      if (/vehicledetails|\/listing\//i.test(url)) pageType = 'Vehicle Detail Page';
      else if (/cars-for-sale/i.test(url)) pageType = 'Search Results';
      else pageType = 'Other Autotrader Page';
    } else if (/cargurus\.com/i.test(url)) {
      siteName = 'CarGurus';
      if (/listing|detail|\/sp\//i.test(url)) pageType = 'Vehicle Detail Page';
      else if (/Cars|inventory/i.test(url)) pageType = 'Search Results';
      else pageType = 'Other CarGurus Page';
    }

    document.getElementById('site-name').textContent = siteName;
    document.getElementById('page-type-value').textContent = pageType;

    // Try to get VIN from page via content script
    if (/autotrader\.com|cargurus\.com/i.test(url)) {
      chrome.tabs.sendMessage(tab.id, { type: 'GET_VIN' }, (response) => {
        if (chrome.runtime.lastError || !response) {
          document.getElementById('vin-found-value').textContent = 'Extension not active on page';
          return;
        }
        document.getElementById('vin-found-value').textContent = response.vin || 'Not found on page';
      });
    } else {
      document.getElementById('vin-found-value').textContent = 'N/A (unsupported site)';
    }
  });
});
