/**
 * VIN data cache using chrome.storage.local.
 * Caches decoded VIN results to minimize API calls.
 * Cache entries expire after a configurable TTL (default 7 days).
 */
const VinCache = (() => {
  const DEFAULT_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

  function _storageGet(keys) {
    return new Promise((resolve) => {
      chrome.storage.local.get(keys, resolve);
    });
  }

  function _storageSet(items) {
    return new Promise((resolve) => {
      chrome.storage.local.set(items, resolve);
    });
  }

  function _storageRemove(keys) {
    return new Promise((resolve) => {
      chrome.storage.local.remove(keys, resolve);
    });
  }

  function _cacheKey(vin) {
    return `vin_cache_${vin.toUpperCase()}`;
  }

  /**
   * Get cached VIN data if it exists and hasn't expired.
   * @param {string} vin
   * @returns {Promise<object|null>}
   */
  async function get(vin) {
    const key = _cacheKey(vin);
    const result = await _storageGet(key);
    const entry = result[key];
    if (!entry) return null;
    if (Date.now() - entry.timestamp > (entry.ttl || DEFAULT_TTL_MS)) {
      await _storageRemove(key);
      return null;
    }
    return entry.data;
  }

  /**
   * Store VIN data in the cache.
   * @param {string} vin
   * @param {object} data
   * @param {number} [ttl] TTL in milliseconds
   */
  async function set(vin, data, ttl = DEFAULT_TTL_MS) {
    const key = _cacheKey(vin);
    await _storageSet({
      [key]: {
        data,
        timestamp: Date.now(),
        ttl
      }
    });
  }

  /**
   * Remove a specific VIN from cache.
   * @param {string} vin
   */
  async function remove(vin) {
    await _storageRemove(_cacheKey(vin));
  }

  /**
   * Clear all cached VIN data.
   */
  async function clearAll() {
    const all = await _storageGet(null);
    const vinKeys = Object.keys(all).filter(k => k.startsWith('vin_cache_'));
    if (vinKeys.length > 0) {
      await _storageRemove(vinKeys);
    }
  }

  return { get, set, remove, clearAll };
})();

// Make available globally for content scripts
if (typeof window !== 'undefined') {
  window.VinCache = VinCache;
}
