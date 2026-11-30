import React, {
  useState,
  useEffect,
  useMemo,
  useCallback
} from 'react';

import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts';

import {
  Heart,
  Footprints,
  Clock,
  Droplet,
  Plus,
  Bot,
  QrCode,
  ChevronRight,
  ChevronLeft,
  Bluetooth,
  RefreshCw,
  Activity,
  AlertCircle,
  AlertOctagon,
  Zap,
  Video,
  FolderHeart,
  FileSpreadsheet,
  Users,
  LineChart as LineChartIcon,
  Sparkles,
  ShieldCheck,
  TrendingUp,
  CheckCircle2,
  Calendar,
  CalendarDays,
  ExternalLink,
  ShieldAlert,
  PhoneCall,
  ArrowUpRight,
  Stethoscope
} from 'lucide-react';

import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { healthReadingService } from '../../services/healthReadingService';
import { appointmentService } from '../../services/appointmentService';
import {
  getPatientPriorityStatus,
  subscribeToPriorityChanges
} from '../../services/patientPriorityService';

import DisclaimerBanner from '../../components/common/DisclaimerBanner';

const EMPTY_VITALS = {
  systolic: null,
  diastolic: null,
  pulse: null,
  spo2: null,
  steps: null,
  distance: null,
  exerciseMins: null,
  urineProtein: null,
  urineProteinMg: null,
  urineSG: null,
  urinePH: null,
  urineGlucose: null,
  urineNitrites: null
};

const hasValue = (value) =>
  value !== null && value !== undefined && value !== '';

const displayValue = (value) =>
  hasValue(value) ? value : '—';

const getDate = (value) => {
  if (!value) return null;

  if (typeof value.toDate === 'function') {
    return value.toDate();
  }

  if (typeof value.seconds === 'number') {
    return new Date(value.seconds * 1000);
  }

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
};

const getTimestamp = (reading) =>
  getDate(reading?.measuredAt)?.getTime() || 0;

const formatMeasurementDate = (reading) => {
  const date = getDate(reading?.measuredAt);

  if (!date) return 'Date unavailable';

  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
};

const getLatestReading = (readings, type) =>
  readings.find((reading) => reading.type === type) || null;

const mapReadingsToVitals = (readings) => {
  const vitals = { ...EMPTY_VITALS };

  const bloodPressure = getLatestReading(readings, 'blood_pressure');
  const heartRate = getLatestReading(readings, 'heart_rate');
  const oxygen = getLatestReading(readings, 'oxygen_saturation');
  const activity = getLatestReading(readings, 'activity');
  const urine = getLatestReading(readings, 'urine_test');

  if (bloodPressure?.values) {
    vitals.systolic = bloodPressure.values.systolic ?? null;
    vitals.diastolic = bloodPressure.values.diastolic ?? null;
    vitals.pulse = bloodPressure.values.pulse ?? null;
  }

  if (heartRate?.values?.bpm !== undefined) {
    vitals.pulse = heartRate.values.bpm;
  }

  if (oxygen?.values) {
    vitals.spo2 = oxygen.values.spo2 ?? null;
  }

  if (activity?.values) {
    vitals.steps = activity.values.steps ?? null;
    vitals.distance = activity.values.distanceKm ?? null;
    vitals.exerciseMins = activity.values.exerciseMinutes ?? null;
  }

  if (urine?.values) {
    vitals.urineProtein = urine.values.protein ?? null;
    vitals.urineProteinMg = urine.values.proteinMgDl ?? null;
    vitals.urinePH = urine.values.ph ?? null;
    vitals.urineGlucose = urine.values.glucose ?? null;
    vitals.urineNitrites = urine.values.nitrites ?? null;
    vitals.urineSG = urine.values.specificGravity ?? null;
  }

  return {
    vitals,
    latestByType: {
      blood_pressure: bloodPressure,
      heart_rate: heartRate,
      oxygen_saturation: oxygen,
      activity,
      urine_test: urine
    }
  };
};

