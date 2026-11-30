import React from 'react';
import { Compass } from 'lucide-react';
import NearbyCareContainer from '../../components/care/NearbyCareContainer';
import { useLanguage } from '../../context/LanguageContext';

export default function UserNearbyCarePage() {
  const { t } = useLanguage();

  return (
    <div className="space-y-6">
      {/* Dashboard Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30 mb-2">
            <Compass className="w-3.5 h-3.5" />
            <span>{t('Local Health Resources')}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            {t('Find Nearby Care')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
            {t('Discover verified healthcare clinics, physicians, and pharmacies around you with instant Google Maps navigation.')}
          </p>
        </div>
      </div>

      {/* Main Container */}
      <NearbyCareContainer isDashboard={true} />
    </div>
  );
}
