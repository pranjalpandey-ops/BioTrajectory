import React from 'react';
import {
  MapPin,
  Phone,
  Clock,
  Star,
  ExternalLink,
  Navigation,
  Building2,
  Stethoscope,
  Pill,
  Info
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

export default function NearbyCareCard({
  place,
  isSelected,
  onSelect,
  onDirections
}) {
  const { t } = useLanguage();

  if (!place) return null;

  // Category visual mapping
  const getCategoryTheme = (cat) => {
    switch (cat) {
      case 'doctor':
        return {
          icon: Stethoscope,
          badgeBg: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
          dotBg: 'bg-indigo-500',
          label: t('care.doctor', {}, 'Doctor / Physician')
        };
      case 'pharmacy':
        return {
          icon: Pill,
          badgeBg: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
          dotBg: 'bg-emerald-500',
          label: t('care.pharmacy', {}, 'Pharmacy / Drugstore')
        };
      case 'clinic':
      default:
        return {
          icon: Building2,
          badgeBg: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30',
          dotBg: 'bg-cyan-500',
          label: t('care.clinic', {}, 'Clinic / Urgent Care')
        };
    }
  };

  const theme = getCategoryTheme(place.category);
  const CategoryIcon = theme.icon;

  const handleDirectionsClick = (e) => {
    e.stopPropagation();
    if (onDirections) {
      onDirections(place);
    } else {
      window.open(place.directions_url, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div
      onClick={() => {
        if (onSelect) onSelect(place);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (onSelect) onSelect(place);
        }
      }}
      role="button"
      tabIndex={0}
      aria-pressed={isSelected}
      className={`group relative p-5 rounded-2xl text-left transition-all duration-200 cursor-pointer ${
        isSelected
          ? 'glass-card border-2 border-cyan-500 shadow-lg shadow-cyan-500/10 ring-2 ring-cyan-500/20 bg-white/95 dark:bg-[#2B1E15]'
          : 'glass-card border border-slate-200/90 dark:border-slate-800/80 hover:border-cyan-500/50 hover:shadow-md hover:-translate-y-0.5'
      }`}
    >
      {/* Top Header: Category Badge + Distance Badge */}
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${theme.badgeBg}`}
        >
          <CategoryIcon className="w-3.5 h-3.5" />
          <span>{place.category_label || theme.label}</span>
        </span>

        {place.distance_km !== undefined && (
          <span className="inline-flex items-center gap-1 text-xs font-mono font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800/80 px-2 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700">
            <MapPin className="w-3 h-3 text-cyan-600 dark:text-cyan-400" />
            <span>
              {place.distance_km} km ({place.distance_miles} mi)
            </span>
          </span>
        )}
      </div>

      {/* Place Name */}
      <h3 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-cyan-600 dark:group-hover:text-cyan-400 transition-colors line-clamp-1">
        {place.name}
      </h3>

      {/* Address */}
      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-2 leading-relaxed flex items-start gap-1">
        <span className="truncate">{place.address}</span>
      </p>

      {/* Meta Row: Rating, Phone, Open Status */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-3 pt-3 border-t border-slate-200/70 dark:border-slate-800/70 text-xs text-slate-600 dark:text-slate-400">
        {/* Rating */}
        {place.rating !== null && place.rating !== undefined ? (
          <div className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-bold">
            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
            <span>{place.rating}</span>
            {place.user_ratings_total ? (
              <span className="font-normal text-slate-400 text-[11px]">
                ({place.user_ratings_total})
              </span>
            ) : null}
          </div>
        ) : null}

        {/* Open Now indicator */}
        {place.is_open_now !== null && place.is_open_now !== undefined && (
          <span
            className={`inline-flex items-center gap-1 font-semibold ${
              place.is_open_now
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            <Clock className="w-3 h-3" />
            <span>{place.is_open_now ? t('Open Now') : t('Closed')}</span>
          </span>
        )}

        {/* Phone number */}
        {place.phone && (
          <a
            href={`tel:${place.phone.replace(/[^+\d]/g, '')}`}
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1 hover:text-cyan-600 dark:hover:text-cyan-400 hover:underline"
            title={t('Call provider')}
          >
            <Phone className="w-3 h-3 text-slate-400" />
            <span>{place.phone}</span>
          </a>
        )}

        {/* Transparent Fee Notice (Required: never invent prices or low-cost claims) */}
        <span
          className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 italic text-[11px]"
          title={t('Fees vary by procedure, insurance, and network. Always check with facility.')}
        >
          <Info className="w-3 h-3 opacity-70" />
          <span>{place.fees_info || t('Contact for fees')}</span>
        </span>
      </div>

      {/* Action Footer: Source Attribution + Get Directions Button */}
      <div className="flex items-center justify-between gap-3 mt-4 pt-3 border-t border-slate-200/70 dark:border-slate-800/70">
        <span className="text-[10px] font-semibold tracking-wider text-slate-600 dark:text-slate-300 uppercase">
          {place.source || 'Google Places'}
        </span>

        <button
          onClick={handleDirectionsClick}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-gradient-to-r from-cyan-500 to-blue-500 hover:from-cyan-400 hover:to-blue-400 text-slate-950 shadow-xs hover:shadow-sm active:scale-95 transition-all cursor-pointer"
          title={t('Open directions in Google Maps')}
        >
          <Navigation className="w-3.5 h-3.5 fill-slate-950" />
          <span>{t('Get Directions')}</span>
          <ExternalLink className="w-3 h-3 opacity-70" />
        </button>
      </div>
    </div>
  );
}
