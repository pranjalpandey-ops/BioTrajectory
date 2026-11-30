import React from 'react';
import { Languages, Loader2, RefreshCw } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

export default function LanguageSwitcher({ className = '', showLabel = true, compact = false }) {
  const {
    language,
    setLanguage,
    toggleLanguage,
    isHindi,
    isTranslating,
    translationStatus,
    translationError,
    retryTranslation
  } = useLanguage();

  if (compact) {
    return (
      <div className="inline-flex items-center gap-1.5">
        <button
          type="button"
          onClick={toggleLanguage}
          aria-label="Switch between English and Hindi"
          title={isHindi ? 'Switch to English' : 'हिंदी में बदलें'}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all duration-200 cursor-pointer border ${
            isHindi
              ? 'bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 border-cyan-400 shadow-xs shadow-cyan-500/25'
              : 'bg-slate-200/60 dark:bg-slate-800/80 border-slate-300/60 dark:border-slate-700/60 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          } ${className}`}
        >
          {isTranslating ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-950" />
          ) : (
            <Languages className="w-3.5 h-3.5" />
          )}
          <span className="font-mono tracking-wider">{isHindi ? 'HI' : 'EN'}</span>
        </button>

        {isHindi && translationStatus === 'error' && (
          <button
            type="button"
            onClick={retryTranslation}
            title={translationError || 'Translation failed. Click to retry.'}
            className="p-1 rounded-full text-rose-500 hover:bg-rose-500/10 cursor-pointer transition-colors"
            aria-label="Retry translation"
          >
            <RefreshCw className="w-3 h-3" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div className={`inline-flex items-center gap-2 ${className}`}>
      <div
        role="group"
        aria-label="Language selection"
        className="relative inline-flex items-center p-0.5 rounded-full bg-slate-200/60 dark:bg-slate-900/70 border border-slate-300/60 dark:border-slate-800/80 backdrop-blur-md shadow-inner"
      >
        <button
          type="button"
          onClick={() => setLanguage('en')}
          aria-pressed={language === 'en'}
          title="English"
          className={`relative z-10 flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all duration-200 cursor-pointer ${
            language === 'en'
              ? 'bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 font-bold shadow-xs shadow-cyan-500/25 scale-[1.02]'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Languages className={`w-3.5 h-3.5 ${language === 'en' ? 'text-slate-950' : 'text-slate-500 dark:text-slate-400'}`} />
          <span>English</span>
        </button>

        <button
          type="button"
          onClick={() => setLanguage('hi')}
          aria-pressed={language === 'hi'}
          title={
            translationStatus === 'unconfigured'
              ? 'हिंदी (Google Cloud Translation not configured)'
              : 'हिंदी'
          }
          className={`relative z-10 flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all duration-200 cursor-pointer ${
            language === 'hi'
              ? 'bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 font-bold shadow-xs shadow-cyan-500/25 scale-[1.02]'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          {isTranslating ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-950" />
          ) : null}
          <span>हिंदी</span>
        </button>
      </div>

      {isHindi && translationStatus === 'error' && (
        <button
          type="button"
          onClick={retryTranslation}
          title={translationError || 'Translation failed. Click to retry.'}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 text-xs font-semibold cursor-pointer hover:bg-rose-500/25 transition-all"
        >
          <RefreshCw className="w-3 h-3" />
          <span>Retry</span>
        </button>
      )}
    </div>
  );
}
