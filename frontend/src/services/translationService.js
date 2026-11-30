/**
 * BioTrajectory Translation Service
 * 
 * Provides client-side interface to backend Google Cloud Translation endpoints.
 * Rules:
 * - Credentials remain strictly server-side.
 * - Transient in-memory cache only (process-local Map). Never saved to localStorage, Firestore, or disk.
 * - Zero request body logging.
 * - Safe fallbacks to canonical English when unconfigured or offline.
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';

// In-memory transient cache: Map of "srcLang:targetLang:text" -> translatedText
const inMemoryCache = new Map();

// Cached status of backend translation service
let cachedStatus = null;
let statusExpiry = 0;

class TranslationService {
  /**
   * Check whether Google Cloud Translation provider is configured on the backend.
   * @returns {Promise<{ configured: boolean, message: string }>}
   */
  async getStatus(forceRefresh = false) {
    const now = Date.now();
    if (!forceRefresh && cachedStatus && now < statusExpiry) {
      return cachedStatus;
    }

    try {
      const res = await fetch(`${API_BASE_URL}/api/translate/status`);
      if (res.ok) {
        const data = await res.json();
        cachedStatus = data;
        statusExpiry = now + (data.configured ? 60000 : 5000);
        return data;
      }
      return {
        configured: false,
        message: 'Translation service endpoint unavailable.'
      };
    } catch {
      return {
        configured: false,
        message: 'Could not connect to translation backend.'
      };
    }
  }

  /**
   * Translate an array of text strings at runtime.
   * Leverages in-memory cache to eliminate redundant network round trips.
   * 
   * @param {string[]} texts - Array of strings to translate.
   * @param {string} sourceLang - 'en' or 'hi'
   * @param {string} targetLang - 'hi' or 'en'
   * @returns {Promise<string[]>} Translated array matching input order.
   */
  async translateBatch(texts = [], sourceLang = 'en', targetLang = 'hi') {
    if (!Array.isArray(texts) || texts.length === 0) {
      return [];
    }

    if (sourceLang === targetLang) {
      return [...texts];
    }

    // Results array to populate
    const results = new Array(texts.length);
    const missingTexts = [];
    const textToMissingIndices = new Map();

    // Check in-memory cache
    for (let i = 0; i < texts.length; i++) {
      const text = texts[i];
      if (typeof text !== 'string' || text.trim() === '') {
        results[i] = text;
        continue;
      }

      const cacheKey = `${sourceLang}:${targetLang}:${text}`;
      if (inMemoryCache.has(cacheKey)) {
        results[i] = inMemoryCache.get(cacheKey);
      } else {
        if (!textToMissingIndices.has(text)) {
          textToMissingIndices.set(text, []);
          missingTexts.push(text);
        }
        textToMissingIndices.get(text).push(i);
      }
    }

    // If everything was in memory cache, return immediately
    if (missingTexts.length === 0) {
      return results;
    }

    // Call backend API in batches (maximum 100 per call)
    const CHUNK_SIZE = 100;
    for (let c = 0; c < missingTexts.length; c += CHUNK_SIZE) {
      const chunk = missingTexts.slice(c, c + CHUNK_SIZE);

      try {
        const res = await fetch(`${API_BASE_URL}/api/translate`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            texts: chunk,
            source_language: sourceLang,
            target_language: targetLang
          })
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          const errMsg = errData.detail || `Translation service error (HTTP ${res.status})`;
          const err = new Error(errMsg);
          err.status = res.status;
          throw err;
        }

        const data = await res.json();
        const translatedChunk = data.translations || [];

        // Save to in-memory cache and map back to results
        for (let j = 0; j < chunk.length; j++) {
          const orig = chunk[j];
          const trans = translatedChunk[j] || orig;
          const cacheKey = `${sourceLang}:${targetLang}:${orig}`;
          inMemoryCache.set(cacheKey, trans);

          const indices = textToMissingIndices.get(orig) || [];
          for (const idx of indices) {
            results[idx] = trans;
          }
        }
      } catch (err) {
        // Fallback to original text for this chunk so UI remains functional
        for (let j = 0; j < chunk.length; j++) {
          const orig = chunk[j];
          const indices = textToMissingIndices.get(orig) || [];
          for (const idx of indices) {
            results[idx] = orig;
          }
        }
        throw err;
      }
    }

    return results;
  }

  /**
   * Translate a single text string.
   */
  async translateText(text, sourceLang = 'en', targetLang = 'hi') {
    if (!text || typeof text !== 'string') return text;
    const res = await this.translateBatch([text], sourceLang, targetLang);
    return res[0] || text;
  }

  /**
   * Translates a disease data object into Hindi dynamically while preserving
   * clinical structure, IDs, medical codes, image URLs, and source references.
   * 
   * @param {Object} disease - The disease detail object from MedlinePlus / live API.
   * @param {string} targetLang - Target language ('hi' or 'en').
   * @returns {Promise<Object>} Localized disease object with machine translation metadata.
   */
  async translateDiseaseObject(disease, targetLang = 'hi') {
    if (!disease) return null;
    if (targetLang !== 'hi') return disease;

    // Build list of translatable strings
    const fieldsToTranslate = [];
    const mapping = [];

    const addField = (fieldName, val, subIndex = null) => {
      if (typeof val === 'string' && val.trim().length > 0) {
        fieldsToTranslate.push(val);
        mapping.push({ fieldName, subIndex });
      }
    };

    addField('name', disease.name);
    addField('categoryGroup', disease.categoryGroup);
    addField('subCategory', disease.subCategory);
    addField('shortDescription', disease.shortDescription);
    addField('whatIsIt', disease.whatIsIt);
    addField('howCommonIsIt', disease.howCommonIsIt);

    const listFields = [
      'whyDoesItHappen',
      'signsYouMayNotice',
      'howDoesItSpread',
      'whoIsAtRisk',
      'howToReduceRisk',
      'whenToSeeDoctor'
    ];

    for (const field of listFields) {
      if (Array.isArray(disease[field])) {
        disease[field].forEach((item, idx) => {
          addField(field, item, idx);
        });
      }
    }

    if (fieldsToTranslate.length === 0) {
      return {
        ...disease,
        _isMachineTranslated: false,
        _original: disease
      };
    }

    try {
      const translatedList = await this.translateBatch(fieldsToTranslate, 'en', 'hi');

      // Create a shallow clone of disease
      const localized = {
        ...disease,
        whyDoesItHappen: Array.isArray(disease.whyDoesItHappen) ? [...disease.whyDoesItHappen] : [],
        signsYouMayNotice: Array.isArray(disease.signsYouMayNotice) ? [...disease.signsYouMayNotice] : [],
        howDoesItSpread: Array.isArray(disease.howDoesItSpread) ? [...disease.howDoesItSpread] : [],
        whoIsAtRisk: Array.isArray(disease.whoIsAtRisk) ? [...disease.whoIsAtRisk] : [],
        howToReduceRisk: Array.isArray(disease.howToReduceRisk) ? [...disease.howToReduceRisk] : [],
        whenToSeeDoctor: Array.isArray(disease.whenToSeeDoctor) ? [...disease.whenToSeeDoctor] : [],
        _isMachineTranslated: true,
        _translationProvider: 'Google Cloud Translation',
        _original: disease
      };

      for (let i = 0; i < mapping.length; i++) {
        const { fieldName, subIndex } = mapping[i];
        const translatedVal = translatedList[i];
        if (translatedVal !== undefined) {
          if (subIndex === null) {
            localized[fieldName] = translatedVal;
          } else if (Array.isArray(localized[fieldName])) {
            localized[fieldName][subIndex] = translatedVal;
          }
        }
      }

      return localized;
    } catch (err) {
      // In case of translation failure, return original disease with error metadata
      return {
        ...disease,
        _isMachineTranslated: false,
        _translationError: err.message || 'Translation unavailable',
        _original: disease
      };
    }
  }

  /**
   * Clear transient session cache (for testing or memory management).
   */
  clearCache() {
    inMemoryCache.clear();
  }
}

export const translationService = new TranslationService();
export default translationService;