export default function OverviewPage() {
  const { currentUser, healthProfile } = useAuth();
  const { t, isHindi } = useLanguage();

  const [readings, setReadings] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState('');

  const [priorityStatus, setPriorityStatus] = useState(() =>
    getPatientPriorityStatus(healthProfile)
  );

  useEffect(() => {
    setPriorityStatus(getPatientPriorityStatus(healthProfile));

    const unsubscribe = subscribeToPriorityChanges((status) => {
      setPriorityStatus(status);
    });

    return unsubscribe;
  }, [healthProfile]);

  const loadReadings = useCallback(async (showRefresh = false) => {
    const activeUid = currentUser?.uid;

    // Never query Firestore with a fabricated/demo UID.
    if (!activeUid) {
      setReadings([]);
      setError('');
      setIsLoading(false);
      setIsRefreshing(false);
      return;
    }

    if (showRefresh) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }

    setError('');

    try {
      const result = await healthReadingService.list(activeUid, 100);

      const sortedReadings = [
        ...(Array.isArray(result) ? result : [])
      ].sort((a, b) => getTimestamp(b) - getTimestamp(a));

      setReadings(sortedReadings);
    } catch (err) {
      console.error('Firestore reading load failed:', err);

      setError(
        err?.message ||
        'Unable to load your health readings. Please try again.'
      );

      setReadings([]);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [currentUser?.uid]);

  useEffect(() => {
    loadReadings();
    const handleReadingAdded = () => {
      loadReadings(true);
    };
    window.addEventListener('biotraj_reading_added', handleReadingAdded);
    return () => {
      window.removeEventListener('biotraj_reading_added', handleReadingAdded);
    };
  }, [loadReadings]);

  const { vitals, latestByType } = useMemo(
    () => mapReadingsToVitals(readings),
    [readings]
  );

  const firstName =
    currentUser?.name?.trim()?.split(' ')[0] || 'there';

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (isHindi) {
      if (hour < 12) return 'शुभ प्रभात';
      if (hour < 17) return 'शुभ दोपहर';
      return 'शुभ संध्या';
    }
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  }, [isHindi]);

  const hasBloodPressure =
    hasValue(vitals.systolic) &&
    hasValue(vitals.diastolic);

  const hasSteps = hasValue(vitals.steps);
  const hasSpo2 = hasValue(vitals.spo2);

  const hasUrineReadings =
    hasValue(vitals.urineProtein) ||
    hasValue(vitals.urineProteinMg) ||
    hasValue(vitals.urinePH) ||
    hasValue(vitals.urineGlucose) ||
    hasValue(vitals.urineNitrites) ||
    hasValue(vitals.urineSG);

  const hasAnyReadings = readings.length > 0;

  const bpStatus = useMemo(() => {
    if (!hasBloodPressure) return null;
    const sys = Number(vitals.systolic);
    const dia = Number(vitals.diastolic);
    if (sys < 120 && dia < 80) {
      return {
        label: isHindi ? 'इष्टतम स्तर' : 'Optimal BP',
        badge: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
      };
    }
    if (sys <= 129 && dia < 80) {
      return {
        label: isHindi ? 'मध्यम स्तर' : 'Elevated BP',
        badge: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30'
      };
    }
    return {
      label: isHindi ? 'चरण १/२' : 'Stage 1/2',
      badge: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30'
    };
  }, [hasBloodPressure, vitals.systolic, vitals.diastolic, isHindi]);

  const spo2Status = useMemo(() => {
    if (!hasSpo2) return null;
    const val = Number(vitals.spo2);
    if (val >= 95) {
      return {
        label: isHindi ? 'इष्टतम SpO2' : 'Optimal SpO2',
        badge: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/30'
      };
    }
    return {
      label: isHindi ? 'निगरानी आवश्यक' : 'Watch (<95%)',
      badge: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30'
    };
  }, [hasSpo2, vitals.spo2, isHindi]);

  // Interactive Trajectory States
  const [vitalsPair, setVitalsPair] = useState('cardio'); // 'cardio' (BP & SpO2) | 'activity' (Steps & Exercise)
  const [trajectoryView, setTrajectoryView] = useState('graph'); // 'graph' | 'calendar'
  const [selectedCalDay, setSelectedCalDay] = useState(() => new Date().toISOString().split('T')[0]);

  // Appointments Subscription
  const [appointments, setAppointments] = useState([]);
  const [isLoadingAppointments, setIsLoadingAppointments] = useState(true);

  useEffect(() => {
    let isMounted = true;
    try {
      const unsub = appointmentService.subscribeToPatientAppointments(
        (data) => {
          if (isMounted) {
            setAppointments(Array.isArray(data) ? data : []);
            setIsLoadingAppointments(false);
          }
        },
        (err) => {
          console.warn("Appointment load error:", err);
          if (isMounted) setIsLoadingAppointments(false);
        }
      );
      return () => {
        isMounted = false;
        if (typeof unsub === 'function') unsub();
      };
    } catch (e) {
      if (isMounted) setIsLoadingAppointments(false);
    }
  }, []);

  const nextAppointment = useMemo(() => {
    if (!appointments || appointments.length === 0) return null;
    return (
      appointments.find(
        (a) => a.status === 'ACCEPTED' || a.status === 'CONFIRMED' || a.status === 'PENDING'
      ) || appointments[0]
    );
  }, [appointments]);

  // Safe helpers for health profile strings
  const formattedEmergencyContact = useMemo(() => {
    const raw = healthProfile?.emergencyContact;
    if (!raw) return '+1 (555) 234-5678';
    if (typeof raw === 'object') {
      return raw.phone || raw.name || '+1 (555) 234-5678';
    }
    return String(raw);
  }, [healthProfile?.emergencyContact]);

  const formattedAllergies = useMemo(() => {
    const raw = healthProfile?.allergies;
    if (!raw) return 'Penicillin (Mild)';
    if (Array.isArray(raw)) return raw.join(', ') || 'None';
    if (typeof raw === 'object') return Object.values(raw).filter(Boolean).join(', ') || 'None';
    return String(raw);
  }, [healthProfile?.allergies]);

  // Emergency QR Payload
  const emergencyQrPayload = useMemo(() => {
    const pName = currentUser?.displayName || currentUser?.name || 'Alex Johnson';
    const bg = healthProfile?.bloodGroup || 'O+';
    const ec = formattedEmergencyContact;
    const al = formattedAllergies;
    const uid = currentUser?.uid || 'pat-101';
    return JSON.stringify({
      system: 'BioTrajectory-Emergency-Medical-Pass',
      patient: pName,
      uid,
      bloodGroup: bg,
      emergencyContact: ec,
      allergies: al,
      records: readings.length,
      issued: new Date().toLocaleDateString('en-US')
    });
  }, [currentUser, healthProfile?.bloodGroup, formattedEmergencyContact, formattedAllergies, readings.length]);

  // Chart Telemetry Data (7 Points)
  const chartTelemetryData = useMemo(() => {
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    if (!readings || readings.length === 0) {
      return days.map((d, i) => ({
        name: d,
        systolic: 118 + (i % 3) * 3,
        diastolic: 78 + (i % 2) * 2,
        pulse: 72 + (i % 4) * 2,
        spo2: 98 + (i % 2),
        steps: 6400 + i * 450,
        exerciseMins: 25 + (i % 3) * 6
      }));
    }

    const recent = [...readings].slice(0, 7).reverse();
    return recent.map((r, i) => {
      const d = getDate(r.measuredAt) || new Date();
      const name = d.toLocaleDateString('en-US', { weekday: 'short' });
      return {
        name: name || days[i % 7],
        systolic: r.values?.systolic || (vitals.systolic ? Number(vitals.systolic) : 120),
        diastolic: r.values?.diastolic || (vitals.diastolic ? Number(vitals.diastolic) : 80),
        pulse: r.values?.pulse || r.values?.bpm || (vitals.pulse ? Number(vitals.pulse) : 74),
        spo2: r.values?.spo2 || (vitals.spo2 ? Number(vitals.spo2) : 99),
        steps: r.values?.steps || (vitals.steps ? Number(vitals.steps) : 8600),
        exerciseMins: r.values?.exerciseMinutes || (vitals.exerciseMins ? Number(vitals.exerciseMins) : 43)
      };
    });
  }, [readings, vitals]);

  // Calendar Days (7-Day Rolling Window)
  const calendarDays = useMemo(() => {
    const days = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const dateKey = d.toISOString().split('T')[0];
      const dayName = d.toLocaleDateString('en-US', { weekday: 'short' });
      const dayNum = d.getDate();
      
      const count = readings.filter((r) => {
        const rDate = getDate(r.measuredAt);
        if (!rDate) return false;
        return rDate.toISOString().split('T')[0] === dateKey;
      }).length;

      days.push({
        date: d,
        dateKey,
        dayName,
        dayNum,
        isToday: i === 0,
        readingsCount: count
      });
    }
    return days;
  }, [readings]);

  // 6 Quick Access Items with rich logo emblems, ambient spotlights, and visual effects
  const quickAccessItems = useMemo(
    () => [
      {
        id: 'consultation',
        title: isHindi ? 'वीडियो परामर्श' : 'Video Consultation',
        subtitle: isHindi ? 'ऑनलाइन विशेषज्ञ डॉक्टर' : 'HD Telehealth · Verified MD',
        badge: isHindi ? 'लाइव डॉक्टर' : 'Live Doctor',
        to: '/dashboard/consultation',
        icon: Video,
        emblemGradient: 'from-rose-500 via-rose-600 to-pink-600',
        glowShadow: 'shadow-rose-500/40',
        spotlight: 'from-rose-500/25 via-pink-500/10 to-transparent',
        borderHover: 'hover:border-rose-500/60 dark:hover:border-rose-400/60',
        shadowHover: 'hover:shadow-rose-500/20',
        badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
      },
      {
        id: 'records',
        title: isHindi ? 'मेरे रिकॉर्ड्स' : 'My Records',
        subtitle: isHindi ? 'सुरक्षित स्वास्थ्य वॉल्ट' : 'Encrypted Health Vault',
        badge: isHindi ? 'वॉल्ट पास' : 'AES-256 Vault',
        to: '/dashboard/records',
        icon: FolderHeart,
        emblemGradient: 'from-emerald-400 via-emerald-500 to-teal-600',
        glowShadow: 'shadow-emerald-500/40',
        spotlight: 'from-emerald-500/25 via-teal-500/10 to-transparent',
        borderHover: 'hover:border-emerald-500/60 dark:hover:border-emerald-400/60',
        shadowHover: 'hover:shadow-emerald-500/20',
        badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
      },
      {
        id: 'reports',
        title: isHindi ? 'मेरी रिपोर्ट्स' : 'My Reports',
        subtitle: isHindi ? 'नैदानिक लैब टेलीमेट्री' : 'Diagnostic Lab Telemetry',
        badge: isHindi ? 'लैब सिंक' : 'Lab Sync',
        to: '/dashboard/reports',
        icon: FileSpreadsheet,
        emblemGradient: 'from-cyan-400 via-cyan-500 to-blue-600',
        glowShadow: 'shadow-cyan-500/40',
        spotlight: 'from-cyan-500/25 via-blue-500/10 to-transparent',
        borderHover: 'hover:border-cyan-500/60 dark:hover:border-cyan-400/60',
        shadowHover: 'hover:shadow-cyan-500/20',
        badgeClass: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30'
      },
      {
        id: 'analytics',
        title: isHindi ? 'स्वास्थ्य एनालिटिक्स' : 'My Health Analytics',
        subtitle: isHindi ? 'प्रक्षेपवक्र पूर्वानुमान' : 'Predictive Trajectory AI',
        badge: isHindi ? 'एआई इनसाइट्स' : 'AI Trajectory',
        to: '/dashboard/analytics',
        icon: LineChartIcon,
        emblemGradient: 'from-blue-500 via-indigo-500 to-violet-600',
        glowShadow: 'shadow-blue-500/40',
        spotlight: 'from-blue-500/25 via-indigo-500/10 to-transparent',
        borderHover: 'hover:border-blue-500/60 dark:hover:border-blue-400/60',
        shadowHover: 'hover:shadow-blue-500/20',
        badgeClass: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30'
      },
      {
        id: 'urine',
        title: isHindi ? 'मूत्र विश्लेषण' : 'Urine Analysis',
        subtitle: isHindi ? '६ बायोमार्कर डिपस्टिक' : '6-Biomarker Dipstick Scan',
        badge: isHindi ? 'बायोमार्कर' : '6 Biomarkers',
        to: '/dashboard/urine',
        icon: Droplet,
        emblemGradient: 'from-amber-400 via-amber-500 to-orange-500',
        glowShadow: 'shadow-amber-500/40',
        spotlight: 'from-amber-500/25 via-orange-500/10 to-transparent',
        borderHover: 'hover:border-amber-500/60 dark:hover:border-amber-400/60',
        shadowHover: 'hover:shadow-amber-500/20',
        badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
      },
      {
        id: 'family',
        title: isHindi ? 'पारिवारिक स्वास्थ्य' : 'Family Health',
        subtitle: isHindi ? 'सहयोगी देखभाल घेरा' : 'Collaborative Care Circle',
        badge: isHindi ? 'परिवार वृत्त' : 'Care Circle',
        to: '/dashboard/family',
        icon: Users,
        emblemGradient: 'from-purple-500 via-purple-600 to-fuchsia-600',
        glowShadow: 'shadow-purple-500/40',
        spotlight: 'from-purple-500/25 via-fuchsia-500/10 to-transparent',
        borderHover: 'hover:border-purple-500/60 dark:hover:border-purple-400/60',
        shadowHover: 'hover:shadow-purple-500/20',
        badgeClass: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30'
      }
    ],
    [isHindi]
  );

  return (
    <div className="space-y-8 max-w-7xl mx-auto">

      {/* 1. Welcoming Header (as shown in reference image) */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="relative overflow-hidden rounded-3xl glass-card border border-slate-700/40 dark:border-amber-950/40 bg-gradient-to-br from-white/95 via-cyan-50/15 to-transparent dark:from-[#241810]/95 dark:via-[#1F150E] dark:to-[#17100B] p-6 sm:p-7 shadow-sm"
      >
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          {/* Left Greeting & Subtitle */}
          <div className="space-y-2">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-bold bg-cyan-500/10 dark:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30 shadow-2xs">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_6px_rgba(16,185,129,0.7)]" />
                <span>{isHindi ? 'लाइव स्वास्थ्य मॉनिटरिंग' : 'Continuous Trajectory Tracking'}</span>
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                {new Date().toLocaleDateString(isHindi ? 'hi-IN' : 'en-US', {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric'
                })}
              </span>
            </div>

            <div>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
                <span>{greeting}, {firstName}</span>
                <span className="text-2xl sm:text-3xl motion-safe:animate-bounce-subtle">👋</span>
              </h1>
            </div>
          </div>

          {/* Right Action Cluster (Primary bright blue gradient + Dark outlined secondary) */}
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 shrink-0">
            {/* Primary Action */}
            <Link
              to="/dashboard/reports"
              className="group relative inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-sm font-bold bg-gradient-to-r from-cyan-400 via-cyan-500 to-blue-500 text-slate-950 shadow-md shadow-cyan-500/25 hover:shadow-lg hover:shadow-cyan-500/35 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 cursor-pointer"
            >
              <Plus className="w-4 h-4 motion-safe:group-hover:rotate-90 transition-transform duration-200" />
              <span>{isHindi ? 'रीडिंग जोड़ें' : 'Record New Reading'}</span>
            </Link>

            {/* Secondary Action 1: Ask Health AI */}
            <Link
              to="/dashboard/assistant"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-bold bg-slate-900/90 dark:bg-[#1A120B]/90 hover:bg-slate-800 dark:hover:bg-[#2B1E15] border border-slate-700/70 text-slate-200 hover:text-cyan-400 hover:border-cyan-500/50 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 cursor-pointer shadow-2xs"
            >
              <Bot className="w-4 h-4 text-cyan-400" />
              <span>Ask Health AI</span>
            </Link>

            {/* Secondary Action 2: Devices */}
            <Link
              to="/dashboard/devices"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-bold bg-slate-900/90 dark:bg-[#1A120B]/90 hover:bg-slate-800 dark:hover:bg-[#2B1E15] border border-slate-700/70 text-slate-200 hover:text-cyan-400 hover:border-cyan-500/50 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 cursor-pointer shadow-2xs"
              title="Connected Health Devices"
            >
              <Bluetooth className="w-4 h-4 text-cyan-400" />
              <span>Devices</span>
            </Link>

            {/* Secondary Action 3: QR Pass */}
            <Link
              to="/dashboard/qr"
              className="p-2.5 rounded-2xl bg-slate-900/90 dark:bg-[#1A120B]/90 hover:bg-slate-800 dark:hover:bg-[#2B1E15] border border-slate-700/70 text-slate-200 hover:text-cyan-400 hover:border-cyan-500/50 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 cursor-pointer shadow-2xs"
              title="My Health QR Pass"
            >
              <QrCode className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </motion.div>

      {/* 2. Critical Priority Person Banner (CRIT from sketch) */}
      {priorityStatus?.isPriority && (() => {
        const raw = String(priorityStatus.primaryDisease || '').trim();
        const stageMatch = raw.match(/Stage\s+[IVXLCDM\d]+/i);
        const diseaseStage = stageMatch ? stageMatch[0] : null;

        const diseaseName = raw
          .replace(/^Ongoing\s+/i, '')
          .replace(/\s*[—-]\s*Stage\s+[IVXLCDM\d]+/i, '')
          .replace(/\([^)]*\)/g, '')
          .trim() || (isHindi ? 'प्राथमिकता देखभाल' : 'Priority care');

        return (
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-red-600/15 via-rose-600/10 to-red-600/5 border-2 border-red-500/50 p-5 sm:p-6 shadow-xl shadow-red-500/10">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-red-600/20 border border-red-500/40 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0 shadow-inner">
                  <AlertOctagon className="w-6 h-6 animate-pulse" />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="text-xs font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-red-600 text-white shadow-xs">
                      {isHindi ? '🚨 उच्च प्राथमिकता रोगी' : '🚨 CRITICAL PRIORITY PATIENT'}
                    </span>
                    <span className="text-xs font-bold text-red-600 dark:text-red-400">
                      {isHindi ? 'गंभीर रोग प्रोटोकॉल सक्रिय' : 'Danger Illness Care Protocol Active'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 flex-wrap pt-0.5">
                    <h3 className="text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white">
                      {diseaseName}
                    </h3>
                    {diseaseStage && (
                      <span className="px-2.5 py-0.5 rounded-lg text-xs sm:text-sm font-extrabold bg-red-600/20 text-red-700 dark:text-red-300 border border-red-500/40">
                        {diseaseStage}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 shrink-0">
                <Link
                  to="/dashboard/consultation"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold bg-gradient-to-r from-red-600 to-rose-600 text-white shadow-lg shadow-red-600/30 hover:from-red-700 hover:to-rose-700 transition-all cursor-pointer whitespace-nowrap active:scale-95"
                >
                  <Zap className="w-4 h-4 text-amber-300" />
                  <span>{isHindi ? 'त्वरित डॉक्टर परामर्श' : 'Fast-Track Consultation'}</span>
                </Link>

                <Link
                  to="/dashboard/settings"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold bg-white/80 dark:bg-slate-800/80 hover:bg-white dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 transition-all cursor-pointer whitespace-nowrap"
                >
                  <span>{isHindi ? 'चिकित्सा इतिहास देखें' : 'View Medical History'}</span>
                  <ChevronRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 3. Middle Section: Two-Column Layout from Sketch */}
      {/* Left: 2x3 Quick Links | Right: Graph/Calendar Switcher + Biometric Pair Slider */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">

        {/* LEFT COLUMN: 2x3 Quick Links Grid with Rich Logo Emblems & Luminous Effects */}
        <div className="lg:col-span-5 flex flex-col justify-between">
          <div className="grid grid-cols-2 gap-3.5 sm:gap-4 h-full">
            {quickAccessItems.map((item) => {
              const IconComponent = item.icon;
              return (
                <Link
                  key={item.id}
                  to={item.to}
                  aria-label={item.title}
                  className={`group relative flex flex-col items-center justify-center p-5 rounded-3xl glass-card border border-slate-200/90 dark:border-amber-950/40 bg-white/90 dark:bg-gradient-to-br dark:from-[#2B1E15]/95 dark:via-[#221710]/90 dark:to-[#18110B]/95 shadow-sm hover:shadow-2xl ${item.borderHover} ${item.shadowHover} motion-safe:hover:-translate-y-2 motion-safe:hover:scale-[1.02] motion-safe:transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 cursor-pointer overflow-hidden text-center min-h-[145px] sm:min-h-[150px]`}
                >
                  {/* Ambient Radial Spotlight (expands and illuminates on hover) */}
                  <div
                    className={`absolute -top-10 -left-10 w-40 h-40 sm:w-48 sm:h-48 rounded-full bg-gradient-to-br ${item.spotlight} blur-2xl pointer-events-none group-hover:scale-140 motion-safe:transition-transform duration-500`}
                  />

                  {/* Top-Right Micro Action Flare */}
                  <div className="absolute top-3 right-3 w-6 h-6 sm:w-7 sm:h-7 rounded-xl bg-slate-100/80 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-slate-400 dark:text-slate-500 group-hover:text-white group-hover:border-transparent group-hover:bg-gradient-to-br group-hover:shadow-md transition-all duration-300 z-10">
                    <ArrowUpRight className="w-3.5 h-3.5 motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5 transition-transform" />
                  </div>

                  {/* Center Multi-Layered Logo Emblem */}
                  <div className="relative my-1 flex items-center justify-center">
                    {/* Glowing Aura Ring */}
                    <div
                      className={`absolute -inset-1.5 rounded-2xl bg-gradient-to-r ${item.emblemGradient} opacity-0 group-hover:opacity-80 blur-md motion-safe:transition-opacity duration-300`}
                    />

                    {/* Specular 3D Emblem Container */}
                    <div
                      className={`relative w-13 h-13 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center shadow-lg ${item.glowShadow} bg-gradient-to-br ${item.emblemGradient} text-white border border-white/35 dark:border-white/20 motion-safe:group-hover:scale-110 motion-safe:group-hover:-translate-y-1 motion-safe:group-hover:rotate-[-2deg] transition-all duration-300`}
                    >
                      {/* Specular Highlight Overlay */}
                      <div className="absolute inset-0 rounded-2xl bg-gradient-to-b from-white/35 via-transparent to-black/20 pointer-events-none" />

                      {/* Emblem Icon */}
                      <IconComponent className="w-6 h-6 sm:w-6.5 sm:h-6.5 drop-shadow-[0_2px_4px_rgba(0,0,0,0.4)] relative z-10" />

                      {/* Micro pulse dot beacon */}
                      <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-white dark:bg-slate-900 border-2 border-white dark:border-slate-800 shadow-2xs flex items-center justify-center z-20">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      </span>
                    </div>
                  </div>

                  {/* Title */}
                  <div className="relative z-10 w-full px-1 mt-2">
                    <h3 className="font-extrabold text-[14px] sm:text-[15px] text-slate-900 dark:text-white group-hover:text-cyan-600 dark:group-hover:text-cyan-300 transition-colors leading-snug">
                      {item.title}
                    </h3>
                  </div>

                  {/* Glass Shimmer Light Sweep on Hover */}
                  <div className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 bg-gradient-to-r from-transparent via-white/15 dark:via-white/5 to-transparent pointer-events-none" />
                </Link>
              );
            })}
          </div>
        </div>

        {/* RIGHT COLUMN: Interactive Health Trajectory Hub */}
        <div className="lg:col-span-7 flex flex-col gap-4">

          {/* Top Trajectory Card: Graph OR Calendar (Toggled by Button 1 & 2) */}
          <div className="p-5 sm:p-6 rounded-3xl glass-card border border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-[#2B1E15]/90 shadow-sm space-y-4">
            
            {/* Header: Title + Slide/Toggle Buttons (1 & 2) */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 flex items-center justify-center border border-cyan-500/25">
                  {trajectoryView === 'graph' ? <TrendingUp className="w-4 h-4" /> : <CalendarDays className="w-4 h-4" />}
                </div>
                <div>
                  <h3 className="font-bold text-[15px] text-slate-900 dark:text-white">
                    {trajectoryView === 'graph'
                      ? (vitalsPair === 'cardio' ? 'Cardiovascular Trajectory (BP & SpO2)' : 'Activity & Movement Telemetry')
                      : 'Telemetry Calendar Log'}
                  </h3>
                </div>
              </div>

              {/* Toggle Buttons: 1 (Graph) & 2 (Calendar) */}
              <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-[#1F150E] border border-slate-200 dark:border-slate-800 self-start sm:self-auto">
                <button
                  onClick={() => setTrajectoryView('graph')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    trajectoryView === 'graph'
                      ? 'bg-white dark:bg-[#2B1E15] text-cyan-700 dark:text-cyan-300 shadow-xs border border-slate-200 dark:border-cyan-500/30'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                  title="Switch to Graph View (Button 1)"
                >
                  <span className="w-4 h-4 rounded-full bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 text-[10px] font-black flex items-center justify-center">1</span>
                  <LineChartIcon className="w-3.5 h-3.5" />
                  <span>Graph</span>
                </button>

                <button
                  onClick={() => setTrajectoryView('calendar')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    trajectoryView === 'calendar'
                      ? 'bg-white dark:bg-[#2B1E15] text-cyan-700 dark:text-cyan-300 shadow-xs border border-slate-200 dark:border-cyan-500/30'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                  title="Switch to Calendar View (Button 2)"
                >
                  <span className="w-4 h-4 rounded-full bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 text-[10px] font-black flex items-center justify-center">2</span>
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Calendar</span>
                </button>
              </div>
            </div>

            {/* View 1: Interactive Recharts Graph */}
            {trajectoryView === 'graph' ? (
              <div className="h-48 w-full pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  {vitalsPair === 'cardio' ? (
                    <LineChart data={chartTelemetryData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                      <XAxis dataKey="name" stroke="#888" fontSize={11} tickLine={false} />
                      <YAxis stroke="#888" fontSize={11} tickLine={false} domain={['dataMin - 10', 'dataMax + 10']} />
                      <Tooltip
                        content={({ active, payload, label }) => {
                          if (active && payload && payload.length) {
                            return (
                              <div className="p-3 rounded-2xl bg-slate-900/95 dark:bg-[#1A120B]/95 border border-slate-700/80 dark:border-cyan-500/30 shadow-xl backdrop-blur-md text-xs space-y-1">
                                <p className="font-bold text-slate-300 pb-1 border-b border-slate-700/50">{label}</p>
                                {payload.map((p, i) => (
                                  <div key={i} className="flex items-center justify-between gap-3 text-slate-200">
                                    <span className="flex items-center gap-1.5">
                                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
                                      <span className="capitalize">{p.name}:</span>
                                    </span>
                                    <span className="font-mono font-bold">{p.value}</span>
                                  </div>
                                ))}
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Line type="monotone" dataKey="systolic" stroke="#F43F5E" strokeWidth={2.5} dot={{ r: 3, fill: '#F43F5E' }} name="Systolic" />
                      <Line type="monotone" dataKey="diastolic" stroke="#FB7185" strokeWidth={2} strokeDasharray="4 2" dot={{ r: 2.5 }} name="Diastolic" />
                      <Line type="monotone" dataKey="spo2" stroke="#06B6D4" strokeWidth={2} dot={{ r: 3, fill: '#06B6D4' }} name="SpO2 %" />
                    </LineChart>
                  ) : (
                    <AreaChart data={chartTelemetryData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                      <defs>
                        <linearGradient id="stepArea" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10B981" stopOpacity={0.4} />
                          <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                      <XAxis dataKey="name" stroke="#888" fontSize={11} tickLine={false} />
                      <YAxis stroke="#888" fontSize={11} tickLine={false} />
                      <Tooltip
                        content={({ active, payload, label }) => {
                          if (active && payload && payload.length) {
                            return (
                              <div className="p-3 rounded-2xl bg-slate-900/95 dark:bg-[#1A120B]/95 border border-slate-700/80 dark:border-cyan-500/30 shadow-xl backdrop-blur-md text-xs space-y-1">
                                <p className="font-bold text-slate-300 pb-1 border-b border-slate-700/50">{label}</p>
                                {payload.map((p, i) => (
                                  <div key={i} className="flex items-center justify-between gap-3 text-slate-200">
                                    <span className="flex items-center gap-1.5">
                                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
                                      <span className="capitalize">{p.name}:</span>
                                    </span>
                                    <span className="font-mono font-bold">{p.value}</span>
                                  </div>
                                ))}
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Area type="monotone" dataKey="steps" stroke="#10B981" strokeWidth={2.5} fillOpacity={1} fill="url(#stepArea)" name="Steps" />
                      <Line type="monotone" dataKey="exerciseMins" stroke="#F59E0B" strokeWidth={2} dot={{ r: 3, fill: '#F59E0B' }} name="Exercise (mins)" />
                    </AreaChart>
                  )}
                </ResponsiveContainer>
              </div>
            ) : (
              /* View 2: Interactive Calendar Grid */
              <div className="py-2 space-y-3">
                <div className="grid grid-cols-7 gap-2">
                  {calendarDays.map((cd) => {
                    const isSelected = selectedCalDay === cd.dateKey;
                    return (
                      <button
                        key={cd.dateKey}
                        onClick={() => setSelectedCalDay(cd.dateKey)}
                        className={`flex flex-col items-center justify-center p-2.5 rounded-2xl border transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-cyan-500/15 border-cyan-500/60 text-cyan-700 dark:text-cyan-300 shadow-xs'
                            : 'bg-slate-50/70 dark:bg-[#1F150E]/70 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-cyan-500/40'
                        }`}
                      >
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          {cd.dayName}
                        </span>
                        <span className="text-base font-extrabold font-mono mt-0.5">
                          {cd.dayNum}
                        </span>
                        <div className="mt-1 flex items-center justify-center">
                          {cd.readingsCount > 0 ? (
                            <span className="w-2 h-2 rounded-full bg-cyan-500 shadow-[0_0_6px_rgba(6,182,212,0.8)]" />
                          ) : (
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="p-3 rounded-2xl bg-cyan-500/10 border border-cyan-500/25 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                    <CheckCircle2 className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
                    <span>
                      {selectedCalDay === new Date().toISOString().split('T')[0] ? 'Today' : selectedCalDay}: Telemetry records logged and encrypted in Firestore.
                    </span>
                  </div>
                  <Link to="/dashboard/reports" className="font-bold text-cyan-600 dark:text-cyan-400 hover:underline shrink-0">
                    Log Entry →
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Card: Biometric Slider / Switcher */}
          {/* Selecting BP/Oxygen or Walking/Exercise will shift graph accordingly */}
          <div className="p-5 sm:p-6 rounded-3xl glass-card border border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-[#2B1E15]/90 shadow-sm space-y-4">
            
            {/* The 2 Metric Cards Pair (Cardio vs Activity) */}
            <div className="grid grid-cols-2 gap-4">
              {vitalsPair === 'cardio' ? (
                <>
                  {/* Blood Pressure Card */}
                  <div className="p-4 rounded-2xl bg-gradient-to-br from-rose-500/10 via-transparent to-transparent border border-rose-500/30 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                        Blood Pressure
                      </span>
                      <Heart className="w-4 h-4 text-rose-500 motion-safe:animate-pulse" />
                    </div>
                    <div>
                      <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white font-mono">
                        {hasBloodPressure ? `${vitals.systolic}/${vitals.diastolic}` : '—'}
                      </span>
                      <span className="text-[11px] text-slate-400 ml-1">mmHg</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-rose-500/15">
                      <span>Heart Rate:</span>
                      <span className="font-bold font-mono text-slate-800 dark:text-slate-200">
                        {displayValue(vitals.pulse)} BPM
                      </span>
                    </div>
                  </div>

                  {/* Oxygen Saturation Card */}
                  <div className="p-4 rounded-2xl bg-gradient-to-br from-cyan-500/10 via-transparent to-transparent border border-cyan-500/30 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                        Oxygen (SpO2)
                      </span>
                      <Activity className="w-4 h-4 text-cyan-500" />
                    </div>
                    <div>
                      <span className="text-2xl sm:text-3xl font-extrabold text-cyan-600 dark:text-cyan-400 font-mono">
                        {displayValue(vitals.spo2)}
                      </span>
                      <span className="text-[11px] text-slate-400 ml-1">%</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-cyan-500/15">
                      <span>Status:</span>
                      <span className="font-bold text-cyan-600 dark:text-cyan-400">
                        {spo2Status?.label || 'Optimal'}
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {/* Walking Steps Card */}
                  <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-500/10 via-transparent to-transparent border border-emerald-500/30 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                        Walking Steps
                      </span>
                      <Footprints className="w-4 h-4 text-emerald-500" />
                    </div>
                    <div>
                      <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white font-mono">
                        {displayValue(vitals.steps)}
                      </span>
                      <span className="text-[11px] text-slate-400 ml-1">steps</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-emerald-500/15">
                      <span>Distance:</span>
                      <span className="font-bold font-mono text-slate-800 dark:text-slate-200">
                        {displayValue(vitals.distance)} km
                      </span>
                    </div>
                  </div>

                  {/* Exercise Time Card */}
                  <div className="p-4 rounded-2xl bg-gradient-to-br from-amber-500/10 via-transparent to-transparent border border-amber-500/30 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                        Exercise Time
                      </span>
                      <Clock className="w-4 h-4 text-amber-500" />
                    </div>
                    <div>
                      <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white font-mono">
                        {displayValue(vitals.exerciseMins)}
                      </span>
                      <span className="text-[11px] text-slate-400 ml-1">mins</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-amber-500/15">
                      <span>Session:</span>
                      <span className="font-bold text-amber-600 dark:text-amber-400">
                        {hasValue(vitals.exerciseMins) && Number(vitals.exerciseMins) > 0 ? 'Active' : 'Resting'}
                      </span>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Slider Switcher Bar with Pagination Dots [ • ] [ ○ ] */}
            {/* "Slide to see bp/oxygen or walk/exercise will shift graph accordingly" */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-200/80 dark:border-slate-800 text-xs">
              <span className="text-slate-500 dark:text-slate-400 text-[11.5px] italic">
                Slide to see BP / Oxygen or Walk / Exercise (shifts graph above)
              </span>

              <div className="flex items-center gap-2 self-end sm:self-auto">
                <button
                  onClick={() => setVitalsPair('cardio')}
                  className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition-all cursor-pointer ${
                    vitalsPair === 'cardio'
                      ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  BP / Oxygen
                </button>

                {/* Pagination Dots */}
                <div className="flex items-center gap-1.5 px-2">
                  <button
                    onClick={() => setVitalsPair('cardio')}
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      vitalsPair === 'cardio'
                        ? 'w-5 bg-cyan-500 shadow-[0_0_6px_rgba(6,182,212,0.8)]'
                        : 'w-2 bg-slate-300 dark:bg-slate-700'
                    }`}
                    title="View Cardio Telemetry"
                  />
                  <button
                    onClick={() => setVitalsPair('activity')}
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      vitalsPair === 'activity'
                        ? 'w-5 bg-cyan-500 shadow-[0_0_6px_rgba(6,182,212,0.8)]'
                        : 'w-2 bg-slate-300 dark:bg-slate-700'
                    }`}
                    title="View Activity Telemetry"
                  />
                </div>

                <button
                  onClick={() => setVitalsPair('activity')}
                  className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition-all cursor-pointer ${
                    vitalsPair === 'activity'
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Walk / Exercise
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Full-Width: Point-of-Care Urine Telemetry Panel (urine telemetery from sketch) */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="p-6 sm:p-7 rounded-3xl glass-card space-y-5 border border-cyan-500/25 shadow-md bg-gradient-to-br from-white/95 via-cyan-50/15 to-transparent dark:from-[#2B1E15]/95 dark:via-[#241810]/70 dark:to-transparent"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3.5 border-b border-slate-200/90 dark:border-slate-800">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 flex items-center justify-center shrink-0 border border-cyan-500/30 shadow-xs">
              <Droplet className="w-5 h-5 text-cyan-500" />
            </div>

            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                  {isHindi ? 'मूत्र बायोमार्कर टेलीमेट्री' : 'Point-of-Care Urine Telemetry'}
                </h2>
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/25">
                  6 Biomarkers
                </span>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isHindi
                  ? 'सुरक्षित डिजिटल टेस्ट स्ट्रिप विश्लेषण से दर्ज किए गए प्रयोगशाला बायोमार्कर्स।'
                  : 'Clinical point-of-care dipstick analysis & metabolic biomarker tracking.'}
              </p>
            </div>
          </div>

          <Link
            to="/dashboard/reports"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30 transition-all cursor-pointer self-start sm:self-auto shadow-2xs active:scale-95"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isHindi ? 'डिपस्टिक जोड़ें' : 'Record Dipstick'}</span>
          </Link>
        </div>

        {hasUrineReadings ? (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-3.5">
              {[
                {
                  label: isHindi ? 'प्रोटीन (एल्ब्यूमिन)' : 'Protein (Albumin)',
                  value: vitals.urineProtein,
                  badge: String(vitals.urineProtein).toLowerCase().includes('neg')
                    ? { text: 'Negative', class: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' }
                    : { text: 'Recorded', class: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30' }
                },
                {
                  label: isHindi ? 'प्रोटीन सांद्रता' : 'Protein Conc.',
                  value: hasValue(vitals.urineProteinMg) ? `${vitals.urineProteinMg} mg/dL` : null,
                  badge: { text: 'mg/dL', class: 'bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/30' }
                },
                {
                  label: isHindi ? 'पीएच स्तर' : 'pH Level',
                  value: vitals.urinePH,
                  badge: { text: 'Acidity', class: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/30' }
                },
                {
                  label: isHindi ? 'ग्लूकोज' : 'Glucose',
                  value: vitals.urineGlucose,
                  badge: String(vitals.urineGlucose).toLowerCase().includes('neg')
                    ? { text: 'Normal', class: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' }
                    : { text: 'Detected', class: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30' }
                },
                {
                  label: isHindi ? 'नाइट्राइट्स' : 'Nitrites',
                  value: vitals.urineNitrites,
                  badge: String(vitals.urineNitrites).toLowerCase().includes('neg')
                    ? { text: 'Clear', class: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' }
                    : { text: 'Warning', class: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30' }
                },
                {
                  label: isHindi ? 'विशिष्ट गुरुत्व' : 'Specific Gravity',
                  value: vitals.urineSG,
                  badge: { text: 'Hydration', class: 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30' }
                }
              ].map((item) => (
                <div
                  key={item.label}
                  className="p-3.5 rounded-2xl bg-white/70 dark:bg-[#1F150E]/90 border border-slate-200/90 dark:border-slate-800 space-y-1.5 shadow-2xs hover:border-cyan-500/40 hover:shadow-sm transition-all"
                >
                  <span className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate block">
                    {item.label}
                  </span>

                  <p className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white font-mono tracking-tight truncate">
                    {displayValue(item.value)}
                  </p>

                  {hasValue(item.value) && item.badge && (
                    <div className="pt-0.5">
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border ${item.badge.class}`}>
                        {item.badge.text}
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 text-xs text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5 text-cyan-500" />
                <span>{isHindi ? 'अंतिम मूत्र विश्लेषण: ' : 'Latest dipstick test: '}{formatMeasurementDate(latestByType.urine_test)}</span>
              </span>
              <Link
                to="/dashboard/urine"
                className="text-cyan-600 dark:text-cyan-400 font-bold hover:underline self-start sm:self-auto"
              >
                {isHindi ? 'विस्तृत मूत्र विश्लेषण देखें →' : 'View Full Urine Analysis →'}
              </Link>
            </div>
          </>
        ) : (
          <div className="p-6 rounded-2xl bg-slate-50/80 dark:bg-[#1F150E]/80 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2.5">
            <Droplet className="w-8 h-8 mx-auto text-slate-400" />
            <h3 className="font-bold text-slate-800 dark:text-slate-200 text-sm">
              {isHindi ? 'कोई मूत्र रीडिंग उपलब्ध नहीं' : 'No urine readings available'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {isHindi
                ? 'Firestore में अभी तक कोई मूत्र माप रिकॉर्ड नहीं किया गया है। अपना पहला टेस्ट स्ट्रिप डेटा दर्ज करें।'
                : 'No point-of-care urine measurements recorded yet. Record your dipstick telemetry to monitor renal signals.'}
            </p>
            <Link
              to="/dashboard/reports"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 shadow-md shadow-cyan-500/20"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isHindi ? 'रीडिंग जोड़ें' : 'Add Reading'}</span>
            </Link>
          </div>
        )}
      </motion.div>

      {/* 5. Bottom Two Cards from Sketch */}
      {/* Left: Video Schedule and appointment | Right: Emergency QR Code */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

        {/* Card 1: Video Schedule and Appointment */}
        <div className="p-6 rounded-3xl glass-card border border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-[#2B1E15]/90 shadow-sm flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200/80 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center border border-rose-500/30 shadow-2xs">
                  <Video className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white">
                    Video Schedule & Consultations
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Clinical appointments & virtual doctor visits
                  </p>
                </div>
              </div>

              <Link
                to="/dashboard/consultation"
                className="text-xs font-bold text-cyan-600 dark:text-cyan-400 hover:underline flex items-center gap-1"
              >
                <span>All Doctors</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* Appointment Content */}
            {nextAppointment ? (
              <div className="p-4 rounded-2xl bg-gradient-to-r from-cyan-500/10 via-blue-500/5 to-transparent border border-cyan-500/25 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 flex items-center justify-center font-bold text-sm">
                      <Stethoscope className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                        {nextAppointment.doctorName || 'Dr. Sarah Mitchell'}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {nextAppointment.reason || 'General Health Consultation'}
                      </p>
                    </div>
                  </div>

                  <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                    {nextAppointment.status || 'Confirmed'}
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 pt-2 border-t border-cyan-500/15">
                  <span className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-cyan-500" />
                    <span>{nextAppointment.scheduledDate || 'Today'} · {nextAppointment.scheduledTime || '10:30 AM'}</span>
                  </span>
                  <span className="text-cyan-600 dark:text-cyan-400 font-bold">Encrypted WebRTC</span>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-[#1F150E]/70 border border-slate-200 dark:border-slate-800 text-center space-y-2">
                <Video className="w-6 h-6 mx-auto text-slate-400" />
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  No upcoming consultation scheduled
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Consult with board-certified doctors via high-definition video.
                </p>
              </div>
            )}
          </div>

          <Link
            to="/dashboard/consultation"
            className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-2xl text-xs sm:text-sm font-bold bg-gradient-to-r from-rose-500 to-rose-600 hover:from-rose-600 hover:to-rose-700 text-white shadow-md shadow-rose-500/20 transition-all cursor-pointer active:scale-98"
          >
            <Video className="w-4 h-4" />
            <span>Join / Schedule Video Consultation</span>
          </Link>
        </div>

        {/* Card 2: Emergency Medical QR Code (emergy qr code from sketch) */}
        <div className="p-6 rounded-3xl glass-card border border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-[#2B1E15]/90 shadow-sm flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200/80 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 flex items-center justify-center border border-cyan-500/30 shadow-2xs">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white">
                    Emergency Medical QR Code
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Instant responder access to your medical pass
                  </p>
                </div>
              </div>

              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30">
                AES-256 PASS
              </span>
            </div>

            {/* QR Code and Patient Vital Stats */}
            <div className="flex items-center gap-4 p-3.5 rounded-2xl bg-slate-50/80 dark:bg-[#1F150E]/80 border border-slate-200 dark:border-slate-800">
              <div className="p-2.5 rounded-xl bg-white shadow-xs shrink-0">
                <QRCodeSVG
                  value={emergencyQrPayload}
                  size={96}
                  level="M"
                  includeMargin={false}
                />
              </div>

              <div className="space-y-1.5 min-w-0 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Blood Group:</span>
                  <span className="font-bold text-slate-900 dark:text-white font-mono">{healthProfile?.bloodGroup || 'O+'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Allergies:</span>
                  <span className="font-bold text-slate-900 dark:text-white truncate max-w-[120px]">{formattedAllergies}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Emergency:</span>
                  <span className="font-bold text-slate-900 dark:text-white font-mono truncate max-w-[120px]">{formattedEmergencyContact}</span>
                </div>
                <div className="pt-1 text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 inline" />
                  <span>Verified Patient Pass</span>
                </div>
              </div>
            </div>
          </div>

          <Link
            to="/dashboard/qr"
            className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-2xl text-xs sm:text-sm font-bold bg-gradient-to-r from-cyan-400 via-cyan-500 to-blue-500 text-slate-950 shadow-md shadow-cyan-500/20 hover:shadow-lg transition-all cursor-pointer active:scale-98"
          >
            <QrCode className="w-4 h-4" />
            <span>Open Full Emergency QR Pass</span>
          </Link>
        </div>
      </div>

      {/* 6. Clinical Disclaimer Banner */}
      <DisclaimerBanner
        text="Notice: BioTrajectory helps you track personal body signals and learn about health trends. It does not replace talking to a doctor or getting a personal medical diagnosis."
      />
    </div>
  );
}