/**
 * BioTrajectory Official Health Datasets Service
 * 
 * Fetches live epidemiological surveillance datasets on-demand from the
 * World Health Organization (WHO) Global Health Observatory (GHO) OData API
 * via BioTrajectory backend proxy.
 * 
 * Rules:
 * - Transient in-memory retrieval only. No localStorage or persistent caching.
 * - No hardcoded result databases or silent bundled fallbacks.
 * - Distinguishes unavailable statistics from 0 values.
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';

export const OFFICIAL_SOURCES = [
  {
    id: 'who-gho',
    name: 'WHO Global Health Observatory',
    shortName: 'WHO GHO',
    endpoint: 'https://ghoapi.azureedge.net/api/',
    coverage: 'Global / 194 Member States',
    attribution: 'World Health Organization (WHO) Data Portal',
    termsUrl: 'https://www.who.int/data/gho/info/gho-odata-api'
  }
];

export class DatasetService {
  /**
   * Search epidemiological surveillance datasets on-demand against live WHO GHO data.
   *
   * @param {string} query - Keyword or disease name.
   * @param {Object} filters - Optional filters: country, year, metricType.
   * @param {AbortSignal} [signal] - Optional abort signal.
   * @returns {Promise<Array<Object>>}
   */
  static async searchDatasets(query = '', filters = {}, signal = null) {
    const q = query.trim() || 'Health Surveillance';
    const { country = 'All', year = 'All', metricType = 'All' } = filters;

    const params = new URLSearchParams({
      disease: q,
      country: country || 'All',
      year: year || 'All'
    });

    try {
      const response = await fetch(`${API_BASE_URL}/api/diseases/datasets/surveillance?${params.toString()}`, {
        signal,
        headers: { Accept: 'application/json' }
      });

      if (!response.ok) {
        throw new Error(`Surveillance data service returned status ${response.status}`);
      }

      const data = await response.json();
      const datasets = Array.isArray(data.datasets) ? data.datasets : [];

      if (metricType && metricType !== 'All') {
        return datasets.filter(d =>
          d.metricType?.toLowerCase().includes(metricType.toLowerCase())
        );
      }

      return datasets;
    } catch (err) {
      if (err.name === 'AbortError') throw err;
      console.error('Failed to fetch live datasets:', err);
      throw err;
    }
  }

  /**
   * Get live surveillance statistics for a specific disease from WHO GHO.
   *
   * @param {string} diseaseIdentifier - Condition name (e.g., 'Malaria', 'Tuberculosis').
   * @param {Object} options - country, year, signal.
   * @returns {Promise<Object>}
   */
  static async getDiseaseStatistics(diseaseIdentifier, options = {}) {
    const { country = 'All', year = 'All', signal = null } = options;
    const cleanDisease = (diseaseIdentifier || '').trim();

    if (!cleanDisease) {
      return {
        diseaseName: '',
        country,
        year,
        hasData: false,
        message: 'No disease specified for surveillance query.',
        datasets: []
      };
    }

    const params = new URLSearchParams({
      disease: cleanDisease,
      country: country || 'All',
      year: year || 'All'
    });

    const response = await fetch(`${API_BASE_URL}/api/diseases/datasets/surveillance?${params.toString()}`, {
      signal,
      headers: { Accept: 'application/json' }
    });

    if (!response.ok) {
      let errorMsg = `Unable to fetch live surveillance data (HTTP ${response.status}).`;
      try {
        const errorJson = await response.json();
        if (errorJson && errorJson.detail) errorMsg = errorJson.detail;
      } catch {
        // ignore
      }
      throw new Error(errorMsg);
    }

    const data = await response.json();

    return {
      diseaseName: data.disease || cleanDisease,
      country: data.country || country,
      year: data.year || year,
      hasData: Boolean(data.hasData && data.datasets && data.datasets.length > 0),
      source: data.source || 'WHO Global Health Observatory (GHO)',
      sourceUrl: data.sourceUrl || 'https://www.who.int/data/gho',
      message: data.message || (data.hasData ? null : 'Reliable statistics are currently unavailable for this region from WHO GHO.'),
      datasets: data.datasets || []
    };
  }

  static async getDatasetSources() {
    return OFFICIAL_SOURCES;
  }
}

export default DatasetService;
