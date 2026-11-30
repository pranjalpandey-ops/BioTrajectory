import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Search,
  LocateFixed,
  AlertCircle,
  AlertTriangle,
  Loader2,
  Building2,
  Stethoscope,
  Pill,
  ShieldCheck,
  Compass,
  Map as MapIcon,
  List as ListIcon,
  X
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { nearbyCareService } from '../../services/nearbyCareService';
import NearbyCareCard from './NearbyCareCard';
import NearbyCareMap from './NearbyCareMap';

const RADIUS_OPTIONS = [
  { value: 1000, label: '1 km (0.6 mi)' },
  { value: 2000, label: '2 km (1.2 mi)' },
  { value: 5000, label: '5 km (3.1 mi)' },
  { value: 10000, label: '10 km (6.2 mi)' },
  { value: 25000, label: '25 km (15.5 mi)' },
  { value: 50000, label: '50 km (31.0 mi)' }
];

export default function NearbyCareContainer() {
  const { t } = useLanguage();

  // Search filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [radiusMeters, setRadiusMeters] = useState(5000);

  // Active coordinates
  const [userCoords, setUserCoords] = useState(null);
  const [activeCenter, setActiveCenter] = useState(null);

  // Results & status states
  const [places, setPlaces] = useState([]);
  const [selectedPlaceId, setSelectedPlaceId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [geoLocating, setGeoLocating] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [locationPermError, setLocationPermError] = useState(null);
  const [isConfigured, setIsConfigured] = useState(true);
  const [setupMessage, setSetupMessage] = useState(null);
  const [disclaimer, setDisclaimer] = useState('');

  // Mobile view toggle: 'list' or 'map'
  const [mobileView, setMobileView] = useState('list');

  // Ref for results list scrolling
  const listContainerRef = useRef(null);
  const abortControllerRef = useRef(null);

  // 1. Initial config check
  useEffect(() => {
    let isMounted = true;
    const fetchConfig = async () => {
      try {
        const config = await nearbyCareService.getConfig();
        if (isMounted) {
          setIsConfigured(config.configured);
          if (!config.configured) {
            setSetupMessage(
              'Google Maps Platform Places API is not configured on the backend. To enable live healthcare provider search, set GOOGLE_MAPS_API_KEY in backend/.env.'
            );
          }
        }
      } catch (e) {
        console.warn('Failed to load nearby care config:', e);
      }
    };
    fetchConfig();
    return () => {
      isMounted = false;
    };
  }, []);

  // 2. Perform search
  const executeSearch = useCallback(
    async ({
      lat = null,
      lng = null,
      query = '',
      category = activeCategory,
      radius = radiusMeters
    } = {}) => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      abortControllerRef.current = new AbortController();

      setLoading(true);
      setErrorMsg(null);
      setSelectedPlaceId(null);

      try {
        const data = await nearbyCareService.searchNearbyCare({
          lat,
          lng,
          query,
          category,
          radius,
          signal: abortControllerRef.current.signal
        });

        setIsConfigured(data.configured);
        setDisclaimer(data.disclaimer || '');

        if (!data.configured) {
          setPlaces([]);
          setSetupMessage(data.message);
          return;
        }

        if (data.center?.lat && data.center?.lng) {
          setActiveCenter(data.center);
        }

        if (!data.success && data.message) {
          setErrorMsg(data.message);
          setPlaces([]);
          return;
        }

        setPlaces(data.results || []);
        if (data.results && data.results.length > 0) {
          setSelectedPlaceId(data.results[0].id);
        }
      } catch (err) {
        if (err.name === 'AbortError') return;
        console.error('Search error:', err);
        setErrorMsg(err.message || 'An error occurred while finding nearby care.');
        setPlaces([]);
      } finally {
        setLoading(false);
      }
    },
    [activeCategory, radiusMeters]
  );

  // 3. User explicitly requests geolocation ("Use my location")
  const handleUseMyLocation = () => {
    setLocationPermError(null);

    if (!navigator.geolocation) {
      setLocationPermError('Geolocation is not supported by your browser. Please search by city, address, or postal code.');
      return;
    }

    setGeoLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoLocating(false);
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setUserCoords({ lat, lng });
        setActiveCenter({ lat, lng, formatted_address: 'Your current location' });
        setSearchQuery('');
        executeSearch({ lat, lng, query: '', category: activeCategory, radius: radiusMeters });
      },
      (err) => {
        setGeoLocating(false);
        let msg = 'Location access was unavailable. Please enter a city or postal code above.';
        if (err.code === 1) {
          msg = 'Location permission was denied. You can search manually by entering any city, address, or postal code above.';
        } else if (err.code === 3) {
          msg = 'Location request timed out. Please enter a city or postal code above.';
        }
        setLocationPermError(msg);
      },
      { timeout: 10000, enableHighAccuracy: false }
    );
  };

  // 4. Handle text search submission
  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (!searchQuery.trim() && !userCoords) {
      setErrorMsg('Please enter a city, postal code, or address, or click "Use my location".');
      return;
    }

    if (searchQuery.trim()) {
      executeSearch({
        lat: null,
        lng: null,
        query: searchQuery.trim(),
        category: activeCategory,
        radius: radiusMeters
      });
    } else if (userCoords) {
      executeSearch({
        lat: userCoords.lat,
        lng: userCoords.lng,
        query: '',
        category: activeCategory,
        radius: radiusMeters
      });
    }
  };

  // 5. Handle category filter change
  const handleCategoryChange = (newCat) => {
    setActiveCategory(newCat);
    if (activeCenter || searchQuery.trim() || userCoords) {
      executeSearch({
        lat: activeCenter?.lat || userCoords?.lat || null,
        lng: activeCenter?.lng || userCoords?.lng || null,
        query: searchQuery.trim() || '',
        category: newCat,
        radius: radiusMeters
      });
    }
  };

  // 6. Handle radius filter change
  const handleRadiusChange = (newRadius) => {
    setRadiusMeters(newRadius);
    if (activeCenter || searchQuery.trim() || userCoords) {
      executeSearch({
        lat: activeCenter?.lat || userCoords?.lat || null,
        lng: activeCenter?.lng || userCoords?.lng || null,
        query: searchQuery.trim() || '',
        category: activeCategory,
        radius: newRadius
      });
    }
  };

  // 7. Synchronize selected place between list and map
  const selectedPlace = places.find((p) => p.id === selectedPlaceId) || null;

  const handleSelectPlace = (place) => {
    setSelectedPlaceId(place.id);
  };

  // Filter places for local display count
  const filteredPlaces = places;
  const clinicCount = places.filter((p) => p.category === 'clinic').length;
  const doctorCount = places.filter((p) => p.category === 'doctor').length;
  const pharmacyCount = places.filter((p) => p.category === 'pharmacy').length;

  return (
    <div className="space-y-6">
      {/* 1. TOP CLINICAL & SAFETY NOTICE */}
      <div className="p-4 sm:p-5 rounded-3xl glass-card border border-cyan-500/30 bg-gradient-to-r from-cyan-500/10 via-blue-500/5 to-transparent text-slate-800 dark:text-slate-200 shadow-xs">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-cyan-600 dark:text-cyan-400 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs sm:text-[13px] leading-relaxed">
            <p className="font-bold text-slate-900 dark:text-white">
              {t('Verified Healthcare Directory & Directions')}
            </p>
            <p className="text-slate-600 dark:text-slate-300">
              {t(
                'Locate verified clinics, licensed doctors, and certified pharmacies with real-time navigation. Listings are sourced from Google Places. Always contact the provider directly to confirm service hours, insurance network acceptance, and appointment availability.'
              )}
            </p>
            <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
              {t('Emergency Warning: In an immediate medical emergency, do not wait for an appointment. Dial 911 or visit your nearest hospital emergency department.')}
            </p>
          </div>
        </div>
      </div>

      {/* 2. SEARCH BAR & LOCATION CONTROLS */}
      <div className="p-5 sm:p-6 rounded-3xl glass-card border border-slate-200/90 dark:border-slate-800/80 shadow-md space-y-4">
        <form onSubmit={handleSearchSubmit} className="flex flex-col md:flex-row gap-3">
          {/* Text Input: City / Postal Code / Address */}
          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400">
              <Search className="w-5 h-5" />
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('care.searchPlaceholder', {}, 'Enter city, postal code, or address (e.g. Seattle, WA or 10001)...')}
              className="w-full pl-11 pr-10 py-3.5 rounded-2xl bg-white/90 dark:bg-[#1A120B]/90 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500 text-sm font-medium shadow-xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                title="Clear input"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Action Buttons: Search + Use My Location */}
          <div className="flex items-center gap-2.5">
            <button
              type="submit"
              disabled={loading}
              className="flex-1 md:flex-initial inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl text-sm font-bold bg-gradient-to-r from-cyan-400 via-cyan-500 to-blue-500 hover:from-cyan-300 hover:to-blue-400 text-slate-950 shadow-md shadow-cyan-500/20 active:scale-95 transition-all cursor-pointer disabled:opacity-60"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              <span>{t('Search Care')}</span>
            </button>

            <button
              type="button"
              onClick={handleUseMyLocation}
              disabled={geoLocating || loading}
              className="inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-2xl text-sm font-semibold border border-cyan-500/40 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/10 active:scale-95 transition-all cursor-pointer disabled:opacity-60 shrink-0"
              title={t('Use my current location')}
            >
              {geoLocating ? (
                <Loader2 className="w-4 h-4 animate-spin text-cyan-500" />
              ) : (
                <LocateFixed className="w-4 h-4 text-cyan-500" />
              )}
              <span className="hidden sm:inline">{t('Use my location')}</span>
            </button>
          </div>
        </form>

        {/* Location Permission Notification (when denied/unavailable) */}
        {locationPermError && (
          <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="flex-1">
              <span>{locationPermError}</span>
            </div>
            <button
              onClick={() => setLocationPermError(null)}
              className="text-amber-600 hover:text-amber-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Filters Row: Category Pills + Radius Dropdown */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/70 dark:border-slate-800/70">
          {/* Category Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full">
            <button
              type="button"
              onClick={() => handleCategoryChange('all')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeCategory === 'all'
                  ? 'bg-cyan-500 text-slate-950 shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {t('All Providers')} {places.length > 0 && `(${places.length})`}
            </button>

            <button
              type="button"
              onClick={() => handleCategoryChange('clinic')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeCategory === 'clinic'
                  ? 'bg-cyan-500 text-slate-950 shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>{t('Clinics')}</span>
              {clinicCount > 0 && <span className="text-[10px] opacity-80">({clinicCount})</span>}
            </button>

            <button
              type="button"
              onClick={() => handleCategoryChange('doctor')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeCategory === 'doctor'
                  ? 'bg-indigo-500 text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Stethoscope className="w-3.5 h-3.5" />
              <span>{t('Doctors')}</span>
              {doctorCount > 0 && <span className="text-[10px] opacity-80">({doctorCount})</span>}
            </button>

            <button
              type="button"
              onClick={() => handleCategoryChange('pharmacy')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeCategory === 'pharmacy'
                  ? 'bg-emerald-500 text-slate-950 shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Pill className="w-3.5 h-3.5" />
              <span>{t('Pharmacies')}</span>
              {pharmacyCount > 0 && <span className="text-[10px] opacity-80">({pharmacyCount})</span>}
            </button>
          </div>

          {/* Search Radius Dropdown */}
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400 font-medium">{t('Radius')}:</span>
            <select
              value={radiusMeters}
              onChange={(e) => handleRadiusChange(Number(e.target.value))}
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#1A120B] border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-semibold focus:outline-none focus:ring-2 focus:ring-cyan-500 cursor-pointer"
            >
              {RADIUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 3. MOBILE VIEW SWITCHER (List View vs Map View for narrow screens) */}
      <div className="flex lg:hidden items-center justify-center p-1 rounded-2xl glass-card bg-slate-100 dark:bg-slate-800/80 max-w-xs mx-auto border border-slate-200 dark:border-slate-700">
        <button
          onClick={() => setMobileView('list')}
          className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            mobileView === 'list'
              ? 'bg-white dark:bg-[#2B1E15] text-cyan-600 dark:text-cyan-400 shadow-xs'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'
          }`}
        >
          <ListIcon className="w-4 h-4" />
          <span>{t('Results List')} ({places.length})</span>
        </button>
        <button
          onClick={() => setMobileView('map')}
          className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            mobileView === 'map'
              ? 'bg-white dark:bg-[#2B1E15] text-cyan-600 dark:text-cyan-400 shadow-xs'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'
          }`}
        >
          <MapIcon className="w-4 h-4" />
          <span>{t('Interactive Map')}</span>
        </button>
      </div>

      {/* 4. SETUP INSTRUCTION STATE (When Google Maps key is not configured) */}
      {!isConfigured && (
        <div className="p-6 sm:p-8 rounded-3xl glass-card border border-amber-500/40 bg-amber-500/5 dark:bg-amber-500/10 text-slate-800 dark:text-slate-200 space-y-4">
          <div className="flex items-start gap-3.5">
            <AlertTriangle className="w-6 h-6 text-amber-600 dark:text-amber-400 shrink-0 mt-1" />
            <div className="space-y-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {t('Google Maps Platform Places API Configuration Required')}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {setupMessage ||
                  t(
                    'To enable live nearby care facility searches without fabricated listings, please add your Google Maps Platform Places & Geocoding API key to your server environment.'
                  )}
              </p>
              <div className="p-4 rounded-2xl bg-white/80 dark:bg-[#1A120B]/90 border border-amber-500/30 font-mono text-xs text-slate-700 dark:text-slate-300 space-y-1.5">
                <p className="font-bold text-amber-700 dark:text-amber-300"># In backend/.env:</p>
                <p className="text-cyan-700 dark:text-cyan-400">GOOGLE_MAPS_API_KEY=your_google_maps_platform_key</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">
                  Enabled APIs required: <strong>Places API</strong> and <strong>Geocoding API</strong>.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. GENERAL ERROR MESSAGE */}
      {errorMsg && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between text-xs text-rose-800 dark:text-rose-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            onClick={() => setErrorMsg(null)}
            className="text-rose-600 hover:text-rose-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 6. MAIN CONTENT: LIST AND MAP SPLIT VIEW */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Results List Column (Shown always on Desktop, toggled on Mobile) */}
        <div
          ref={listContainerRef}
          className={`lg:col-span-5 space-y-4 ${
            mobileView === 'map' ? 'hidden lg:block' : 'block'
          }`}
        >
          {/* Header Count & Center Info */}
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Compass className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              <span>
                {places.length > 0
                  ? `${places.length} ${t('Nearby Places Found')}`
                  : t('Nearby Healthcare Providers')}
              </span>
            </h2>

            {activeCenter?.formatted_address && (
              <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[180px]">
                {activeCenter.formatted_address}
              </span>
            )}
          </div>

          {/* Loading Indicator */}
          {loading && (
            <div className="p-10 rounded-3xl glass-card flex flex-col items-center justify-center space-y-3">
              <Loader2 className="w-8 h-8 text-cyan-500 animate-spin" />
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                {t('Searching verified clinics, doctors, and pharmacies...')}
              </p>
            </div>
          )}

          {/* Empty Results State */}
          {!loading && places.length === 0 && isConfigured && (
            <div className="p-8 rounded-3xl glass-card text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 flex items-center justify-center mx-auto border border-cyan-500/20">
                <Building2 className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {activeCenter
                  ? t('No healthcare facilities found within this radius')
                  : t('Search for nearby healthcare providers')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                {activeCenter
                  ? t('Try expanding the search radius up to 25 km or 50 km, or searching for a different area.')
                  : t('Enter any city, postal code, or address above, or choose "Use my location" to discover clinics, doctors, and pharmacies with direct navigation.')}
              </p>
            </div>
          )}

          {/* Results List Cards */}
          {!loading &&
            places.map((place) => (
              <NearbyCareCard
                key={place.id}
                place={place}
                isSelected={selectedPlaceId === place.id}
                onSelect={handleSelectPlace}
                onDirections={() => window.open(place.directions_url, '_blank', 'noopener,noreferrer')}
              />
            ))}
        </div>

        {/* Map Column (Shown always on Desktop, toggled on Mobile) */}
        <div
          className={`lg:col-span-7 sticky top-20 ${
            mobileView === 'list' ? 'hidden lg:block' : 'block'
          }`}
        >
          <NearbyCareMap
            center={activeCenter}
            places={filteredPlaces}
            selectedPlace={selectedPlace}
            onSelectPlace={handleSelectPlace}
            radiusMeters={radiusMeters}
            userLocation={userCoords}
          />
        </div>
      </div>

      {/* 7. MEDICAL DISCLAIMER FOOTER */}
      <div className="p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed bg-slate-50/50 dark:bg-slate-900/30">
        <p>
          <strong>{t('Medical Disclaimer & Fee Transparency')}:</strong>{' '}
          {disclaimer ||
            t(
              'Listings and availability are retrieved from Google Places and may change without notice. Always contact the facility directly to verify operating hours, service availability, insurance coverage, and fee schedules. BioTrajectory does not verify individual clinician credentials or endorse specific medical centers. For emergency medical conditions, please call 911 immediately.'
            )}
        </p>
      </div>
    </div>
  );
}
