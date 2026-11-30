import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef
} from 'react';
import translations from '../i18n/translations';
import { translationService } from '../services/translationService';

const LanguageContext = createContext(null);

const STORAGE_KEY = 'biotrajectory_language';

/**
 * Helper to safely extract a nested string from canonical English translations
 */
function getEnglishTextByPath(path) {
  if (!path || typeof path !== 'string') return null;
  const keys = path.split('.');
  let current = translations.en;
  for (const k of keys) {
    if (current && typeof current === 'object' && k in current) {
      current = current[k];
    } else {
      return null;
    }
  }
  return typeof current === 'string' ? current : null;
}

/**
 * Helper to interpolate {varName} in template strings
 */
function interpolate(template, params) {
  if (typeof template !== 'string') return '';
  if (!params || typeof params !== 'object') return template;
  let formatted = template;
  for (const [paramKey, paramVal] of Object.entries(params)) {
    formatted = formatted.replace(new RegExp(`\\{${paramKey}\\}`, 'g'), String(paramVal));
  }
  return formatted;
}

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored === 'hi' || stored === 'en') {
        return stored;
      }
    } catch {
      // ignore
    }
    return 'en';
  });

  // Runtime translation state (transient in-memory only)
  const [translationMap, setTranslationMap] = useState({});
  const [diseaseTranslationMap, setDiseaseTranslationMap] = useState({});
  const [isTranslating, setIsTranslating] = useState(false);
  const [translationStatus, setTranslationStatus] = useState('idle'); // 'idle' | 'loading' | 'ready' | 'unconfigured' | 'error'
  const [translationError, setTranslationError] = useState(null);
  const [showOriginalMedicalText, setShowOriginalMedicalText] = useState(false);

  // Debounced translation batch queue
  const pendingBatchRef = useRef(new Set());
  const batchTimeoutRef = useRef(null);
  const diseaseCacheRef = useRef(new Map());

  // Check backend translation service status on mount or when switching to Hindi
  useEffect(() => {
    let isMounted = true;
    if (language === 'hi') {
      translationService.getStatus(true).then((status) => {
        if (!isMounted) return;
        if (!status.configured) {
          setTranslationStatus('unconfigured');
          setTranslationError('Google Cloud Translation is not configured. Content displayed in canonical English.');
        } else {
          setTranslationStatus('idle');
          setTranslationError(null);
        }
      });
    }
    return () => {
      isMounted = false;
    };
  }, [language]);

  const setLanguage = useCallback((lang) => {
    const valid = lang === 'hi' ? 'hi' : 'en';
    setLanguageState(valid);
    if (valid === 'hi') {
      setTranslationStatus('idle');
      setTranslationError(null);
    }
    try {
      localStorage.setItem(STORAGE_KEY, valid);
      document.documentElement.lang = valid;
    } catch {
      // ignore
    }
  }, []);

  const toggleLanguage = useCallback(() => {
    setLanguage(language === 'en' ? 'hi' : 'en');
  }, [language, setLanguage]);

  const toggleShowOriginalMedicalText = useCallback(() => {
    setShowOriginalMedicalText((prev) => !prev);
  }, []);

  useEffect(() => {
    try {
      document.documentElement.lang = language;
    } catch {
      // ignore
    }
  }, [language]);

  // Flush queued strings to backend translation service
  const flushQueue = useCallback(async () => {
    const queue = Array.from(pendingBatchRef.current);
    pendingBatchRef.current.clear();
    batchTimeoutRef.current = null;

    if (queue.length === 0) return;

    setIsTranslating(true);
    setTranslationStatus('loading');

    try {
      const translatedList = await translationService.translateBatch(queue, 'en', 'hi');
      const newEntries = {};
      for (let i = 0; i < queue.length; i++) {
        newEntries[queue[i]] = translatedList[i] || queue[i];
      }

      setTranslationMap((prev) => ({
        ...prev,
        ...newEntries
      }));
      setTranslationStatus('ready');
      setTranslationError(null);
    } catch (err) {
      if (err.status === 503) {
        setTranslationStatus('unconfigured');
        setTranslationError('Google Cloud Translation service is unconfigured. Operating in canonical English.');
      } else {
        setTranslationStatus('error');
        setTranslationError(err.message || 'Translation failed. Operating in canonical English.');
      }
    } finally {
      setIsTranslating(false);
    }
  }, []);

  /**
   * Main translation function.
   * Resolves text from canonical English dictionary or direct string.
   * In Hindi mode, looks up runtime translation or enqueues batch translation,
   * returning canonical English in the interim.
   */
  const t = useCallback(
    (pathOrText, params = {}, fallback = '') => {
      if (!pathOrText) return '';

      // Determine the canonical English text
      const canonicalEn = getEnglishTextByPath(pathOrText) || fallback || pathOrText;

      // In English mode or if user requested original medical text, return canonical English
      if (language !== 'hi' || showOriginalMedicalText) {
        return interpolate(canonicalEn, params);
      }

      // Check if translation exists in runtime memory map
      const translated = translationMap[canonicalEn];
      if (translated) {
        return interpolate(translated, params);
      }

      // If translation status is permanently unconfigured, return canonical English without queuing
      if (translationStatus === 'unconfigured') {
        return interpolate(canonicalEn, params);
      }

      // Queue text for runtime translation
      if (typeof canonicalEn === 'string' && canonicalEn.trim().length > 0) {
        pendingBatchRef.current.add(canonicalEn);

        if (!batchTimeoutRef.current) {
          batchTimeoutRef.current = setTimeout(() => {
            flushQueue();
          }, 50);
        }
      }

      // Return canonical English while translation loads
      return interpolate(canonicalEn, params);
    },
    [language, showOriginalMedicalText, translationMap, translationStatus, flushQueue]
  );

  /**
   * Asynchronously translates a dynamic disease object from MedlinePlus / live API.
   * Preserves all clinical structure, bullet arrays, IDs, and source URLs.
   */
  const translateDiseaseAsync = useCallback(
    async (disease) => {
      if (!disease) return null;
      if (language !== 'hi' || showOriginalMedicalText) {
        return disease;
      }

      const cacheKey = `${disease.id || disease.name}_hi`;
      if (diseaseCacheRef.current.has(cacheKey)) {
        return diseaseCacheRef.current.get(cacheKey);
      }

      try {
        const localized = await translationService.translateDiseaseObject(disease, 'hi');
        diseaseCacheRef.current.set(cacheKey, localized);
        setDiseaseTranslationMap((prev) => ({
          ...prev,
          [cacheKey]: localized
        }));
        return localized;
      } catch (err) {
        return {
          ...disease,
          _isMachineTranslated: false,
          _translationError: err.message,
          _original: disease
        };
      }
    },
    [language, showOriginalMedicalText]
  );

  /**
   * Synchronous disease translator.
   * Returns cached translation if ready, or English while queuing background translation.
   */
  const translateDisease = useCallback(
    (disease) => {
      if (!disease) return null;
      if (language !== 'hi' || showOriginalMedicalText) {
        return disease;
      }

      const cacheKey = `${disease.id || disease.name}_hi`;
      if (diseaseTranslationMap[cacheKey]) {
        return diseaseTranslationMap[cacheKey];
      }
      if (diseaseCacheRef.current.has(cacheKey)) {
        return diseaseCacheRef.current.get(cacheKey);
      }

      // Trigger background translation
      translateDiseaseAsync(disease).catch(() => {});

      // Return canonical English until translation resolves
      return disease;
    },
    [language, showOriginalMedicalText, diseaseTranslationMap, translateDiseaseAsync]
  );

  /**
   * Translates a category label dynamically.
   */
  const translateCategory = useCallback(
    (category) => {
      if (!category) return '';
      if (language !== 'hi' || showOriginalMedicalText) return category;
      return t(category);
    },
    [language, showOriginalMedicalText, t]
  );

  /**
   * Translates a sub-category label dynamically.
   */
  const translateSubCategory = useCallback(
    (subCategory) => {
      if (!subCategory) return '';
      if (language !== 'hi' || showOriginalMedicalText) return subCategory;
      return t(subCategory);
    },
    [language, showOriginalMedicalText, t]
  );

  const retryTranslation = useCallback(() => {
    setTranslationStatus('idle');
    setTranslationError(null);
    flushQueue();
  }, [flushQueue]);

  const value = {
    language,
    setLanguage,
    toggleLanguage,
    isHindi: language === 'hi',
    isEnglish: language === 'en',
    t,
    translateDisease,
    translateDiseaseAsync,
    translateCategory,
    translateSubCategory,
    isTranslating,
    translationStatus,
    translationError,
    showOriginalMedicalText,
    setShowOriginalMedicalText,
    toggleShowOriginalMedicalText,
    retryTranslation
  };

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
}

export default LanguageContext;
