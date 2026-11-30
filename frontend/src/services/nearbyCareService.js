/**
 * BioTrajectory Nearby Care Finder Service
 *
 * Communicates with the FastAPI backend (/api/nearby-care) for Google Places
 * healthcare provider searches, geocoding, and place details.
 *
 * Security & Accuracy:
 * - Server-side only Google Places API key: never exposed in frontend code.
 * - Sourced from Google Places; never fabricates listings.
 * - Standard Google Maps Directions links for reliable navigation.
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';

class NearbyCareService {
  /**
   * Fetch backend configuration and capabilities.
   */
  async getConfig(signal = null) {
    try {
      const res = await fetch(`${API_BASE_URL}/api/nearby-care/config`, {
        signal,
        headers: { Accept: 'application/json' }
      });
      if (!res.ok) {
        throw new Error(`Config fetch failed: ${res.status}`);
      }
      return await res.json();
    } catch (err) {
      if (err.name === 'AbortError') throw err;
      console.warn('[NearbyCareService] Failed to load config:', err);
      return {
        configured: false,
        provider: 'Google Maps Platform',
        supported_categories: [
          { id: 'all', label: 'All Providers' },
          { id: 'clinic', label: 'Clinics & Urgent Care' },
          { id: 'doctor', label: 'Doctors & Physicians' },
          { id: 'pharmacy', label: 'Pharmacies & Drugstores' }
        ],
        default_radius_meters: 5000,
        allowed_radii_meters: [1000, 2000, 5000, 10000, 25000, 50000]
      };
    }
  }

  /**
   * Search for nearby healthcare providers by coordinates or location query.
   *
   * @param {Object} params
   * @param {number|null} [params.lat] - Latitude
   * @param {number|null} [params.lng] - Longitude
   * @param {string} [params.query] - Address, city, or postal code
   * @param {string} [params.category] - 'all' | 'clinic' | 'doctor' | 'pharmacy'
   * @param {number} [params.radius] - Radius in meters (500 to 50000)
   * @param {AbortSignal} [params.signal] - Optional abort signal
   */
  async searchNearbyCare({ lat = null, lng = null, query = '', category = 'all', radius = 5000, signal = null } = {}) {
    const params = new URLSearchParams();

    if (lat !== null && lat !== undefined && lng !== null && lng !== undefined) {
      params.append('lat', String(lat));
      params.append('lng', String(lng));
    }

    if (query && query.trim()) {
      params.append('query', query.trim());
    }

    if (category && category !== 'all') {
      params.append('category', category);
    } else {
      params.append('category', 'all');
    }

    if (radius) {
      params.append('radius', String(radius));
    }

    const url = `${API_BASE_URL}/api/nearby-care/search?${params.toString()}`;

    const res = await fetch(url, {
      signal,
      headers: { Accept: 'application/json' }
    });

    if (!res.ok) {
      let errorMsg = `Search failed with status ${res.status}`;
      try {
        const body = await res.json();
        if (body.detail) errorMsg = body.detail;
        if (body.message) errorMsg = body.message;
      } catch {
        // use default error message
      }
      throw new Error(errorMsg);
    }

    return await res.json();
  }

  /**
   * Fetch verified place details (phone, opening hours, website).
   */
  async getPlaceDetails(placeId, signal = null) {
    if (!placeId) return null;
    try {
      const res = await fetch(`${API_BASE_URL}/api/nearby-care/details/${encodeURIComponent(placeId)}`, {
        signal,
        headers: { Accept: 'application/json' }
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data?.data || null;
    } catch (err) {
      console.warn(`[NearbyCareService] Failed to load details for ${placeId}:`, err);
      return null;
    }
  }

  /**
   * Build a standard Google Maps Directions URL.
   */
  getDirectionsUrl(place) {
    if (!place) return 'https://www.google.com/maps';
    if (place.directions_url) return place.directions_url;

    const destination = encodeURIComponent(`${place.name || ''} ${place.address || ''}`.trim());
    const placeIdParam = place.place_id ? `&destination_place_id=${encodeURIComponent(place.place_id)}` : '';
    return `https://www.google.com/maps/dir/?api=1&destination=${destination}${placeIdParam}`;
  }
}

export const nearbyCareService = new NearbyCareService();
