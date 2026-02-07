/**
 * Background service worker for Auto Detective.
 * Handles NHTSA VIN decoding API calls from content scripts and the popup.
 */

const NHTSA_API_BASE = 'https://vpic.nhtsa.dot.gov/api/vehicles';

/**
 * Decode a VIN using the NHTSA vPIC API.
 * @param {string} vin - 17-character VIN
 * @returns {Promise<object>} Decoded vehicle data
 */
async function decodeVin(vin) {
  const url = `${NHTSA_API_BASE}/DecodeVinValuesExtended/${vin}?format=json`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`NHTSA API error: ${response.status}`);
  }
  const json = await response.json();
  if (!json.Results || json.Results.length === 0) {
    throw new Error('No results from NHTSA API');
  }
  return normalizeNhtsaResult(json.Results[0]);
}

/**
 * Normalize NHTSA API result into a cleaner object.
 * Filters out empty values and organizes key fields.
 */
function normalizeNhtsaResult(raw) {
  const result = {
    raw: {},
    vehicle: {
      vin: raw.VIN || '',
      year: raw.ModelYear || '',
      make: raw.Make || '',
      model: raw.Model || '',
      trim: raw.Trim || '',
      bodyClass: raw.BodyClass || '',
      driveType: raw.DriveType || '',
      fuelType: raw.FuelTypePrimary || '',
      engineCylinders: raw.EngineCylinders || '',
      engineDisplacement: raw.DisplacementL || '',
      engineHP: raw.EngineHP || '',
      transmission: raw.TransmissionStyle || '',
      doors: raw.Doors || '',
      plantCountry: raw.PlantCountry || '',
      plantState: raw.PlantState || '',
      plantCity: raw.PlantCity || '',
      vehicleType: raw.VehicleType || '',
      gvwr: raw.GVWR || '',
      electrificationLevel: raw.ElectrificationLevel || '',
      batteryKWh: raw.BatteryKWh || '',
      evDriveUnit: raw.EVDriveUnit || '',
      chargerLevel: raw.ChargerLevel || '',
      chargerPowerKW: raw.ChargerPowerKW || ''
    },
    safety: {
      abs: raw.ABS || '',
      airbagFront: raw.AirBagLocFront || '',
      airbagSide: raw.AirBagLocSide || '',
      airbagCurtain: raw.AirBagLocCurtain || '',
      blindSpotMon: raw.BlindSpotMon || '',
      esc: raw.ESC || '',
      forwardCollisionWarning: raw.ForwardCollisionWarning || '',
      laneDepartureWarning: raw.LaneDepartureWarning || '',
      laneKeepAssist: raw.LaneKeepSystem || '',
      rearVisibility: raw.RearVisibilitySystem || '',
      tpms: raw.TPMS || '',
      tractionControl: raw.TractionControl || '',
      adaptiveCruise: raw.AdaptiveCruiseControl || '',
      autoEmergencyBraking: raw.AutomaticEmergencyBraking || '',
      parkingAssist: raw.ParkAssist || ''
    },
    errorCode: raw.ErrorCode || '0',
    errorText: raw.ErrorText || ''
  };

  // Store all non-empty raw values
  for (const [key, val] of Object.entries(raw)) {
    if (val && val !== 'Not Applicable' && val !== '') {
      result.raw[key] = val;
    }
  }

  return result;
}

// Listen for messages from content scripts and popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'DECODE_VIN') {
    decodeVin(message.vin)
      .then(data => sendResponse({ success: true, data }))
      .catch(err => sendResponse({ success: false, error: err.message }));
    return true; // Keep message channel open for async response
  }

  if (message.type === 'GET_TAB_URL') {
    sendResponse({ url: sender.tab?.url || '' });
    return false;
  }
});

// Log extension installation
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    console.log('Auto Detective installed successfully');
    // Set default settings
    chrome.storage.local.set({
      settings: {
        enableOverlays: true,
        enableTeslaAnalysis: true,
        cacheEnabled: true,
        cacheTTLDays: 7
      }
    });
  }
});
