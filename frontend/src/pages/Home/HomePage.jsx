import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity,
  Heart,
  Calendar,
  AlertCircle,
  HelpCircle,
  ShieldCheck,
  Stethoscope,
  ChevronRight,
  ArrowRight,
  TrendingUp,
  Clock,
  Sparkles,
  MessageSquare,
  Lock,
  CheckCircle2,
  MapPin,
  Navigation
} from 'lucide-react';
import FloatingParticles from '../../components/common/FloatingParticles';
import MedicalSphere3D from '../../components/common/MedicalSphere3D';
import DisclaimerBanner from '../../components/common/DisclaimerBanner';
import SplashScreen from '../../components/common/SplashScreen';
import { useLanguage } from '../../context/LanguageContext';

export default function HomePage() {
  const { t } = useLanguage();

  const fadeInUp = {
    initial: { opacity: 0, y: 24 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true },
    transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] }
  };

  return (
    <div className="space-y-16 lg:space-y-24">
      {/* BioTrajectory Splash Screen */}
      <SplashScreen />

      {/* 1. HERO SECTION */}
      <section className="relative overflow-hidden py-10 lg:py-16">
        <FloatingParticles count={14} />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          {/* Hero Left Content */}
          <motion.div
            initial={{ opacity: 0, x: -28 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 space-y-4 text-center lg:text-left"
          >
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.15]">
              {t('Your Health Is More Than a Number.')}
            </h1>

            <p className="text-[15px] sm:text-[17px] text-slate-600 dark:text-slate-300 max-w-lg mx-auto lg:mx-0 leading-relaxed font-normal">
              {t('Understand your health journey through intelligent monitoring, personal health timelines and AI-powered insights.')}
            </p>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-1">
              <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                <Link
                  to="/explore"
                  className="group flex items-center gap-2 px-5 py-3 rounded-xl text-[14px] font-bold text-slate-900 dark:text-white border border-violet-500/50 dark:border-cyan-500/60 hover:bg-violet-500/10 dark:hover:bg-cyan-500/10 hover:border-violet-600 dark:hover:border-cyan-400 transition-all cursor-pointer shadow-xs hover:shadow-sm"
                >
                  <span>{t('nav.explore', {}, 'Explore')}</span>
                  <ChevronRight className="w-4 h-4 text-violet-600 dark:text-cyan-400 group-hover:translate-x-1 transition-transform duration-200" />
                </Link>
              </motion.div>
              <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                <Link
                  to="/nearby-care"
                  className="group flex items-center gap-2 px-5 py-3 rounded-xl text-[14px] font-bold text-cyan-700 dark:text-cyan-300 bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 transition-all cursor-pointer shadow-xs hover:shadow-sm"
                >
                  <MapPin className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                  <span>{t('nav.nearbyCare', {}, 'Find Nearby Care')}</span>
                </Link>
              </motion.div>
              <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.98 }}>
                <Link
                  to="/register"
                  className="group flex items-center gap-2 px-5 py-3 rounded-xl text-[14px] font-bold text-slate-950 bg-gradient-to-r from-cyan-400 via-cyan-300 to-blue-500 hover:from-cyan-300 hover:to-blue-400 transition-all shadow-md shadow-cyan-500/25 cursor-pointer"
                >
                  <span>{t('nav.getStarted', {}, 'Get Started')}</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform duration-200" />
                </Link>
              </motion.div>
            </div>

            {/* Trust Highlights */}
            <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800/80 grid grid-cols-3 gap-4 max-w-md mx-auto lg:mx-0 text-left">
              <div>
                <p className="text-xl sm:text-2xl font-extrabold text-cyan-600 dark:text-cyan-400">
                  {t('Simple')}
                </p>
                <p className="text-[12px] text-slate-600 dark:text-slate-400 font-medium">
                  {t('Everyday Language')}
                </p>
              </div>
              <div>
                <p className="text-xl sm:text-2xl font-extrabold text-blue-600 dark:text-blue-400">
                  {t('Private')}
                </p>
                <p className="text-[12px] text-slate-600 dark:text-slate-400 font-medium">
                  {t('Your Data Is Yours')}
                </p>
              </div>
              <div>
                <p className="text-xl sm:text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                  {t('Verified')}
                </p>
                <p className="text-[12px] text-slate-600 dark:text-slate-400 font-medium">
                  {t('Reliable Guidelines')}
                </p>
              </div>
            </div>
          </motion.div>

          {/* Hero Right Visual: 3D Medical Sphere */}
          <motion.div
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 w-full flex items-center justify-center"
          >
            <MedicalSphere3D />
          </motion.div>
        </div>
      </section>

      {/* 2. HEALTHCARE PROBLEMS SECTION */}
      <section className="w-full py-16 px-4 sm:px-6 lg:px-8 border-t border-slate-200/80 dark:border-slate-800/80 bg-slate-50/50 dark:bg-[#1F150E]/40 relative">
        <div className="max-w-7xl mx-auto space-y-10">
          <motion.div {...fadeInUp} className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-[12px] font-bold uppercase tracking-widest text-rose-500 dark:text-rose-400 bg-rose-500/10 px-3 py-1 rounded-full border border-rose-500/20 inline-block">
              {t('The Common Problem')}
            </span>
            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              {t('Why Once-a-Year Tests Can Miss Early Warnings')}
            </h2>
            <p className="text-[14px] sm:text-[15px] text-slate-600 dark:text-slate-300 leading-relaxed">
              {t('Most people only get checked when they feel sick or visit the doctor once a year. But health changes happen gradually over time.')}
            </p>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <motion.div
              {...fadeInUp}
              transition={{ delay: 0.1 }}
              className="p-6 rounded-2xl glass-card glass-card-hover space-y-3"
            >
              <div className="w-11 h-11 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center">
                <AlertCircle className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {t('Just One Test at a Time')}
              </h3>
              <p className="text-[14px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {t("A single blood pressure check at a rushed clinic visit doesn't show your real everyday picture.")}
              </p>
            </motion.div>

            <motion.div
              {...fadeInUp}
              transition={{ delay: 0.2 }}
              className="p-6 rounded-2xl glass-card glass-card-hover space-y-3"
            >
              <div className="w-11 h-11 rounded-xl bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 flex items-center justify-center">
                <Clock className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {t('Hard to See the Trend')}
              </h3>
              <p className="text-[14px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {t('Daily steps, blood pressure numbers, and test reports stay scattered in different places, making it hard to notice gradual changes.')}
              </p>
            </motion.div>

            <motion.div
              {...fadeInUp}
              transition={{ delay: 0.3 }}
              className="p-6 rounded-2xl glass-card glass-card-hover space-y-3"
            >
              <div className="w-11 h-11 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center">
                <Heart className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {t('Finding Out Too Late')}
              </h3>
              <p className="text-[14px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {t('Conditions like high blood pressure or high blood sugar develop quietly without early pain or obvious signs.')}
              </p>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 3. OUR SOLUTION SECTION */}
      <section className="w-full py-16 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
          <motion.div {...fadeInUp} className="space-y-4">
            <span className="inline-block px-3 py-1 rounded-full text-[12px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
              {t('The BioTrajectory Solution')}
            </span>

            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
              {t('See Where Your Health Is Heading Over Time')}
            </h2>

            <p className="text-[15px] sm:text-[16px] text-slate-600 dark:text-slate-300 leading-relaxed">
              {t('BioTrajectory helps you keep track of your daily body signals and connects the dots into an easy-to-read personal health story.')}
            </p>

            <ul className="space-y-3 pt-1">
              {[
                'Separate, easy charts for blood pressure, steps, and hydration',
                'Notices gradual changes early, before they become serious problems',
                'Simple summaries you can take to your next doctor visit',
                'Clear explanations in everyday language without medical confusion'
              ].map((item, idx) => (
                <li key={idx} className="flex items-start gap-2.5 text-[14px] text-slate-700 dark:text-slate-200">
                  <CheckCircle2 className="w-4 h-4 text-cyan-500 dark:text-cyan-400 shrink-0 mt-0.5" />
                  <span>{t(item)}</span>
                </li>
              ))}
            </ul>
          </motion.div>

          {/* Simple Visual Card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="p-6 sm:p-7 rounded-2xl glass-card border border-cyan-500/30 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <span className="text-[13px] font-bold text-cyan-600 dark:text-cyan-400 uppercase tracking-wide">
                {t('Your Health Overview')}
              </span>
              <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-bold bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
                {t('Healthy & Stable')}
              </span>
            </div>

            <div className="space-y-3">
              <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-[#1F150E]/80 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <p className="text-[12px] text-slate-500 dark:text-slate-400">
                    {t('Blood Pressure')}
                  </p>
                  <p className="text-xl font-bold text-slate-900 dark:text-cyan-300">
                    121 / 78 <span className="text-[12px] font-normal text-slate-500">mmHg</span>
                  </p>
                </div>
                <span className="text-[12px] font-bold text-emerald-600 dark:text-emerald-400">
                  {t('Normal')}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-[#1F150E]/80 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <p className="text-[12px] text-slate-500 dark:text-slate-400">
                    {t('Daily Steps')}
                  </p>
                  <p className="text-xl font-bold text-slate-900 dark:text-emerald-400">
                    9,240 <span className="text-[12px] font-normal text-slate-500">steps</span>
                  </p>
                </div>
                <span className="text-[12px] font-bold text-cyan-600 dark:text-cyan-400">
                  {t('Goal Reached')}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-[#1F150E]/80 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <p className="text-[12px] text-slate-500 dark:text-slate-400">
                    {t('Urine Protein Check')}
                  </p>
                  <p className="text-xl font-bold text-slate-900 dark:text-blue-300">
                    Negative <span className="text-[12px] font-normal text-slate-500">(0 mg)</span>
                  </p>
                </div>
                <span className="text-[12px] font-bold text-emerald-600 dark:text-emerald-400">
                  {t('Clean Filter')}
                </span>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 4. HOW BIOTRAJECTORY WORKS */}
      <section className="w-full py-16 px-4 sm:px-6 lg:px-8 border-t border-slate-200/80 dark:border-slate-800/80 bg-slate-50/50 dark:bg-[#1F150E]/40">
        <div className="max-w-7xl mx-auto space-y-10">
          <motion.div {...fadeInUp} className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-[12px] font-bold uppercase tracking-widest text-cyan-700 dark:text-cyan-400 bg-cyan-500/10 px-3 py-1 rounded-full border border-cyan-500/20 inline-block">
              {t('Simple 3-Step Process')}
            </span>
            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              {t('How BioTrajectory Works')}
            </h2>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <motion.div
              {...fadeInUp}
              transition={{ delay: 0.1 }}
              className="p-6 rounded-2xl glass-card glass-card-hover space-y-3 relative"
            >
              <span className="text-4xl font-extrabold text-cyan-500/25 dark:text-cyan-400/25 font-mono">01</span>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                {t('Log Your Daily Numbers')}
              </h3>
              <p className="text-[15px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {t('Take a minute to log your blood pressure, steps from your phone, or check a simple urine strip.')}
              </p>
            </motion.div>

            <motion.div
              {...fadeInUp}
              transition={{ delay: 0.2 }}
              className="p-6 rounded-2xl glass-card glass-card-hover space-y-3 relative"
            >
              <span className="text-3xl font-extrabold text-blue-500/25 dark:text-blue-400/25 font-mono">02</span>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {t('See Your Healthy Baseline')}
              </h3>
              <p className="text-[14px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {t('BioTrajectory learns your normal everyday numbers and helps you spot when things are drifting off course.')}
              </p>
            </motion.div>

            <motion.div
              {...fadeInUp}
              transition={{ delay: 0.3 }}
              className="p-6 rounded-2xl glass-card glass-card-hover space-y-3 relative"
            >
              <span className="text-3xl font-extrabold text-indigo-500/25 dark:text-indigo-400/25 font-mono">03</span>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {t('Share with Your Doctor')}
              </h3>
              <p className="text-[14px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {t('Bring clear reports to your next checkup or connect with verified doctors through online video visits.')}
              </p>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 5. FEATURES SECTION */}
      <section className="w-full py-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto space-y-10">
          <motion.div {...fadeInUp} className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-[12px] font-bold uppercase tracking-widest text-cyan-700 dark:text-cyan-400 bg-cyan-500/10 px-3 py-1 rounded-full border border-cyan-500/20 inline-block">
              {t('Built for You')}
            </span>
            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              {t('Features That Keep Health Simple')}
            </h2>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <motion.div {...fadeInUp} transition={{ delay: 0.1 }} className="p-6 rounded-2xl glass-card glass-card-hover space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 flex items-center justify-center">
                <Heart className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {t('Clear, Separate Charts')}
              </h3>
              <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {t('We never mix unrelated readings into confusing combined scores. Each health signal has its own clear chart.')}
              </p>
            </motion.div>

            <motion.div {...fadeInUp} transition={{ delay: 0.15 }} className="p-6 rounded-2xl glass-card glass-card-hover space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <MessageSquare className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {t('Friendly AI Assistant')}
              </h3>
              <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {t('Ask questions about your readings anytime and get plain English explanations with helpful next steps.')}
              </p>
            </motion.div>

            <motion.div {...fadeInUp} transition={{ delay: 0.2 }} className="p-6 rounded-2xl glass-card glass-card-hover space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {t('Emergency QR Code')}
              </h3>
              <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {t('Show a single temporary code to paramedics or clinic staff to safely share your blood type and emergency info.')}
              </p>
            </motion.div>

            <motion.div {...fadeInUp} transition={{ delay: 0.25 }} className="p-6 rounded-2xl glass-card glass-card-hover space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                <Stethoscope className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {t('Talk to a Doctor')}
              </h3>
              <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {t('Book online video visits with verified heart, kidney, and general medicine doctors directly in the platform.')}
              </p>
            </motion.div>

            <motion.div {...fadeInUp} transition={{ delay: 0.3 }} className="p-6 rounded-2xl glass-card glass-card-hover space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400 flex items-center justify-center">
                <HelpCircle className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {t('Understand Conditions')}
              </h3>
              <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {t('Browse our easy-to-read guides on high blood pressure, diabetes, and heart health written in plain English.')}
              </p>
            </motion.div>

            <motion.div {...fadeInUp} transition={{ delay: 0.35 }} className="p-6 rounded-2xl glass-card glass-card-hover space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 flex items-center justify-center">
                <MapPin className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                <Link to="/nearby-care" className="hover:text-cyan-600 dark:hover:text-cyan-400 transition-colors inline-flex items-center gap-1.5">
                  <span>{t('Find Nearby Care')}</span>
                  <ArrowRight className="w-4 h-4 text-cyan-500" />
                </Link>
              </h3>
              <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {t('Locate verified clinics, urgent care centers, and certified pharmacies near your current location with turn-by-turn Google Maps directions.')}
              </p>
            </motion.div>

            <motion.div {...fadeInUp} transition={{ delay: 0.4 }} className="p-6 rounded-2xl glass-card glass-card-hover space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                <Lock className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {t('Strict Privacy')}
              </h3>
              <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {t('Your medical records are encrypted. We never sell your personal information or share it without your permission.')}
              </p>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 6. TALK TO A DOCTOR CTA */}
      <section className="w-full py-14 px-4 sm:px-6 lg:px-8">
        <motion.div
          {...fadeInUp}
          className="max-w-7xl mx-auto rounded-2xl p-6 sm:p-8 glass-card border border-cyan-500/35 shadow-lg flex flex-col md:flex-row items-center justify-between gap-6 relative overflow-hidden"
        >
          <div className="absolute right-0 top-0 w-80 h-80 bg-cyan-500/10 blur-[90px] pointer-events-none rounded-full" />
          <div className="space-y-2 max-w-xl text-center md:text-left relative z-10">
            <span className="text-[12px] font-bold text-cyan-600 dark:text-cyan-400 uppercase tracking-wide">
              {t('Online Telemedicine')}
            </span>
            <h3 className="text-xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              {t('Talk to a Doctor Who Can See Your Health History')}
            </h3>
            <p className="text-[14px] sm:text-[15px] text-slate-600 dark:text-slate-300 leading-relaxed">
              {t('Show your 30-day health trends directly to verified specialists during online video appointments.')}
            </p>
          </div>
          <div className="shrink-0 flex flex-wrap gap-3 relative z-10">
            <Link
              to="/dashboard/consultation"
              className="px-5 py-2.5 rounded-xl text-[14px] font-bold bg-cyan-400 text-slate-950 hover:bg-cyan-300 transition-all shadow-xs active:scale-95 cursor-pointer"
            >
              {t('Talk to a Doctor')}
            </Link>
            <Link
              to="/register"
              className="px-5 py-2.5 rounded-xl text-[14px] font-semibold border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer active:scale-95"
            >
              {t('Create Account')}
            </Link>
          </div>
        </motion.div>
      </section>

      {/* 7. GET STARTED FINAL CTA */}
      <section className="relative w-full py-16 px-4 sm:px-6 lg:px-8 text-center space-y-4 overflow-hidden">
        <FloatingParticles count={10} />
        <motion.div {...fadeInUp} className="max-w-2xl mx-auto space-y-3 relative z-10">
          <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            {t('Start Understanding Your Health Today')}
          </h2>
          <p className="text-[15px] sm:text-[16px] text-slate-600 dark:text-slate-300 leading-relaxed">
            {t('Join thousands tracking personal biological signals and staying ahead of health problems with simple, everyday tools.')}
          </p>
          <div className="pt-2 flex justify-center">
            <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.98 }}>
              <Link
                to="/register"
                className="group inline-flex items-center gap-2 px-6 py-3 rounded-xl text-[14px] font-bold text-slate-950 bg-gradient-to-r from-cyan-400 to-blue-500 hover:from-cyan-300 hover:to-blue-400 shadow-lg shadow-cyan-500/25 cursor-pointer"
              >
                <span>{t('nav.getStarted', {}, 'Get Started')}</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform duration-200" />
              </Link>
            </motion.div>
          </div>
        </motion.div>
      </section>

      {/* Global Disclaimer */}
      <div className="w-full max-w-7xl mx-auto px-4 pb-12">
        <DisclaimerBanner text={t('common.medicalDisclaimerNotice', {}, 'Medical Notice: This platform provides health tracking and educational resources. It does not replace professional medical diagnosis, advice, or treatment.')} />
      </div>
    </div>
  );
}
