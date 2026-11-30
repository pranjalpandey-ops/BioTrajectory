import React, { useState, useEffect, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Info,
  CheckCircle2,
  Share2,
  ShieldCheck,
  AlertTriangle,
  Database,
  Camera,
  LogIn,
  Check,
  ExternalLink,
  RefreshCw,
  HelpCircle
} from 'lucide-react';
import { diseaseService } from '../../services/diseaseService';
import { DatasetService } from '../../services/datasetService';
import { getDiseaseImages } from '../../data/diseaseImages';
import { useLanguage } from '../../context/LanguageContext';
import LanguageSwitcher from '../../components/common/LanguageSwitcher';

export default function DiseaseDetailPage() {
  const { id } = useParams();
  const {
    t,
    translateDiseaseAsync,
    translateCategory,
    language,
    isHindi,
    showOriginalMedicalText,
    toggleShowOriginalMedicalText,
    translationStatus
  } = useLanguage();

  // Disease detail state - transient in-memory only, no persistent/localStorage caching
  const [disease, setDisease] = useState(null);
  const [loadingDisease, setLoadingDisease] = useState(true);
  const [diseaseError, setDiseaseError] = useState(null);
  const [localizedDisease, setLocalizedDisease] = useState(null);
  const [isTranslatingDetail, setIsTranslatingDetail] = useState(false);

  // Official WHO surveillance statistics state
  const [selectedCountry, setSelectedCountry] = useState('All');
  const [selectedYear, setSelectedYear] = useState('All');
  const [statsData, setStatsData] = useState(null);
  const [isLoadingStats, setIsLoadingStats] = useState(false);
  const [statsError, setStatsError] = useState(null);
  const [copied, setCopied] = useState(false);

  const isMountedRef = useRef(true);

  // Fetch disease detail on-demand from live source
  const loadDiseaseDetail = React.useCallback(async () => {
    if (!id) return;
    setLoadingDisease(true);
    setDiseaseError(null);

    try {
      const found = await diseaseService.getDiseaseById(id);
      if (isMountedRef.current) {
        setDisease(found);
      }
    } catch (err) {
      console.error('Failed to load live disease detail:', err);
      if (isMountedRef.current) {
        setDiseaseError(err.message || 'Unable to load clinical guide from live medical library.');
      }
    } finally {
      if (isMountedRef.current) {
        setLoadingDisease(false);
      }
    }
  }, [id]);

  useEffect(() => {
    isMountedRef.current = true;
    loadDiseaseDetail();
    return () => {
      isMountedRef.current = false;
    };
  }, [loadDiseaseDetail]);

  // Load live WHO GHO surveillance statistics on demand
  useEffect(() => {
    isMountedRef.current = true;
    if (!disease) return;

    async function loadStats() {
      setIsLoadingStats(true);
      setStatsError(null);
      try {
        const stats = await DatasetService.getDiseaseStatistics(disease.name, {
          country: selectedCountry,
          year: selectedYear
        });
        if (isMountedRef.current) {
          setStatsData(stats);
        }
      } catch (err) {
        console.error('Failed to load WHO statistics:', err);
        if (isMountedRef.current) {
          setStatsError('Unable to load live surveillance data from WHO GHO.');
        }
      } finally {
        if (isMountedRef.current) {
          setIsLoadingStats(false);
        }
      }
    }

    loadStats();
    return () => {
      isMountedRef.current = false;
    };
  }, [disease, selectedCountry, selectedYear]);

  // Translate dynamic disease details on-demand when language is Hindi
  useEffect(() => {
    let active = true;
    if (!disease) {
      setLocalizedDisease(null);
      return;
    }

    if (language === 'hi' && !showOriginalMedicalText) {
      setIsTranslatingDetail(true);
      translateDiseaseAsync(disease)
        .then((translated) => {
          if (active) {
            setLocalizedDisease(translated);
            setIsTranslatingDetail(false);
          }
        })
        .catch(() => {
          if (active) {
            setLocalizedDisease(disease);
            setIsTranslatingDetail(false);
          }
        });
    } else {
      setLocalizedDisease(disease);
      setIsTranslatingDetail(false);
    }

    return () => {
      active = false;
    };
  }, [disease, language, showOriginalMedicalText, translateDiseaseAsync]);

  const handleShare = () => {
    navigator.clipboard?.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // 1. LOADING STATE
  if (loadingDisease) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-24 text-center space-y-6">
        <div className="w-12 h-12 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin mx-auto" />
        <div className="space-y-1">
          <p className="text-[18px] font-semibold text-slate-800 dark:text-slate-200">
            {isHindi ? 'लाइव चिकित्सीय मार्गदर्शिका लोड हो रही है...' : 'Fetching live clinical guide from NIH MedlinePlus...'}
          </p>
          <p className="text-xs text-slate-400">
            {isHindi ? 'यू.एस. नेशनल लाइब्रेरी ऑफ मेडिसिन से डेटा प्राप्त हो रहा है' : 'Querying U.S. National Library of Medicine on demand'}
          </p>
        </div>
      </div>
    );
  }

  // 2. ERROR STATE (Honest error handling, never silent fallback to bundled data)
  if (diseaseError) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 text-center space-y-6">
        <div className="p-8 rounded-3xl glass-card border border-rose-500/30 max-w-lg mx-auto space-y-4">
          <AlertTriangle className="w-12 h-12 text-rose-500 mx-auto" />
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
            {isHindi ? 'डेटा लोड करने में त्रुटि' : 'Live Data Retrieval Failed'}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            {diseaseError}
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              onClick={loadDiseaseDetail}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-bold bg-cyan-400 text-slate-950 cursor-pointer shadow-xs active:scale-95 hover:bg-cyan-300 transition-all"
            >
              <RefreshCw className="w-4 h-4" />
              <span>{isHindi ? 'पुनः प्रयास करें' : 'Retry'}</span>
            </button>
            <Link
              to="/explore"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold glass-card text-slate-800 dark:text-slate-200 hover:border-cyan-500/40"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{isHindi ? 'वापस जाएं' : 'Back to Library'}</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // 3. 404 NOT FOUND STATE
  if (!disease) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-24 text-center space-y-6">
        <h2 className="text-3xl font-extrabold text-slate-900 dark:text-white">
          {isHindi ? 'विषय नहीं मिला' : 'Condition Not Found'}
        </h2>
        <p className="text-[18px] text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          {isHindi
            ? `चिकित्सीय विषय "${id}" लाइव मेडलिनप्लस ज्ञानकोष में उपलब्ध नहीं है।`
            : `The condition "${id}" was not found in the live NIH MedlinePlus knowledgebase.`}
        </p>
        <div className="flex items-center justify-center gap-4 pt-2">
          <Link
            to="/explore"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl text-[16px] font-bold bg-cyan-400 text-slate-950 shadow-md active:scale-95 cursor-pointer hover:bg-cyan-300"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>{isHindi ? 'रोग निर्देशिका पर वापस जाएं' : 'Back to Health Library'}</span>
          </Link>
          <Link
            to="/login"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl text-[16px] font-bold glass-card text-slate-900 dark:text-white hover:border-cyan-500/50 active:scale-95 cursor-pointer"
          >
            <LogIn className="w-5 h-5" />
            <span>{t('nav.login', {}, 'Go to Login')}</span>
          </Link>
        </div>
      </div>
    );
  }

  const localized = localizedDisease || disease;
  const diseaseImages = getDiseaseImages(disease.id);

  const primaryCaption = isHindi && localized?.imageClinicalCaption
    ? localized.imageClinicalCaption
    : diseaseImages.primaryCaption;

  const secondaryCaption = isHindi && localized?.imageDiagCaption
    ? localized.imageDiagCaption
    : diseaseImages.secondaryCaption;

  // Helper component for unprovided sections
  const NotAvailableNotice = ({ sectionName }) => (
    <div className="p-4 rounded-2xl bg-slate-100/70 dark:bg-slate-900/40 text-slate-500 dark:text-slate-400 text-sm italic border border-dashed border-slate-200 dark:border-slate-800 flex items-center gap-2 pl-2 sm:pl-13">
      <HelpCircle className="w-4 h-4 text-slate-400 shrink-0" />
      <span>
        {isHindi
          ? `स्रोत (NIH MedlinePlus) द्वारा "${sectionName}" का विवरण इस स्थिति के लिए अलग से प्रदान नहीं किया गया है।`
          : `Specific ${sectionName.toLowerCase()} details were not provided by the live NIH MedlinePlus source for this condition.`}
      </span>
    </div>
  );

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      
      {/* Navigation Top Bar: Back to Library, Language Switcher, Back to Login & Share */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/explore"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl glass-card text-[14px] font-bold text-slate-700 dark:text-slate-300 hover:text-cyan-600 dark:hover:text-cyan-400 hover:border-cyan-500/40 transition-all cursor-pointer shadow-xs active:scale-95"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t('diseaseDetail.backLink', {}, 'Back to Health Library')}</span>
          </Link>

          <Link
            to="/login"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 text-[14px] font-bold text-cyan-700 dark:text-cyan-300 transition-all cursor-pointer shadow-xs active:scale-95"
          >
            <LogIn className="w-4 h-4" />
            <span>{t('nav.login', {}, 'Back to Login')}</span>
          </Link>
        </div>

        <div className="flex items-center gap-3">
          <LanguageSwitcher />

          <button
            onClick={handleShare}
            className="inline-flex items-center gap-2 text-[13px] font-semibold text-slate-600 dark:text-slate-300 hover:text-cyan-600 dark:hover:text-white px-4 py-2.5 rounded-xl glass-card cursor-pointer active:scale-95 transition-all shadow-xs"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Share2 className="w-4 h-4 text-cyan-500" />}
            <span>{copied ? (isHindi ? 'लिंक कॉपी हो गया!' : 'Link Copied!') : (isHindi ? 'शेयर करें' : 'Share Guide')}</span>
          </button>
        </div>
      </div>

      {/* Machine Translation Disclaimer & View Original Medical Text Toggle */}
      {isHindi && (
        <div className="p-4 sm:p-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-start sm:items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
            <span>
              {isTranslatingDetail
                ? 'गूगल क्लाउड ट्रांसलेशन द्वारा सामग्री अनुवादित की जा रही है...'
                : 'मशीनी अनुवाद (Google Cloud Translation): यह क्लिनिकल जानकारी स्वचालित रूप से अनुवादित की गई है। सटीक चिकित्सीय मार्गदर्शन हेतु योग्य चिकित्सक से पुष्टि करें।'}
            </span>
          </div>
          <button
            type="button"
            onClick={toggleShowOriginalMedicalText}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-950 dark:text-amber-100 font-semibold text-xs transition-colors shrink-0 cursor-pointer self-start sm:self-auto"
          >
            {showOriginalMedicalText
              ? 'हिंदी अनुवाद देखें'
              : 'मूल अंग्रेज़ी देखें (Original English)'}
          </button>
        </div>
      )}

      {/* Main Header Banner with Hero Accent */}
      <div className="p-8 sm:p-10 rounded-3xl glass-card border border-cyan-500/25 shadow-xl space-y-5 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-cyan-500/10 blur-[100px] pointer-events-none rounded-full" />
        
        <div className="flex flex-wrap items-center gap-3 relative z-10">
          <span className="text-[13px] font-bold px-3.5 py-1 rounded-xl bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30">
            {translateCategory(localized.categoryGroup)}
          </span>
          {localized.medicalName && (
            <span className="text-[13px] text-slate-500 dark:text-slate-400 italic">
              {isHindi ? 'चिकित्सीय नाम (Medical term):' : 'Medical term:'}{' '}
              <strong className="font-semibold not-italic text-slate-700 dark:text-slate-300">
                {localized.medicalName}
              </strong>
            </span>
          )}
          <span className="text-xs px-2.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 font-semibold ml-auto">
            Live NIH MedlinePlus
          </span>
        </div>

        <h1 className="text-4xl sm:text-5xl font-extrabold text-slate-900 dark:text-white tracking-tight relative z-10">
          {localized.name}
        </h1>

        <p className="text-[18px] sm:text-[20px] text-slate-700 dark:text-slate-200 leading-relaxed font-normal relative z-10 max-w-3xl">
          {localized.shortDescription}
        </p>

        {disease.sourceUrl && (
          <div className="pt-2 relative z-10 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>{isHindi ? 'आधिकारिक स्रोत:' : 'Source:'}</span>
            <a
              href={disease.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-cyan-600 dark:text-cyan-400 hover:underline inline-flex items-center gap-1 font-semibold"
            >
              <span>{disease.source || 'U.S. National Library of Medicine (NIH / MedlinePlus)'}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        )}
      </div>

      {/* VISUAL CLINICAL GUIDE & RELATED PICTURES */}
      {diseaseImages && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-slate-900 dark:text-white">
              <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-600 dark:text-cyan-400">
                <Camera className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-bold">
                  {t('diseaseDetail.relatedPictures', {}, 'Related Clinical & Health Pictures')}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t('diseaseDetail.relatedPicturesDesc', {}, 'Visual depictions of clinical presentations, medical tests, and healthy habits')}
                </p>
              </div>
            </div>
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
              {translateCategory(diseaseImages.badge || localized.categoryGroup)}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Picture 1: Clinical / Patient Presentation */}
            <div className="rounded-3xl glass-card border border-slate-200 dark:border-slate-800 overflow-hidden shadow-lg group hover:border-cyan-500/40 transition-all">
              <div className="relative aspect-video w-full overflow-hidden bg-slate-100 dark:bg-slate-900">
                <img
                  src={diseaseImages.primaryImage}
                  alt={diseaseImages.primaryAlt || localized.name}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  loading="lazy"
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = 'https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&w=1000&q=80';
                  }}
                />
                <div className="absolute top-3 left-3 px-3 py-1 rounded-full bg-slate-900/80 backdrop-blur-md text-[11px] font-bold text-white border border-white/20">
                  {diseaseImages.isSpecificPhoto === false
                    ? (isHindi ? 'सामान्य संदर्भ' : 'General Reference')
                    : (isHindi ? 'नैदानिक अवलोकन' : 'Clinical Overview')}
                </div>
              </div>
              <div className="p-4 space-y-1.5">
                <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                  <span>{localized.name} — {isHindi ? 'नैदानिक प्रस्तुति' : 'Clinical Presentation'}</span>
                </p>
                <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {primaryCaption}
                </p>
              </div>
            </div>

            {/* Picture 2: Diagnostic Testing & Prevention */}
            <div className="rounded-3xl glass-card border border-slate-200 dark:border-slate-800 overflow-hidden shadow-lg group hover:border-cyan-500/40 transition-all">
              <div className="relative aspect-video w-full overflow-hidden bg-slate-100 dark:bg-slate-900">
                <img
                  src={diseaseImages.secondaryImage}
                  alt={diseaseImages.secondaryAlt || `${localized.name} test`}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  loading="lazy"
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = 'https://images.unsplash.com/photo-1579684385127-1ef15d508118?auto=format&fit=crop&w=1000&q=80';
                  }}
                />
                <div className="absolute top-3 left-3 px-3 py-1 rounded-full bg-cyan-900/80 backdrop-blur-md text-[11px] font-bold text-cyan-200 border border-cyan-400/30">
                  {diseaseImages.isSpecificPhoto === false
                    ? (isHindi ? 'सामान्य देखभाल' : 'General Care')
                    : (isHindi ? 'जांच एवं रोकथाम' : 'Diagnosis & Prevention')}
                </div>
              </div>
              <div className="p-4 space-y-1.5">
                <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span>{isHindi ? 'परीक्षण एवं स्व-देखभाल दृष्टिकोण' : 'Testing & Self-Care Approach'}</span>
                </p>
                <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {secondaryCaption}
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Critical Sign / Symptom Notice */}
      {disease.isSymptomSign && (
        <div className="p-6 rounded-3xl bg-cyan-500/10 border-2 border-cyan-500/30 flex items-start gap-4 text-[16px] text-slate-900 dark:text-slate-100 leading-relaxed shadow-xs">
          <AlertTriangle className="w-7 h-7 text-cyan-600 dark:text-cyan-400 shrink-0 mt-0.5" />
          <div className="space-y-1.5">
            <h3 className="font-bold text-lg text-cyan-800 dark:text-cyan-300">
              {isHindi ? 'लक्षण बनाम बीमारी की समझ' : 'Understanding Symptoms vs Diseases'}
            </h3>
            <p className="text-slate-700 dark:text-slate-300">
              {disease.symptomNotice}
            </p>
          </div>
        </div>
      )}

      {/* Non-Diagnostic Disclaimer */}
      <div className="p-5 rounded-2xl bg-cyan-50/90 dark:bg-[#251A11] border border-cyan-300/80 dark:border-cyan-800/60 flex items-start gap-3.5 text-sm text-slate-800 dark:text-slate-200 leading-relaxed shadow-xs">
        <Info className="w-5 h-5 text-cyan-700 dark:text-cyan-400 shrink-0 mt-0.5" />
        <p className="font-medium">
          <strong>{isHindi ? 'चिकित्सीय सूचना:' : 'Medical Notice:'}</strong>{' '}
          {t('common.medicalDisclaimerNotice', {}, 'This guide is for educational understanding and personal tracking. It does not provide an individual medical diagnosis. Always consult a qualified doctor for health advice and treatment.')}
        </p>
      </div>

      {/* 8 COMPREHENSIVE SECTIONS (Normalized from live source) */}
      <div className="space-y-8">
        
        {/* 1. What is it? */}
        <section className="p-8 rounded-3xl glass-card space-y-4">
          <div className="flex items-center gap-3 text-slate-900 dark:text-white">
            <div className="w-10 h-10 rounded-2xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 flex items-center justify-center font-bold">
              1
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold">
              {t('diseaseDetail.sectionWhatIsIt', {}, 'What is it?')}
            </h2>
          </div>
          {disease.isAvailable?.whatIsIt !== false && localized.whatIsIt ? (
            <p className="text-[17px] text-slate-700 dark:text-slate-200 leading-relaxed pl-2 sm:pl-13">
              {localized.whatIsIt}
            </p>
          ) : (
            <NotAvailableNotice sectionName="What is it" />
          )}
        </section>

        {/* 2. Why does it happen? (Causes / Triggers) */}
        <section className="p-8 rounded-3xl glass-card space-y-4">
          <div className="flex items-center gap-3 text-slate-900 dark:text-white">
            <div className="w-10 h-10 rounded-2xl bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold">
              2
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold">
              {t('diseaseDetail.sectionWhyHappens', {}, 'Why does it happen?')}
            </h2>
          </div>
          {disease.isAvailable?.whyDoesItHappen !== false && Array.isArray(localized.whyDoesItHappen) && localized.whyDoesItHappen.length > 0 ? (
            <ul className="space-y-3 pl-2 sm:pl-13">
              {localized.whyDoesItHappen.map((item, idx) => (
                <li key={idx} className="flex items-start gap-3 text-[16px] text-slate-700 dark:text-slate-300 leading-relaxed">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-500 shrink-0 mt-2" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          ) : (
            <NotAvailableNotice sectionName="Causes and etiology" />
          )}
        </section>

        {/* 3. Signs you may notice (Symptoms) */}
        <section className="p-8 rounded-3xl glass-card space-y-4">
          <div className="flex items-center gap-3 text-slate-900 dark:text-white">
            <div className="w-10 h-10 rounded-2xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 flex items-center justify-center font-bold">
              3
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold">
              {t('diseaseDetail.sectionSigns', {}, 'Signs and symptoms you may notice')}
            </h2>
          </div>
          {disease.isAvailable?.signsYouMayNotice !== false && Array.isArray(localized.signsYouMayNotice) && localized.signsYouMayNotice.length > 0 ? (
            <ul className="space-y-3 pl-2 sm:pl-13">
              {localized.signsYouMayNotice.map((sign, idx) => (
                <li key={idx} className="flex items-start gap-3 text-[16px] text-slate-700 dark:text-slate-300 leading-relaxed">
                  <span className="w-2.5 h-2.5 rounded-full bg-cyan-500 shrink-0 mt-2" />
                  <span>{sign}</span>
                </li>
              ))}
            </ul>
          ) : (
            <NotAvailableNotice sectionName="Signs and symptoms" />
          )}
        </section>

        {/* 4. How does it spread, if applicable? */}
        <section className="p-8 rounded-3xl glass-card space-y-4">
          <div className="flex items-center gap-3 text-slate-900 dark:text-white">
            <div className="w-10 h-10 rounded-2xl bg-purple-500/15 text-purple-600 dark:text-purple-400 flex items-center justify-center font-bold">
              4
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold">
              {t('diseaseDetail.sectionHowSpreads', {}, 'How does it spread, if applicable?')}
            </h2>
          </div>
          {disease.isAvailable?.howDoesItSpread !== false && localized.howDoesItSpread && !localized.howDoesItSpread.includes('not applicable') ? (
            <p className="text-[17px] text-slate-700 dark:text-slate-200 leading-relaxed pl-2 sm:pl-13">
              {localized.howDoesItSpread}
            </p>
          ) : (
            <div className="p-4 rounded-2xl bg-slate-100/70 dark:bg-slate-900/40 text-slate-500 dark:text-slate-400 text-sm italic border border-dashed border-slate-200 dark:border-slate-800 flex items-center gap-2 pl-2 sm:pl-13">
              <Info className="w-4 h-4 text-slate-400 shrink-0" />
              <span>
                {isHindi
                  ? 'यह स्थिति व्यक्ति-से-व्यक्ति में संक्रामक नहीं है अथवा स्रोत द्वारा संचरण विवरण लागू नहीं है।'
                  : 'Transmission details not applicable (non-communicable condition) or not provided by the medical source.'}
              </span>
            </div>
          )}
        </section>

        {/* 5. Who may be at risk? */}
        <section className="p-8 rounded-3xl glass-card space-y-4">
          <div className="flex items-center gap-3 text-slate-900 dark:text-white">
            <div className="w-10 h-10 rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center font-bold">
              5
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold">
              {t('diseaseDetail.sectionWhoRisk', {}, 'Who may be at higher risk?')}
            </h2>
          </div>
          {disease.isAvailable?.whoIsAtRisk !== false && Array.isArray(localized.whoIsAtRisk) && localized.whoIsAtRisk.length > 0 ? (
            <ul className="space-y-3 pl-2 sm:pl-13">
              {localized.whoIsAtRisk.map((risk, idx) => (
                <li key={idx} className="flex items-start gap-3 text-[16px] text-slate-700 dark:text-slate-300 leading-relaxed">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0 mt-2" />
                  <span>{risk}</span>
                </li>
              ))}
            </ul>
          ) : (
            <NotAvailableNotice sectionName="Risk factors" />
          )}
        </section>

        {/* 6. How can you reduce the risk / Prevention & Care */}
        <section className="p-8 rounded-3xl glass-card space-y-4">
          <div className="flex items-center gap-3 text-slate-900 dark:text-white">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold">
              6
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold">
              {t('diseaseDetail.sectionHowReduceRisk', {}, 'How can you reduce the risk?')}
            </h2>
          </div>
          {disease.isAvailable?.howToReduceRisk !== false && Array.isArray(localized.howToReduceRisk) && localized.howToReduceRisk.length > 0 ? (
            <ul className="space-y-3 pl-2 sm:pl-13">
              {localized.howToReduceRisk.map((step, idx) => (
                <li key={idx} className="flex items-start gap-3 text-[16px] text-slate-700 dark:text-slate-300 leading-relaxed">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0 mt-2" />
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          ) : (
            <NotAvailableNotice sectionName="Prevention and reduction steps" />
          )}
        </section>

        {/* 7. When should you visit a doctor */}
        <section className="p-8 rounded-3xl glass-card space-y-4">
          <div className="flex items-center gap-3 text-slate-900 dark:text-white">
            <div className="w-10 h-10 rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center font-bold">
              7
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold">
              {t('diseaseDetail.sectionWhenDoctor', {}, 'When should you visit a doctor?')}
            </h2>
          </div>
          {disease.isAvailable?.whenToSeeDoctor !== false && Array.isArray(localized.whenToSeeDoctor) && localized.whenToSeeDoctor.length > 0 ? (
            <ul className="space-y-3 pl-2 sm:pl-13">
              {localized.whenToSeeDoctor.map((warning, idx) => (
                <li key={idx} className="flex items-start gap-3 text-[16px] text-slate-700 dark:text-slate-300 leading-relaxed">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0 mt-2" />
                  <span>{warning}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-slate-700 dark:text-slate-300 text-sm pl-2 sm:pl-13">
              <span>
                {isHindi
                  ? 'सामान्य चिकित्सीय नियम: यदि लक्षण तीव्र हों, सांस लेने में कठिनाई हो, तेज़ बुखार रहे, या 48 घंटों में सुधार न हो तो तुरंत डॉक्टर से संपर्क करें।'
                  : 'General clinical guidance: Seek immediate professional medical evaluation if symptoms worsen, high fever persists, breathing becomes labored, or acute pain develops.'}
              </span>
            </div>
          )}
        </section>

        {/* 8. How common is it? (Prevalence) */}
        <section className="p-8 rounded-3xl glass-card space-y-4">
          <div className="flex items-center gap-3 text-slate-900 dark:text-white">
            <div className="w-10 h-10 rounded-2xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 flex items-center justify-center font-bold">
              8
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold">
              {t('diseaseDetail.sectionHowCommon', {}, 'How common is it?')}
            </h2>
          </div>
          {disease.isAvailable?.howCommonIsIt !== false && localized.howCommonIsIt && !localized.howCommonIsIt.includes('not provided') ? (
            <p className="text-[17px] text-slate-700 dark:text-slate-200 leading-relaxed pl-2 sm:pl-13">
              {localized.howCommonIsIt}
            </p>
          ) : (
            <NotAvailableNotice sectionName="Prevalence and epidemiology" />
          )}
        </section>

        {/* Medically Verified References */}
        <section className="p-8 rounded-3xl glass-card space-y-3">
          <h3 className="text-xl font-bold text-slate-900 dark:text-white">
            {t('diseaseDetail.sectionSources', {}, 'Medically Verified References')}
          </h3>
          <ul className="space-y-2 text-[15px] text-slate-600 dark:text-slate-400">
            {Array.isArray(localized.reliableSources) && localized.reliableSources.map((source, idx) => (
              <li key={idx} className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-cyan-500 shrink-0" />
                <span>{source}</span>
              </li>
            ))}
          </ul>
          {disease.sourceUrl && (
            <div className="pt-2">
              <a
                href={disease.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs text-cyan-600 dark:text-cyan-400 font-semibold hover:underline"
              >
                <span>{isHindi ? 'एनआईएच मेडलिनप्लस पर मूल विषय पृष्ठ देखें' : 'View original topic on NIH MedlinePlus'}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}
        </section>

        {/* OFFICIAL DATASETS & REGIONAL SURVEILLANCE INTEGRATION (WHO GHO LIVE) */}
        <section className="p-8 rounded-3xl glass-card space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-cyan-600 dark:text-cyan-400 text-sm font-bold uppercase tracking-wider">
                <Database className="w-4 h-4" />
                <span>{isHindi ? 'आधिकारिक WHO निगरानी आंकड़े' : 'Official WHO Surveillance Statistics'}</span>
              </div>
              <h3 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                {isHindi ? `${localized.name} के लाइव महामारी आंकड़े` : `Live Surveillance for ${disease.name}`}
              </h3>
            </div>

            {/* Regional Filters */}
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={selectedCountry}
                onChange={e => setSelectedCountry(e.target.value)}
                className="py-2.5 px-3.5 rounded-xl bg-slate-50 dark:bg-[#1F150E] border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
              >
                <option value="All">{isHindi ? 'सभी क्षेत्र (All Regions)' : 'All Regions'}</option>
                <option value="India">India (IND)</option>
                <option value="United States">United States (USA)</option>
                <option value="United Kingdom">United Kingdom (GBR)</option>
                <option value="Brazil">Brazil (BRA)</option>
                <option value="South Africa">South Africa (ZAF)</option>
              </select>

              <select
                value={selectedYear}
                onChange={e => setSelectedYear(e.target.value)}
                className="py-2.5 px-3.5 rounded-xl bg-slate-50 dark:bg-[#1F150E] border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
              >
                <option value="All">{isHindi ? 'सभी वर्ष' : 'All Years'}</option>
                <option value="2023">2023</option>
                <option value="2022">2022</option>
                <option value="2021">2021</option>
                <option value="2020">2020</option>
              </select>
            </div>
          </div>

          {/* Dataset Results View */}
          {isLoadingStats ? (
            <p className="text-[16px] text-slate-400 py-6 text-center">
              {isHindi ? 'WHO ग्लोबल हेल्थ ऑब्जर्वेटरी से लाइव आंकड़े लोड हो रहे हैं...' : 'Querying live observations from WHO Global Health Observatory...'}
            </p>
          ) : statsError ? (
            <div className="p-8 text-center rounded-2xl bg-slate-50/80 dark:bg-[#1F150E]/80 border border-slate-200 dark:border-slate-800 space-y-2">
              <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" />
              <p className="text-[16px] font-bold text-slate-900 dark:text-white">
                {isHindi ? 'निगरानी आंकड़े लोड नहीं हो सके।' : 'Surveillance indicators temporarily unavailable.'}
              </p>
              <p className="text-[14px] text-slate-500 dark:text-slate-400">
                {statsError}
              </p>
            </div>
          ) : statsData && !statsData.hasData ? (
            <div className="p-8 text-center rounded-2xl bg-slate-50/80 dark:bg-[#1F150E]/80 border border-slate-200 dark:border-slate-800 space-y-2">
              <Info className="w-8 h-8 text-cyan-500 mx-auto" />
              <p className="text-[16px] font-bold text-slate-900 dark:text-white">
                {isHindi ? 'इस क्षेत्र के लिए विश्वसनीय आंकड़े वर्तमान में अनुपलब्ध हैं।' : 'Reliable statistics are currently unavailable for this region.'}
              </p>
              <p className="text-[14px] text-slate-500 dark:text-slate-400">
                {isHindi
                  ? 'चुने गए क्षेत्र एवं वर्ष संयोजन के लिए WHO ग्लोबल हेल्थ ऑब्जर्वेटरी में आधिकारिक रिकॉर्ड उपलब्ध नहीं है।'
                  : 'Official surveillance data has not been recorded by WHO GHO for this specific disease, country, and year combination.'}
              </p>
            </div>
          ) : statsData && statsData.datasets.length > 0 ? (
            <div className="space-y-4">
              {statsData.datasets.map(ds => (
                <div key={ds.id} className="p-5 rounded-2xl glass-card border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-cyan-500/20 text-cyan-600 dark:text-cyan-400">
                      {ds.source}
                    </span>
                    <span className="text-xs text-slate-400 font-mono">
                      {ds.spatialDim} {ds.timeDim ? `(${ds.timeDim})` : ''}
                    </span>
                  </div>
                  <h4 className="text-base font-bold text-slate-900 dark:text-white">{ds.title}</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{ds.definition}</p>

                  <div className="pt-2 flex items-center justify-between border-t border-slate-100 dark:border-slate-800">
                    <div>
                      <span className="text-xs text-slate-400 uppercase font-semibold">{ds.metricType}: </span>
                      {ds.hasValue === false || ds.value === null ? (
                        <span className="text-sm font-bold text-amber-600 dark:text-amber-400">
                          {isHindi ? 'आंकड़े अनुपलब्ध' : 'Statistic Not Available'}
                        </span>
                      ) : ds.isZero ? (
                        <span className="text-base font-bold text-slate-900 dark:text-white">
                          0 <span className="text-xs font-normal text-slate-400">(0 reported cases / zero value)</span>
                        </span>
                      ) : (
                        <span className="text-lg font-extrabold text-cyan-600 dark:text-cyan-400">
                          {Number(ds.value).toLocaleString()} <span className="text-xs font-normal text-slate-400">{ds.unit}</span>
                        </span>
                      )}
                    </div>

                    <a
                      href={ds.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-cyan-600 dark:text-cyan-400 font-semibold hover:underline"
                    >
                      <span>WHO Metadata</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-8 text-center rounded-2xl bg-slate-50/80 dark:bg-[#1F150E]/80 border border-slate-200 dark:border-slate-800 space-y-2">
              <Info className="w-8 h-8 text-cyan-500 mx-auto" />
              <p className="text-[16px] font-bold text-slate-900 dark:text-white">
                {isHindi ? 'इस क्षेत्र के लिए आंकड़े अनुपलब्ध हैं।' : 'Reliable statistics are currently unavailable for this region.'}
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Bottom Navigation & Call to Action */}
      <div className="p-8 sm:p-10 rounded-3xl glass-card border border-cyan-500/30 shadow-xl space-y-6 text-center">
        <div className="max-w-xl mx-auto space-y-2">
          <h3 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {isHindi ? 'अपने स्वास्थ्य रिकॉर्ड को ट्रैक एवं मॉनिटर करें' : 'Track and Monitor Your Health Records'}
          </h3>
          <p className="text-[15px] text-slate-600 dark:text-slate-300 leading-relaxed">
            {isHindi
              ? 'बायोट्रैजेक्टरी में साइन इन करके अपना दैनिक रक्तचाप, ग्लूकोज और टेस्ट रिपोर्ट दर्ज करें।'
              : 'Sign in to BioTrajectory to log your daily blood pressure, blood glucose, and test reports with intelligent AI insights.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-4">
          <Link
            to="/login"
            className="inline-flex items-center gap-2 px-8 py-3.5 rounded-2xl text-[16px] font-bold bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 hover:from-cyan-300 hover:to-blue-400 transition-all shadow-md shadow-cyan-500/25 active:scale-95 cursor-pointer"
          >
            <LogIn className="w-5 h-5" />
            <span>{t('nav.login', {}, 'Back to Login Page')}</span>
          </Link>

          <Link
            to="/explore"
            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl text-[16px] font-bold glass-card text-slate-800 dark:text-white hover:border-cyan-500/50 transition-all cursor-pointer active:scale-95"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>{isHindi ? 'सभी स्वास्थ्य विषयों पर वापस जाएं' : 'Back to All Health Topics'}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
