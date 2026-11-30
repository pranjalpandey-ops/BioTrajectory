
import React, { useState, useEffect } from "react";
import {
  Bell,
  Lock,
  ShieldCheck,
  RefreshCw,
  Stethoscope,
  Video,
  FileText,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
} from "lucide-react";
import { useDoctorAuth } from "../../context/DoctorAuthContext";
import { consultationService } from "../../services/consultationService";

function GoogleMeetIcon({ className = "w-4 h-4" }) {
  return (
    <svg className={className} viewBox="0 0 87.5 72" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M49.5 36L64.5 48V24L49.5 36Z" fill="#00832D" />
      <path d="M0 51.5C0 57.299 4.701 62 10.5 62H49.5V41H0V51.5Z" fill="#0066DA" />
      <path d="M49.5 41V10H10.5C4.701 10 0 14.701 0 20.5V41H49.5Z" fill="#E94235" />
      <path d="M49.5 10H64.5V36L49.5 24V10Z" fill="#FFBA00" />
      <path d="M64.5 36L87.5 53.5V18.5L64.5 36Z" fill="#00AC47" />
    </svg>
  );
}

function GoogleIcon({ className = "w-4 h-4" }) {
  return (
    <svg className={className} viewBox="0 0 24 24">
      <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.27 21.43 7.35 24 12 24z" />
      <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.35 0 3.27 2.57 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z" />
    </svg>
  );
}

const initialSettings = [
  {
    id: "clinical_alerts",
    label: "Clinical alerts & vital threshold alarms",
    description: "Receive priority alerts when patient readings exceed critical systolic (>160) or microalbumin thresholds.",
    icon: Bell,
    enabled: true,
  },
  {
    id: "consent_prompts",
    label: "Patient consent verification prompts",
    description: "Require cryptographic patient authorization before accessing longitudinal clinical vaults.",
    icon: Lock,
    enabled: true,
  },
  {
    id: "telemedicine",
    label: "Telemedicine & video consultation availability",
    description: "Allow accepted appointment patients to join verified Google Meet video consultations directly with you.",
    icon: Video,
    enabled: true,
  },
  {
    id: "care_notes",
    label: "Auto-generated care trajectory notes",
    description: "Generate structured clinical trajectory summaries following completed video consultations.",
    icon: FileText,
    enabled: true,
  },
  {
    id: "reminders",
    label: "Follow-up consultation reminders",
    description: "Automated schedule reminders for patients flagged with stage 2 hypertension or proteinuria.",
    icon: CalendarClock,
    enabled: true,
  },
  {
    id: "note_locking",
    label: "Secure note locking & digital seal",
    description: "Apply SHA-256 digital signature stamp upon finalizing medical consultation reports.",
    icon: ShieldCheck,
    enabled: true,
  },
];

