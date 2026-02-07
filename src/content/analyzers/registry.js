/**
 * Analyzer registry.
 * Central place to register make-specific analyzers.
 * Add new analyzers here as they are created.
 */
const AnalyzerRegistry = (() => {
  const analyzers = [];

  function register(analyzer) {
    analyzers.push(analyzer);
  }

  /**
   * Run all registered analyzers on the decoded VIN data.
   * Returns the first matching analysis, or null.
   */
  function analyze(nhtsaData) {
    for (const analyzer of analyzers) {
      const result = analyzer.analyze(nhtsaData);
      if (result) return result;
    }
    return null;
  }

  // Register Tesla analyzer by default
  if (typeof TeslaAnalyzer !== 'undefined') {
    register(TeslaAnalyzer);
  }

  return { register, analyze };
})();

if (typeof window !== 'undefined') {
  window.AnalyzerRegistry = AnalyzerRegistry;
}
