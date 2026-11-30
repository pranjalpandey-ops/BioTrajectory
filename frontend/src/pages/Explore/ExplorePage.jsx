import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  ArrowRight,
  Info,
  Database,
  AlertTriangle,
  ExternalLink,
  RefreshCw,
  Sparkles
} from 'lucide-react';
import { diseaseService } from '../../services/diseaseService';
import { DatasetService } from '../../services/datasetService';
import { getDiseaseImages } from '../../data/diseaseImages';
import { useLanguage } from '../../context/LanguageContext';

export default function ExplorePage() {
  const { t, translateDisease, translateCategory, isHindi } = useLanguage();
  const [activeTab, setActiveTab] = useState('library'); // 'library' or 'datasets'

  // Search and filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPrimaryCategory, setSelectedPrimaryCategory] = useState('All Conditions');

  // Live on-demand disease search state (transient in-memory only)
  const [diseases, setDiseases] = useState([]);
  const [primaryCategories, setPrimaryCategories] = useState(['All Conditions']);
  const [isLoadingDiseases, setIsLoadingDiseases] = useState(false);
  const [diseaseError, setDiseaseError] = useState(null);
  const [hasSearched, setHasSearched] = useState(false);

  // Dataset explorer filter state (live WHO GHO data)
  const [datasetSearch, setDatasetSearch] = useState('');
  const [selectedCountry, setSelectedCountry] = useState('All');
  const [selectedYear, setSelectedYear] = useState('All');
  const [selectedMetric, setSelectedMetric] = useState('All');
  const [datasetsList, setDatasetsList] = useState([]);
  const [isLoadingDatasets, setIsLoadingDatasets] = useState(false);
  const [datasetError, setDatasetError] = useState(null);

  const abortControllerRef = useRef(null);
  const isMountedRef = useRef(true);

  // Suggested keywords for instant discovery
  const suggestedTerms = diseaseService.getSuggestedSearchTerms();

  // On-demand search against live medical source (or default normal diseases when query is empty)
  const executeSearch = React.useCallback(async (query = '', category = 'All Conditions') => {
    const q = (query || '').trim();

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();

    setIsLoadingDiseases(true);
    setDiseaseError(null);
    setHasSearched(Boolean(q));

    try {
      const data = await diseaseService.searchDiseases(q, {
        category,
        retmax: 25,
        signal: abortControllerRef.current.signal
      });

      if (isMountedRef.current) {
        setDiseases(Array.isArray(data.diseases) ? data.diseases : []);
        if (Array.isArray(data.primary_categories) && data.primary_categories.length > 0) {
          setPrimaryCategories(data.primary_categories);
        } else {
          setPrimaryCategories(['All Conditions']);
        }
      }
    } catch (err) {
      if (err.name === 'AbortError') return;
      console.error('Live medical search error:', err);
      if (isMountedRef.current) {
        setDiseaseError(err.message || 'Unable to connect to the live medical data service. Please retry.');
      }
    } finally {
      if (isMountedRef.current) {
        setIsLoadingDiseases(false);
      }
    }
  }, []);

  // Debounced search trigger as user types, or load normal diseases when empty
  useEffect(() => {
    isMountedRef.current = true;
    if (!searchQuery.trim()) {
      executeSearch('', selectedPrimaryCategory);
      return;
    }

    const timer = setTimeout(() => {
      if (searchQuery.trim().length >= 2) {
        executeSearch(searchQuery, selectedPrimaryCategory);
      }
    }, 400);

    return () => {
      clearTimeout(timer);
    };
  }, [searchQuery, selectedPrimaryCategory, executeSearch]);

  // Live WHO Surveillance Datasets search
  const fetchDatasets = React.useCallback(async () => {
    setIsLoadingDatasets(true);
    setDatasetError(null);
    try {
      const results = await DatasetService.searchDatasets(datasetSearch || 'Malaria', {
        country: selectedCountry,
        year: selectedYear,
        metricType: selectedMetric
      });
      if (isMountedRef.current) {
        setDatasetsList(results);
      }
    } catch (err) {
      console.error('Failed to load live datasets:', err);
      if (isMountedRef.current) {
        setDatasetError('Unable to retrieve surveillance datasets from WHO GHO. Please check network and retry.');
      }
    } finally {
      if (isMountedRef.current) {
        setIsLoadingDatasets(false);
      }
    }
  }, [datasetSearch, selectedCountry, selectedYear, selectedMetric]);

  useEffect(() => {
    if (activeTab === 'datasets') {
      fetchDatasets();
    }
  }, [activeTab, fetchDatasets]);

  // Filter diseases by category if user changes selected category
  const displayedDiseases = React.useMemo(() => {
    if (selectedPrimaryCategory === 'All Conditions') {
      return diseases;
    }
    return diseases.filter(d =>
      d.categoryGroup?.toLowerCase() === selectedPrimaryCategory.toLowerCase() ||
      (Array.isArray(d.groupNames) && d.groupNames.some(g => g.toLowerCase() === selectedPrimaryCategory.toLowerCase()))
    );
  }, [diseases, selectedPrimaryCategory]);

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12 space-y-10">
      
      {/* Header Banner */}
      <div className="space-y-2 max-w-3xl">
        <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
          {t('explore.title', {}, 'Disease Guide')}
        </h1>
      </div>

      {/* Main View Mode Selector (Library vs Official Datasets) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="flex items-center gap-2 p-1.5 rounded-2xl glass-card text-[15px] font-semibold w-fit shadow-xs">
          <button
            onClick={() => setActiveTab('library')}
            className={`px-5 py-2.5 rounded-xl transition-all cursor-pointer ${
              activeTab === 'library'
                ? 'bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 font-bold shadow-xs active:scale-95'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t('Disease Information Library')}
          </button>
          <button
            onClick={() => setActiveTab('datasets')}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl transition-all cursor-pointer ${
              activeTab === 'datasets'
                ? 'bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 font-bold shadow-xs active:scale-95'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Database className="w-4 h-4" />
            <span>{t('Official Health Datasets')}</span>
          </button>
        </div>

        <span className="text-[14px] text-slate-500 dark:text-slate-400">
          {activeTab === 'library'
            ? 'Clinical Data: NIH MedlinePlus Web Service'
            : 'Surveillance Data: WHO GHO OData API'}
        </span>
      </div>

      {/* TAB 1: DISEASE INFORMATION LIBRARY */}
      {activeTab === 'library' && (
        <div className="space-y-8">
          
          {/* Important Symptom Notice */}
          <div className="p-5 rounded-3xl bg-cyan-500/10 border border-cyan-500/25 flex items-start gap-4 text-[15px] text-slate-800 dark:text-slate-200 leading-relaxed shadow-xs">
            <AlertTriangle className="w-6 h-6 text-cyan-600 dark:text-cyan-400 shrink-0 mt-0.5" />
            <div>
              <strong className="font-bold text-cyan-800 dark:text-cyan-300">
                {t('Important Medical Context:')}
              </strong>{' '}
              {t('Fever, cough, and jaundice are natural warning signs of an underlying condition (like an infection, allergy, or liver issue), rather than diseases by themselves. Always look for the root cause with a healthcare provider.')}
            </div>
          </div>

          {/* Search Bar */}
          <div className="space-y-3">
            <div className="relative max-w-2xl">
              <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-6 h-6 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    executeSearch(searchQuery, selectedPrimaryCategory);
                  }
                }}
                placeholder={t('explore.searchPlaceholder', {}, 'Search for a disease, medical condition, or symptom (e.g. Asthma, Dengue)...')}
                className="w-full pl-14 pr-24 py-4 rounded-2xl glass-card text-[17px] text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500/60 shadow-sm transition-all"
              />
              <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2">
                {searchQuery && (
                  <button
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedPrimaryCategory('All Conditions');
                      executeSearch('', 'All Conditions');
                    }}
                    className="text-[13px] font-semibold text-slate-400 hover:text-slate-700 dark:hover:text-white px-2 py-1 cursor-pointer"
                  >
                    {t('explore.clearSearch', {}, 'Clear')}
                  </button>
                )}
                <button
                  onClick={() => executeSearch(searchQuery, selectedPrimaryCategory)}
                  disabled={isLoadingDiseases || !searchQuery.trim()}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-cyan-400 text-slate-950 disabled:opacity-50 hover:bg-cyan-300 transition-all cursor-pointer"
                >
                  {isLoadingDiseases ? '...' : t('Search')}
                </button>
              </div>
            </div>

            {/* Suggested Popular Search Chips */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-cyan-500" />
                <span>{t('Popular searches:')}</span>
              </span>
              {suggestedTerms.map(term => (
                <button
                  key={term}
                  onClick={() => {
                    setSearchQuery(term);
                    executeSearch(term, selectedPrimaryCategory);
                  }}
                  className="px-3 py-1 rounded-full text-xs font-medium bg-slate-100 hover:bg-cyan-500/15 dark:bg-slate-800 dark:hover:bg-cyan-500/20 text-slate-700 dark:text-slate-300 hover:text-cyan-600 dark:hover:text-cyan-400 border border-slate-200/80 dark:border-slate-700/80 transition-all cursor-pointer"
                >
                  {term}
                </button>
              ))}
            </div>
          </div>

          {/* Disease Cards Grid / Loading / Error / Empty State */}
          <div className="space-y-6">
            
            {/* Header info count */}
            {!isLoadingDiseases && !diseaseError && displayedDiseases.length > 0 && (
              <div className="flex items-center justify-between">
                <p className="text-[15px] text-slate-500 dark:text-slate-400 font-medium">
                  {hasSearched
                    ? t('Showing {count} live results from NIH MedlinePlus', { count: displayedDiseases.length })
                    : t('explore.commonTitle', {}, 'Common Health Conditions')}
                </p>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  {hasSearched ? t('On-Demand Medical API') : t('Verified Medical Guide')}
                </span>
              </div>
            )}

            {/* Loading State */}
            {isLoadingDiseases && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {[...Array(6)].map((_, i) => (
                  <div key={i} className="glass-card rounded-3xl p-6 space-y-4 animate-pulse border border-slate-200 dark:border-slate-800">
                    <div className="w-full h-48 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
                    <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/3" />
                    <div className="h-6 bg-slate-200 dark:bg-slate-800 rounded w-3/4" />
                    <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-full" />
                    <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-2/3" />
                  </div>
                ))}
              </div>
            )}

            {/* Error State */}
            {diseaseError && !isLoadingDiseases && (
              <div className="p-12 text-center rounded-3xl glass-card space-y-4 border border-rose-500/30">
                <AlertTriangle className="w-12 h-12 text-rose-500 mx-auto" />
                <h3 className="text-2xl font-bold text-slate-900 dark:text-white">
                  {t('Unable to Retrieve Live Medical Data')}
                </h3>
                <p className="text-[16px] text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  {diseaseError}
                </p>
                <div className="pt-2">
                  <button
                    onClick={() => executeSearch(searchQuery, selectedPrimaryCategory)}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-[15px] font-bold bg-cyan-400 text-slate-950 cursor-pointer shadow-xs active:scale-95 hover:bg-cyan-300 transition-all"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>{t('Retry Live Search')}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Empty Search Results State */}
            {hasSearched && !isLoadingDiseases && !diseaseError && displayedDiseases.length === 0 && (
              <div className="p-12 text-center rounded-3xl glass-card space-y-4">
                <Info className="w-10 h-10 text-cyan-500 dark:text-cyan-400 mx-auto" />
                <h3 className="text-2xl font-bold text-slate-900 dark:text-white">
                  {t('explore.noResults', {}, 'No medical topics found')}
                </h3>
                <p className="text-[16px] text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  {t('No medical records matched "{searchQuery}" in the live NIH MedlinePlus library. Try a different clinical term or broader keyword.', { searchQuery })}
                </p>
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedPrimaryCategory('All Conditions');
                    executeSearch('', 'All Conditions');
                  }}
                  className="px-6 py-2.5 rounded-xl text-[15px] font-bold bg-cyan-400 text-slate-950 cursor-pointer shadow-xs active:scale-95 hover:bg-cyan-300 transition-all"
                >
                  {t('explore.clearSearch', {}, 'Reset & Show Common Conditions')}
                </button>
              </div>
            )}

            {/* Active Disease Cards Grid */}
            {!isLoadingDiseases && !diseaseError && displayedDiseases.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {displayedDiseases.map(disease => {
                  const localized = translateDisease(disease);
                  const diseaseImg = getDiseaseImages(disease.id);

                  return (
                    <Link
                      key={disease.id}
                      to={`/explore/${disease.id}`}
                      className="glass-card glass-card-hover group rounded-3xl flex flex-col justify-between overflow-hidden transition-all border border-slate-200/80 dark:border-slate-800 hover:border-cyan-500/40 shadow-sm"
                    >
                      {/* Clinical Thumbnail Image */}
                      <div className="relative w-full h-48 overflow-hidden bg-slate-100 dark:bg-slate-800">
                        <img
                          src={diseaseImg.primaryImage}
                          alt={diseaseImg.primaryAlt || localized.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          loading="lazy"
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = 'https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&w=1000&q=80';
                          }}
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent" />
                        <span className="absolute bottom-3 left-3 text-[11px] font-bold text-white bg-slate-900/70 backdrop-blur-md px-2.5 py-1 rounded-lg border border-white/20">
                          {translateCategory(disease.categoryGroup)}
                        </span>
                        <span className="absolute top-3 right-3 text-[10px] font-semibold text-cyan-200 bg-slate-950/80 backdrop-blur-md px-2 py-0.5 rounded-md border border-cyan-400/30">
                          NIH MedlinePlus
                        </span>
                      </div>

                      <div className="p-6 space-y-4 flex-1 flex flex-col justify-between">
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold px-3 py-1 rounded-full bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/20">
                              {translateCategory(disease.categoryGroup)}
                            </span>
                            {disease.medicalName && (
                              <span className="text-[11px] text-slate-500 dark:text-slate-400 italic truncate max-w-[150px]">
                                {disease.medicalName}
                              </span>
                            )}
                          </div>

                          <h3 className="text-2xl font-bold text-slate-900 dark:text-white group-hover:text-cyan-600 dark:group-hover:text-cyan-400 transition-colors">
                            {localized.name}
                          </h3>

                          <p className="text-[15px] text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                            {localized.shortDescription}
                          </p>
                        </div>

                        <div className="pt-4 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[15px] font-bold text-cyan-600 dark:text-cyan-400 group-hover:translate-x-1 transition-transform">
                          <span>{t('Read Full Clinical Guide')}</span>
                          <ArrowRight className="w-5 h-5" />
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: OFFICIAL HEALTH DATASETS (LIVE SURVEILLANCE FROM WHO GHO) */}
      {activeTab === 'datasets' && (
        <div className="space-y-8">
          <div className="p-6 rounded-3xl glass-card border border-cyan-500/30 space-y-4">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Database className="w-6 h-6 text-cyan-500" />
              <span>{t('Official Global Health Surveillance (WHO GHO)')}</span>
            </h2>
            <p className="text-slate-600 dark:text-slate-300 text-[15px]">
              {t('Live epidemiological surveillance indicators queried on-demand from the World Health Organization (WHO) Global Health Observatory API. Distinguishes unavailable statistics from zero values.')}
            </p>

            {/* Dataset Filters */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-2">
              <input
                type="text"
                value={datasetSearch}
                onChange={e => setDatasetSearch(e.target.value)}
                placeholder="Disease / indicator (e.g. Malaria, Tuberculosis, Dengue)..."
                className="py-2.5 px-4 rounded-xl glass-card border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />

              <select
                value={selectedCountry}
                onChange={e => setSelectedCountry(e.target.value)}
                className="py-2.5 px-3.5 rounded-xl bg-slate-50 dark:bg-[#1F150E] border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
              >
                <option value="All">{t('All Regions')}</option>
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
                <option value="All">{t('All Years')}</option>
                <option value="2023">2023</option>
                <option value="2022">2022</option>
                <option value="2021">2021</option>
                <option value="2020">2020</option>
              </select>

              <button
                onClick={fetchDatasets}
                disabled={isLoadingDatasets}
                className="py-2.5 px-4 rounded-xl text-sm font-bold bg-cyan-400 text-slate-950 disabled:opacity-50 hover:bg-cyan-300 cursor-pointer shadow-xs transition-all"
              >
                {isLoadingDatasets ? 'Fetching...' : t('Query WHO GHO')}
              </button>
            </div>
          </div>

          {/* Dataset Results */}
          {isLoadingDatasets ? (
            <div className="p-12 text-center rounded-3xl glass-card space-y-4">
              <div className="w-10 h-10 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-slate-500 dark:text-slate-400 font-medium">
                {t('Querying live observations from WHO Global Health Observatory...')}
              </p>
            </div>
          ) : datasetError ? (
            <div className="p-12 text-center rounded-3xl glass-card space-y-4 border border-rose-500/30">
              <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto" />
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                {t('Surveillance Query Failed')}
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">{datasetError}</p>
              <button
                onClick={fetchDatasets}
                className="px-5 py-2 rounded-xl text-sm font-bold bg-cyan-400 text-slate-950 cursor-pointer shadow-xs active:scale-95"
              >
                {t('Retry Query')}
              </button>
            </div>
          ) : datasetsList.length === 0 ? (
            <div className="p-12 text-center rounded-3xl glass-card space-y-3">
              <Info className="w-10 h-10 text-cyan-500 mx-auto" />
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                {t('No WHO Surveillance Records Found')}
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {t('No active observations returned for this query and filter combination from WHO Global Health Observatory.')}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {datasetsList.map(ds => (
                <div key={ds.id} className="p-6 rounded-3xl glass-card border border-slate-200 dark:border-slate-800 space-y-4 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold px-2.5 py-1 rounded-md bg-cyan-500/15 text-cyan-700 dark:text-cyan-300">
                      {ds.source}
                    </span>
                    <span className="text-xs text-slate-400 font-mono">
                      {ds.spatialDim} {ds.timeDim ? `(${ds.timeDim})` : ''}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">{ds.title}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{ds.definition}</p>
                  </div>

                  {/* Value vs Unavailable Distinction */}
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
                    <div>
                      <p className="text-xs uppercase tracking-wider text-slate-400 font-semibold">{ds.metricType}</p>
                      {ds.hasValue === false || ds.value === null ? (
                        <p className="text-base font-bold text-amber-600 dark:text-amber-400">
                          {t('Statistic Not Available')}
                        </p>
                      ) : ds.isZero ? (
                        <p className="text-2xl font-black text-slate-900 dark:text-white">
                          0 <span className="text-xs font-normal text-slate-400">(0 reported cases / zero value)</span>
                        </p>
                      ) : (
                        <p className="text-2xl font-black text-cyan-600 dark:text-cyan-400">
                          {Number(ds.value).toLocaleString()} <span className="text-xs font-normal text-slate-400">{ds.unit}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 flex items-center justify-between text-xs">
                    <a
                      href={ds.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-cyan-600 dark:text-cyan-400 font-semibold hover:underline"
                    >
                      <span>WHO Indicator Details</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