export default function DoctorSettingsPage() {
  const { doctor } = useDoctorAuth();
  const [googleStatus, setGoogleStatus] = useState({ connected: false, configured: true, loading: true });
  const [connectingGoogle, setConnectingGoogle] = useState(false);

  const [preferences, setPreferences] = useState(() => {
    try {
      const stored = localStorage.getItem("biotrajectory_doc_settings");
      if (stored) {
        return JSON.parse(stored);
      }
    } catch {}
    return initialSettings.reduce((acc, s) => ({ ...acc, [s.id]: s.enabled }), {});
  });

  const [toast, setToast] = useState("");

  useEffect(() => {
    if (doctor?.uid) {
      consultationService.getGoogleConnectionStatus(doctor.uid).then((res) => {
        setGoogleStatus({
          connected: Boolean(res?.connected),
          configured: Boolean(res?.configured ?? true),
          loading: false,
        });
      });
    }
  }, [doctor?.uid]);

  const handleConnectGoogle = async () => {
    try {
      setConnectingGoogle(true);
      const { authUrl } = await consultationService.getGoogleAuthUrl();
      const width = 560;
      const height = 650;
      const left = window.screenX + (window.outerWidth - width) / 2;
      const top = window.screenY + (window.outerHeight - height) / 2;
      const popup = window.open(
        authUrl,
        "GoogleMeetAuth",
        `width=${width},height=${height},left=${left},top=${top},status=no,resizable=yes`
      );
      if (!popup || popup.closed || typeof popup.closed === "undefined") {
        window.location.href = authUrl;
      }
    } catch (err) {
      setToast(err?.message || "Failed to start Google connection.");
      setTimeout(() => setToast(""), 3500);
    } finally {
      setConnectingGoogle(false);
    }
  };

  const handleDisconnectGoogle = async () => {
    if (!window.confirm("Disconnect your Google account from Google Meet consultations?")) return;
    try {
      await consultationService.disconnectGoogleAccount();
      setGoogleStatus((prev) => ({ ...prev, connected: false }));
      setToast("Google account disconnected successfully.");
      setTimeout(() => setToast(""), 3000);
    } catch (err) {
      setToast(err?.message || "Failed to disconnect.");
      setTimeout(() => setToast(""), 3000);
    }
  };

  const toggleSetting = (id, label) => {
    setPreferences((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem("biotrajectory_doc_settings", JSON.stringify(next));
      } catch {}
      setToast(`${label}: ${next[id] ? "Enabled" : "Disabled"}`);
      setTimeout(() => setToast(""), 2500);
      return next;
    });
  };

  return (
    <div className="space-y-8 max-w-5xl mx-auto pb-12">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2 mb-2">
          <span className="text-[10px] font-bold uppercase tracking-[0.2em] px-2.5 py-1 rounded-full bg-cyan-100 dark:bg-cyan-900/40 text-cyan-700 dark:text-cyan-300">
            Practice Settings
          </span>
          <span className="text-[10px] font-bold uppercase tracking-[0.2em] px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
            <CheckCircle2 size={12} />
            Live Preferences Active
          </span>
        </div>

        <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">
          Clinical Workspace Preferences
        </h1>

        <p className="text-slate-600 dark:text-slate-400 mt-2 text-sm">
          Configure security, telemedicine controls, and automated clinical documentation workflows for your practice.
        </p>
      </div>

      {toast && (
        <div className="p-3.5 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-700 dark:text-cyan-300 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 size={16} className="text-cyan-500 shrink-0" />
          {toast}
        </div>
      )}

      {/* Google Meet Integration Card */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
              googleStatus.connected
                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                : "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
            }`}>
              {googleStatus.connected ? <GoogleMeetIcon className="w-6 h-6" /> : <GoogleIcon className="w-6 h-6" />}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Google Meet Telemedicine Account
                </h3>
                <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                  googleStatus.connected
                    ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                    : "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300"
                }`}>
                  {googleStatus.connected ? "Connected & Active" : "Not Connected"}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xl leading-relaxed">
                {googleStatus.connected
                  ? "Your Google account is authorized to create meeting spaces via Google Meet REST API v2. Video appointments generate genuine meeting rooms under this account."
                  : "Connect your Google account to enable genuine Google Meet spaces for accepted appointments. Requests scope meetings.space.created."}
              </p>
            </div>
          </div>

          <div className="shrink-0 sm:self-center">
            {googleStatus.connected ? (
              <button
                type="button"
                onClick={handleDisconnectGoogle}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:text-rose-700 border border-rose-200 dark:border-rose-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-all"
              >
                Disconnect Account
              </button>
            ) : (
              <button
                type="button"
                onClick={handleConnectGoogle}
                disabled={connectingGoogle}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition-all disabled:opacity-50"
              >
                <GoogleIcon className="w-4 h-4 bg-white rounded-full p-0.5" />
                {connectingGoogle ? "Connecting..." : "Connect Google Account"}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Settings list */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 rounded-xl bg-cyan-100 dark:bg-cyan-900/40 text-cyan-600 dark:text-cyan-300 flex items-center justify-center">
            <Stethoscope className="w-5 h-5" />
          </div>

          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Secure practice controls
            </h2>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              Active practitioner governance preferences
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {initialSettings.map(({ id, label, description, icon: Icon }) => {
            const isEnabled = preferences[id] ?? true;
            return (
              <div
                key={id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-4 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-white dark:bg-slate-900/80 flex items-center justify-center text-slate-500 dark:text-slate-300 shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>

                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white text-sm">
                      {label}
                    </p>

                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {description}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => toggleSetting(id, label)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                    isEnabled ? "bg-cyan-500" : "bg-slate-300 dark:bg-slate-700"
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                      isEnabled ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Security information */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-5">
        <div className="flex items-center gap-3">
          <RefreshCw className="w-5 h-5 text-blue-600 dark:text-blue-400" />

          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Compliance & Audit Log
            </h3>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              Verified clinical practice environment with continuous audit synchronization.
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400">
          <ShieldCheck size={16} className="shrink-0 mt-0.5 text-emerald-500" />

          <p>
            All consultations, prescriptions, and medical records are subject to strict role-based access boundaries and auditable doctor-patient consent sessions.
          </p>
        </div>
      </div>
    </div>
  );
}
