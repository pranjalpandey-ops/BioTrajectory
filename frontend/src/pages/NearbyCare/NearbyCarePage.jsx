import React from 'react';
import { Compass } from 'lucide-react';
import NearbyCareContainer from '../../components/care/NearbyCareContainer';
import { useLanguage } from '../../context/LanguageContext';

export default function NearbyCarePage() {
  const { t } = useLanguage();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
      {/* Page Header */}
      <div className="space-y-3 text-center sm:text-left">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30">
          <Compass className="w-3.5 h-3.5" />
          <span>{t('Healthcare Navigation & Directory')}</span>
        </div>

        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          {t('Find Nearby Care')}
        </h1>

        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
          {t(
            'Locate clinics, urgent care centers, licensed doctors, and pharmacies near your current position or searched city. Get direct turn-by-turn directions on Google Maps.'
          )}
        </p>
      </div>

      {/* Main Care Finder Experience */}
      <NearbyCareContainer isDashboard={false} />
    </div>
  );
}
