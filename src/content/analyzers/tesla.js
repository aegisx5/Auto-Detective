/**
 * Tesla-specific vehicle analyzer.
 * Determines hardware version, FSD status, and other Tesla-specific info
 * based on VIN decoding and known production data.
 *
 * Tesla VIN structure (positions are 1-indexed):
 *   1-3:   World Manufacturer Identifier (5YJ = Tesla Fremont, 7SA = Tesla Austin, XP7 = Tesla Shanghai)
 *   4:     Body/chassis type
 *   5:     Drive unit/motor config
 *   6:     Airbag type (always A)
 *   7:     2nd character of model line
 *   8:     Battery type/size
 *   9:     Check digit
 *   10:    Model year
 *   11:    Manufacturing plant
 *   12-17: Sequential serial number
 */
const TeslaAnalyzer = (() => {

  // Tesla WMI prefixes
  const TESLA_WMIS = ['5YJ', '7SA', 'XP7', '7G2', 'LRW', 'SFZ'];

  /**
   * Check if a make string is Tesla.
   */
  function isTesla(make) {
    return /tesla/i.test(make);
  }

  /**
   * Check if a VIN belongs to a Tesla.
   */
  function isTeslaVin(vin) {
    if (!vin || vin.length !== 17) return false;
    const wmi = vin.substring(0, 3).toUpperCase();
    return TESLA_WMIS.includes(wmi);
  }

  /**
   * Decode Tesla model from VIN character at position 4.
   */
  function getModelFromVin(vin) {
    const code = vin.charAt(3).toUpperCase();
    const models = {
      'S': 'Model S',
      'X': 'Model X',
      '3': 'Model 3',
      'Y': 'Model Y',
      'R': 'Roadster',
      'E': 'Model 3', // Early Model 3 VINs
      'T': 'Semi'
    };
    return models[code] || 'Unknown Model';
  }

  /**
   * Decode drive configuration from VIN position 5.
   */
  function getDriveConfig(vin) {
    const code = vin.charAt(4).toUpperCase();
    const configs = {
      '1': 'Single Motor (Standard Range)',
      '2': 'Dual Motor (AWD)',
      '3': 'Dual Motor Performance',
      '4': 'Dual Motor (AWD)',
      'P': 'Performance',
      'A': 'Dual Motor AWD',
      'B': 'Dual Motor AWD',
      'C': 'Single Motor RWD',
      'E': 'Dual Motor',
      'F': 'Dual Motor Performance',
      'N': 'Single Motor RWD',
      'H': 'Dual Motor AWD High Performance'
    };
    return configs[code] || 'Unknown Configuration';
  }

  /**
   * Decode battery type from VIN position 8.
   */
  function getBatteryType(vin) {
    const code = vin.charAt(7).toUpperCase();
    const batteries = {
      'A': 'Standard Range',
      'B': 'Standard Range Plus',
      'C': 'Standard Range Plus (LFP)',
      'D': 'Long Range',
      'E': 'Long Range',
      'F': 'Long Range',
      'G': 'Standard Range',
      'H': 'High Capacity',
      'K': 'Long Range (4680)',
      'L': 'Long Range',
      'N': 'Standard Range (LFP)',
      'P': 'Performance',
      'Q': 'Long Range',
      'R': 'Long Range',
      'S': 'Standard Range Plus',
      'V': 'Long Range'
    };
    return batteries[code] || 'Unknown Battery';
  }

  /**
   * Decode manufacturing plant from VIN position 11.
   */
  function getPlant(vin) {
    const code = vin.charAt(10).toUpperCase();
    const plants = {
      'A': 'Austin, Texas (Gigafactory Texas)',
      'B': 'Berlin, Germany (Gigafactory Berlin)',
      'C': 'Shanghai, China (Gigafactory Shanghai)',
      'F': 'Fremont, California',
      'P': 'Palo Alto, California',
      'R': 'Reno, Nevada (Gigafactory Nevada)',
      'T': 'Tilburg, Netherlands'
    };
    return plants[code] || `Unknown Plant (${code})`;
  }

  /**
   * Determine the Autopilot hardware version based on VIN, build date, and model year.
   *
   * Timeline:
   * - HW1 (Mobileye EyeQ3): Sept 2014 - Oct 2016
   * - HW2.0 (NVIDIA Drive PX 2): Oct 2016 - Aug 2017
   * - HW2.5 (NVIDIA Drive PX 2 updated): Aug 2017 - Mar 2019
   * - HW3 (FSD Computer / Tesla custom chip): Apr 2019 - ~2023
   * - HW4 (FSD Computer 2): ~Late 2023+ (Model S/X first, then Model 3/Y Highland)
   */
  function getHardwareVersion(vin, modelYear) {
    const year = parseInt(modelYear);
    const model = getModelFromVin(vin);
    const plant = vin.charAt(10).toUpperCase();

    // Pre-autopilot vehicles
    if (year < 2014) {
      return { version: 'None', description: 'Pre-Autopilot', confidence: 'high' };
    }

    // 2014-2016: HW1
    if (year <= 2016) {
      // Late 2016 could be HW2, check serial range if possible
      if (year === 2016) {
        return {
          version: 'HW1 or HW2.0',
          description: 'Mobileye EyeQ3 or NVIDIA Drive PX 2 (transitional year)',
          confidence: 'medium',
          note: 'Late 2016 production may have HW2.0. Check build date for certainty.'
        };
      }
      return { version: 'HW1', description: 'Mobileye EyeQ3', confidence: 'high' };
    }

    // 2017: HW2.0 or HW2.5
    if (year === 2017) {
      return {
        version: 'HW2.0 or HW2.5',
        description: 'NVIDIA Drive PX 2',
        confidence: 'medium',
        note: 'Mid-2017 transitioned from HW2.0 to HW2.5. Check Autopilot info screen in car.'
      };
    }

    // 2018: HW2.5
    if (year === 2018) {
      return { version: 'HW2.5', description: 'NVIDIA Drive PX 2 (updated)', confidence: 'high' };
    }

    // 2019: HW2.5 -> HW3 transition (April 2019)
    if (year === 2019) {
      return {
        version: 'HW2.5 or HW3',
        description: 'Transitional year — HW3 (FSD Computer) started April 2019',
        confidence: 'medium',
        note: 'Early 2019 builds have HW2.5, later builds have HW3. Check Software > Additional Vehicle Information in car.'
      };
    }

    // 2020-2022: HW3
    if (year >= 2020 && year <= 2022) {
      return { version: 'HW3', description: 'Tesla FSD Computer (HW3)', confidence: 'high' };
    }

    // 2023: Mostly HW3, some late 2023 HW4
    if (year === 2023) {
      // Model S/X got HW4 earlier
      if (model === 'Model S' || model === 'Model X') {
        return {
          version: 'HW3 or HW4',
          description: 'Likely HW4 (FSD Computer 2) for late 2023 Model S/X',
          confidence: 'medium',
          note: 'Model S/X began receiving HW4 in mid-late 2023.'
        };
      }
      // Model 3 Highland (Shanghai/Fremont) may have HW4
      if (model === 'Model 3' && (plant === 'C' || plant === 'F')) {
        return {
          version: 'HW3 or HW4',
          description: 'Highland refresh Model 3 may have HW4',
          confidence: 'medium',
          note: 'Check if this is the Highland (2024 refresh) Model 3.'
        };
      }
      return {
        version: 'HW3',
        description: 'Tesla FSD Computer (HW3)',
        confidence: 'high',
        note: 'Most 2023 Model 3/Y have HW3.'
      };
    }

    // 2024+: HW4 for most new vehicles
    if (year >= 2024) {
      return {
        version: 'HW4',
        description: 'Tesla FSD Computer 2 (HW4)',
        confidence: 'high',
        note: '2024+ production vehicles ship with HW4.'
      };
    }

    return { version: 'Unknown', description: 'Unable to determine', confidence: 'low' };
  }

  /**
   * Determine FSD (Full Self-Driving) status/eligibility.
   * Note: FSD is a software feature that can be purchased or subscribed to.
   * We can indicate what the vehicle supports, not whether the owner has paid.
   */
  function getFsdInfo(hardwareVersion, modelYear) {
    const year = parseInt(modelYear);
    const hw = hardwareVersion.version;

    if (hw === 'None') {
      return {
        capable: false,
        status: 'Not FSD Capable',
        description: 'Pre-Autopilot vehicle, no FSD hardware',
        color: 'red'
      };
    }

    if (hw.includes('HW1')) {
      return {
        capable: false,
        status: 'Not FSD Capable',
        description: 'HW1 cannot run FSD. Limited to basic Autopilot.',
        color: 'red'
      };
    }

    if (hw.includes('HW2.0') || hw.includes('HW2.5')) {
      return {
        capable: false,
        status: 'Limited FSD Capability',
        description: 'HW2.x can run Enhanced Autopilot but NOT full FSD Beta. Tesla offered free HW3 upgrades for FSD purchasers.',
        color: 'yellow',
        note: 'If original owner purchased FSD, Tesla may have upgraded to HW3 for free. Verify current hardware in vehicle.'
      };
    }

    if (hw.includes('HW3')) {
      return {
        capable: true,
        status: 'FSD Capable (HW3)',
        description: 'Supports Full Self-Driving (Supervised). FSD may be purchased ($8,000+) or subscribed ($99-199/mo).',
        color: 'green',
        note: 'Check if FSD was purchased by previous owner — it may or may not transfer. Tesla changed transfer policies multiple times.'
      };
    }

    if (hw.includes('HW4')) {
      return {
        capable: true,
        status: 'FSD Capable (HW4)',
        description: 'Latest FSD hardware. Supports Full Self-Driving (Supervised) with enhanced capabilities.',
        color: 'green',
        note: 'HW4 has improved cameras and compute. Check if FSD license is included or needs purchase/subscription.'
      };
    }

    return {
      capable: false,
      status: 'FSD Status Unknown',
      description: 'Unable to determine FSD capability',
      color: 'yellow'
    };
  }

  /**
   * Run full Tesla analysis on a decoded VIN result.
   * @param {object} nhtsaData - Normalized NHTSA decode result
   * @returns {object} Tesla-specific analysis
   */
  function analyze(nhtsaData) {
    const vin = nhtsaData.vehicle.vin;
    const year = nhtsaData.vehicle.year;

    if (!isTeslaVin(vin) && !isTesla(nhtsaData.vehicle.make)) {
      return null; // Not a Tesla
    }

    const model = getModelFromVin(vin);
    const driveConfig = getDriveConfig(vin);
    const batteryType = getBatteryType(vin);
    const plant = getPlant(vin);
    const hardware = getHardwareVersion(vin, year);
    const fsd = getFsdInfo(hardware, year);

    return {
      isTesla: true,
      model,
      driveConfig,
      batteryType,
      plant,
      hardware,
      fsd,
      summary: buildSummary(model, year, driveConfig, batteryType, hardware, fsd)
    };
  }

  /**
   * Build a human-readable summary.
   */
  function buildSummary(model, year, driveConfig, batteryType, hardware, fsd) {
    const lines = [];
    lines.push(`${year} Tesla ${model}`);
    lines.push(`Drive: ${driveConfig}`);
    lines.push(`Battery: ${batteryType}`);
    lines.push(`Autopilot Hardware: ${hardware.version} (${hardware.confidence} confidence)`);
    lines.push(`FSD: ${fsd.status}`);
    if (hardware.note) lines.push(`Note: ${hardware.note}`);
    if (fsd.note) lines.push(`FSD Note: ${fsd.note}`);
    return lines.join('\n');
  }

  return {
    isTesla,
    isTeslaVin,
    analyze,
    getModelFromVin,
    getDriveConfig,
    getBatteryType,
    getPlant,
    getHardwareVersion,
    getFsdInfo
  };
})();

if (typeof window !== 'undefined') {
  window.TeslaAnalyzer = TeslaAnalyzer;
}
