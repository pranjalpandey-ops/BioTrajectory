/**
 * BioTrajectory Live On-Demand Disease Library Service
 * 
 * Communicates with the BioTrajectory backend API (/api/diseases)
 * which routes to NIH MedlinePlus Web Service for verified clinical medical data.
 * 
 * Rules:
 * - Transient in-memory execution only. No localStorage, Firestore, or persistent caches.
 * - No silent fallback to bundled databases on network/API failure.
 * - Always preserves source attribution (NIH MedlinePlus).
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';

class DiseaseService {
  /**
   * Search for diseases and conditions on-demand against live medical sources.
   *
   * @param {string} query - Medical condition, symptom, or term to search for.
   * @param {Object} options - Optional filters (category, retmax, signal).
   * @returns {Promise<{
   *   source: string,
   *   source_url: string,
   *   search_query: string,
   *   total: number,
   *   filtered_count: number,
   *   primary_categories: string[],
   *   diseases: Array<Object>
   * }>}
   */
  async searchDiseases(query = '', { category = 'All Conditions', retmax = 25, signal = null } = {}) {
    const trimmed = query.trim();
    const params = new URLSearchParams();

    if (trimmed) {
      params.append('search', trimmed);
      params.append('retmax', String(retmax));
    }

    if (category && category !== 'All Conditions') {
      params.append('category', category);
    }

    const queryString = params.toString();
    const url = queryString ? `${API_BASE_URL}/api/diseases?${queryString}` : `${API_BASE_URL}/api/diseases`;
    const response = await fetch(url, {
      signal,
      headers: {
        Accept: 'application/json'
      }
    });

    if (!response.ok) {
      let errorDetail = `Medical data service returned error ${response.status}.`;
      try {
        const errorJson = await response.json();
        if (errorJson && errorJson.detail) {
          errorDetail = errorJson.detail;
        }
      } catch {
        // use default error message
      }
      throw new Error(errorDetail);
    }

    const data = await response.json();
    return data;
  }

  /**
   * Retrieve full clinical details on-demand for a single disease ID from live medical source.
   *
   * @param {string} id - The disease slug or identifier.
   * @param {Object} options - Optional fetch options (signal).
   * @returns {Promise<Object>}
   */
  async getDiseaseById(id, { signal = null } = {}) {
    if (!id || !id.trim()) {
      throw new Error('Condition identifier is required.');
    }

    const cleanId = id.trim().toLowerCase();
    const url = `${API_BASE_URL}/api/diseases/${encodeURIComponent(cleanId)}`;

    const response = await fetch(url, {
      signal,
      headers: {
        Accept: 'application/json'
      }
    });

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      let errorDetail = `Failed to load clinical guide (Status ${response.status}).`;
      try {
        const errorJson = await response.json();
        if (errorJson && errorJson.detail) {
          errorDetail = errorJson.detail;
        }
      } catch {
        // fallback
      }
      throw new Error(errorDetail);
    }

    const disease = await response.json();
    return disease;
  }

  /**
   * Suggested medical search queries for instant discovery.
   * Transient array of search keywords - not full clinical data.
   */
  getSuggestedSearchTerms() {
    return [
      'Asthma',
      'Dengue',
      'Diabetes',
      'Tuberculosis',
      'High Blood Pressure',
      'Malaria',
      'Migraine',
      'Pneumonia',
      'Allergy',
      'Hepatitis'
    ];
  }
}

export const diseaseService = new DiseaseService();
export default diseaseService;
