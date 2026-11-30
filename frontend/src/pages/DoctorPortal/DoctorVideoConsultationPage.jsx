import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import {
  Video,
  VideoOff,
  PhoneOff,
  MessageSquare,
  User,
  ShieldCheck,
  Calendar,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Send,
  ClipboardList,
  LockKeyhole,
} from "lucide-react";

import { useDoctorAuth } from "../../context/DoctorAuthContext";
import { useLanguage } from "../../context/LanguageContext";
import { doctorPatientService } from "../../services/doctorPatientService";
import {
  appointmentService,
  setCallStatusOverride,
  getGoogleMeetUrl,
  setMeetingUrlOverride,
} from "../../services/appointmentService";
import { consultationService } from "../../services/consultationService";

function GoogleIcon({ className = "w-4 h-4" }) {
  return (
    <svg className={className} viewBox="0 0 24 24">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.27 21.43 7.35 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.35 0 3.27 2.57 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
      />
    </svg>
  );
}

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

export default function DoctorVideoConsultationPage() {
  const [searchParams] = useSearchParams();
  const { doctor, isVerified } = useDoctorAuth();
  const { t, isHindi } = useLanguage();

  const [patients, setPatients] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [selectedPatientId, setSelectedPatientId] = useState(
    searchParams.get("patientId") || ""
  );

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  // Google Meet Consultation State
  const [copiedLink, setCopiedLink] = useState(false);
  const [googleStatus, setGoogleStatus] = useState({ connected: false, configured: true });
  const [callPhase, setCallPhase] = useState("idle"); // idle | starting | connected | ended | error
  const [activeRoomUrl, setActiveRoomUrl] = useState("");

  const [newMessage, setNewMessage] = useState("");
  const [chatMessages, setChatMessages] = useState([]);

  // Check Google connection status on mount
  useEffect(() => {
    let mounted = true;
    if (doctor?.uid) {
      consultationService.getGoogleConnectionStatus(doctor.uid).then((res) => {
        if (mounted) {
          setGoogleStatus({
            connected: Boolean(res?.connected),
            configured: Boolean(res?.configured ?? true),
          });
        }
      });
    }
    return () => {
      mounted = false;
    };
  }, [doctor?.uid]);

  // Subscribe to patient roster & doctor appointments
  useEffect(() => {
    if (!doctor?.uid) {
      setPatients([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    const unsubscribePatients = doctorPatientService.subscribeToDoctorPatients(
      doctor.uid,
      (data) => {
        setPatients(data);
        setLoading(false);
      },
      (err) => {
        console.error("Video consultation patient roster error:", err);
        setError(err?.message || "Unable to load patients.");
        setLoading(false);
      }
    );

    const unsubscribeAppointments = appointmentService.subscribeToDoctorAppointments(
      doctor.uid,
      (data) => {
        setAppointments(data);
      },
      (err) => {
        console.warn("Appointments subscription note:", err);
      }
    );

    return () => {
      unsubscribePatients?.();
      unsubscribeAppointments?.();
    };
  }, [doctor?.uid]);

  // Handle selected patient from URL or roster
  useEffect(() => {
    if (!patients.length) {
      setSelectedPatientId("");
      return;
    }

    const requestedId = searchParams.get("patientId");
    const requestedPatient = patients.find(
      (p) => p.id === requestedId || p.patientId === requestedId
    );

    const existingSelection = patients.find(
      (p) => p.id === selectedPatientId || p.patientId === selectedPatientId
    );

    if (requestedPatient) {
      setSelectedPatientId(requestedPatient.patientId);
    } else if (!existingSelection) {
      setSelectedPatientId(patients[0].patientId);
    }
  }, [patients, searchParams, selectedPatientId]);

  const selectedPatient = useMemo(
    () => patients.find((p) => p.patientId === selectedPatientId) || null,
    [patients, selectedPatientId]
  );

  // Find matching accepted video appointment for this patient
  const targetAppointment = useMemo(() => {
    if (!selectedPatientId) return null;

    const requestedAptId = searchParams.get("appointmentId");
    if (requestedAptId) {
      const found = appointments.find((a) => a.id === requestedAptId);
      if (found) return found;
    }

    return (
      appointments.find(
        (a) =>
          (a.patientId === selectedPatientId || a.id === selectedPatientId) &&
          a.type === "video" &&
          a.status === "ACCEPTED"
      ) ||
      appointments.find(
        (a) => a.patientId === selectedPatientId || a.id === selectedPatientId
      ) ||
      null
    );
  }, [appointments, selectedPatientId, searchParams]);

  // Synchronize local callPhase with appointment callStatus
  useEffect(() => {
    if (targetAppointment) {
      if (targetAppointment.callStatus === "ACTIVE") {
        setCallPhase("connected");
        const url = getGoogleMeetUrl(targetAppointment);
        if (url) setActiveRoomUrl(url);
      } else if (targetAppointment.callStatus === "ENDED") {
        setCallPhase("ended");
      } else if (callPhase !== "starting") {
        setCallPhase("idle");
      }
    }
  }, [targetAppointment]);

  const isEligibleToStart = useMemo(() => {
    return (
      isVerified &&
      targetAppointment &&
      targetAppointment.status === "ACCEPTED" &&
      targetAppointment.type === "video"
    );
  }, [isVerified, targetAppointment]);

  // Current Google Meet URL from appointment
  const currentMeetUrl = useMemo(() => {
    if (!targetAppointment) return "";
    return getGoogleMeetUrl(targetAppointment) || activeRoomUrl || "";
  }, [targetAppointment, activeRoomUrl]);

  const handleCopyMeetLink = (url) => {
    const linkToCopy = url || currentMeetUrl || activeRoomUrl;
    if (!linkToCopy) return;
    navigator.clipboard
      .writeText(linkToCopy)
      .then(() => {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2000);
      })
      .catch(() => {});
  };

  const handleConnectGoogle = async () => {
    try {
      setError("");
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
      setError(err?.message || "Failed to start Google connection.");
    }
  };

  // Start Google Meet Consultation
  const handleStartGoogleMeet = async () => {
    if (!targetAppointment?.id) {
      setError(
        isHindi ? "कोई वैध अपॉइंटमेंट नहीं मिला।" : "No valid appointment found."
      );
      return;
    }

    if (!isEligibleToStart) {
      setError(
        isHindi
          ? "केवल स्वीकृत वीडियो अपॉइंटमेंट के लिए कॉल शुरू की जा सकती है।"
          : "Consultations can only be started for accepted video appointments."
      );
      return;
    }

    setError("");
    setCallPhase("starting");

    try {
      const result = await consultationService.startConsultation(targetAppointment.id);
      const finalUrl = result.roomUrl || currentMeetUrl;

      setActiveRoomUrl(finalUrl);
      setMeetingUrlOverride(targetAppointment.id, finalUrl);
      setCallStatusOverride(targetAppointment.id, "ACTIVE");
      setCallPhase("connected");

      // Open genuine Google Meet in a new tab/window
      if (finalUrl) {
        window.open(finalUrl, "_blank", "noopener,noreferrer");
      }
    } catch (err) {
      console.error("Failed to launch Google Meet:", err);
      setError(err?.message || "Failed to launch Google Meet consultation.");
      setCallPhase("error");
    }
  };

  // End Consultation Handler
  const handleEndConsultation = async () => {
    if (targetAppointment?.id) {
      try {
        await consultationService.endConsultation(targetAppointment.id);
      } catch (err) {
        console.warn("End consultation notification error:", err);
      }
      setCallStatusOverride(targetAppointment.id, "ENDED");
    }
    setCallPhase("ended");
  };

  const handleRefresh = async () => {
    if (!doctor?.uid) return;
    setRefreshing(true);
    setError("");

    try {
      const data = await doctorPatientService.getDoctorPatients(doctor.uid);
      setPatients(data);
      const gStatus = await consultationService.getGoogleConnectionStatus(doctor.uid);
      setGoogleStatus({
        connected: Boolean(gStatus?.connected),
        configured: Boolean(gStatus?.configured ?? true),
      });
    } catch (err) {
      console.error("Patient roster refresh failed:", err);
      setError(err?.message || "Unable to refresh patients.");
    } finally {
      setRefreshing(false);
    }
  };

  const handleSendMessage = (event) => {
    event.preventDefault();
    if (!newMessage.trim()) return;

    setChatMessages((previous) => [
      ...previous,
      {
        id: `${Date.now()}-${previous.length}`,
        text: newMessage.trim(),
        sender: "doctor",
        time: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
      },
    ]);
    setNewMessage("");
  };

  const patientName =
    selectedPatient?.name ||
    selectedPatient?.patientName ||
    targetAppointment?.patientName ||
    "Patient";

  return (
    <div className="space-y-6 pb-12 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap mb-2">
            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300">
              {t("consultation.videoConsultation", {}, "Video Consultation")}
            </span>

            {isVerified && (
              <span className="text-xs font-semibold px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                Verified Doctor
              </span>
            )}

            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-teal-100 dark:bg-teal-950/40 text-teal-700 dark:text-teal-400 flex items-center gap-1.5 shadow-sm">
              <GoogleMeetIcon className="w-3.5 h-3.5" />
              Google Meet Integration
            </span>
          </div>

          <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">
            {isHindi ? "वीडियो परामर्श कार्यक्षेत्र" : "Video Consultation Workspace"}
          </h1>

          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {isHindi
              ? "स्वीकृत वीडियो नियुक्तियों के लिए गूगल मीट (Google Meet) के माध्यम से सुरक्षित परामर्श संचालित करें।"
              : "Conduct secure, clinical video consultations via Google Meet with accepted patients."}
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={loading || refreshing}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-50 transition-all shadow-sm"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
          {isHindi ? "रिफ्रेश" : "Refresh"}
        </button>
      </div>

      {/* Google Connection Notice if unlinked */}
      {!googleStatus.connected && (
        <div className="rounded-2xl p-4 bg-gradient-to-r from-blue-500/10 via-amber-500/10 to-transparent border border-blue-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-900/50 text-blue-600 flex items-center justify-center shrink-0">
              <GoogleIcon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                Connect your Google Account to create Google Meet spaces
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                A connected Google account is required to generate meeting spaces for your video appointments.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleConnectGoogle}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shrink-0 flex items-center gap-2 shadow-sm"
          >
            <GoogleIcon className="w-3.5 h-3.5 bg-white rounded-full p-0.5" />
            Connect Google
          </button>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-sm flex items-start gap-2">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Workspace Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left column: Patient / Appointment roster */}
        <div className="lg:col-span-1 rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <User className="w-5 h-5 text-blue-500" />
              {isHindi ? "मरीज और नियुक्तियां" : "Patients & Appointments"}
            </h2>
            <span className="text-xs text-slate-500">{loading ? "—" : patients.length}</span>
          </div>

          {loading ? (
            <div className="py-8 text-center text-slate-500 text-sm">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2" />
              Loading roster...
            </div>
          ) : patients.length === 0 ? (
            <div className="py-8 text-center">
              <User className="w-8 h-8 mx-auto text-slate-400 mb-2" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                No patients available
              </p>
              <Link
                to="/doctor/appointments"
                className="inline-block mt-3 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                View Appointments
              </Link>
            </div>
          ) : (
            <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
              {patients.map((patient) => {
                const name = patient.name || patient.patientName || "Patient";
                const isSelected = selectedPatientId === patient.patientId;
                const patientApts = appointments.filter(
                  (a) => a.patientId === patient.patientId
                );
                const hasAcceptedVideo = patientApts.some(
                  (a) => a.type === "video" && a.status === "ACCEPTED"
                );

                return (
                  <button
                    type="button"
                    key={patient.patientId}
                    onClick={() => setSelectedPatientId(patient.patientId)}
                    className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left transition-all ${
                      isSelected
                        ? "bg-blue-50 dark:bg-blue-950/30 border-blue-400 dark:border-blue-700"
                        : "bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:border-blue-300"
                    }`}
                  >
                    <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 flex items-center justify-center font-bold shrink-0">
                      {name.charAt(0).toUpperCase()}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {name}
                        </p>
                        {hasAcceptedVideo && (
                          <span
                            className="w-2 h-2 rounded-full bg-emerald-500"
                            title="Accepted Video Appointment Ready"
                          />
                        )}
                      </div>
                      <p className="text-xs text-slate-500 truncate">
                        {patient.nextFollowUp || patient.status}
                      </p>
                    </div>

                    {isSelected && (
                      <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right column: Google Meet Consultation Workspace */}
        <div className="lg:col-span-2 space-y-5">
          <div className="rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-purple-100 dark:bg-purple-900/40 text-purple-600 dark:text-purple-300 flex items-center justify-center">
                  <Video className="w-6 h-6" />
                </div>

                <div>
                  <h2 className="font-bold text-slate-900 dark:text-white">
                    {t("consultation.consultationWorkspace", {}, "Consultation Workspace")}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {selectedPatient ? patientName : "Select a patient to continue"}
                  </p>
                </div>
              </div>

              {/* Status Pill */}
              <div className="flex items-center gap-2">
                {callPhase === "connected" && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 animate-pulse">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    {t("consultation.callActive", {}, "Consultation Live")}
                  </span>
                )}
                {callPhase === "starting" && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-blue-100 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400">
                    <RefreshCw className="w-3 h-3 animate-spin" />
                    Launching Meet...
                  </span>
                )}
                {callPhase === "ended" && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                    {t("consultation.callEndedSuccess", {}, "Consultation Ended")}
                  </span>
                )}
              </div>
            </div>

            {/* Google Meet Consultation View */}
            {!selectedPatient ? (
              <div className="aspect-video rounded-2xl bg-slate-950 flex flex-col items-center justify-center text-center p-6">
                <VideoOff className="w-12 h-12 text-slate-500 mb-3" />
                <p className="text-white font-semibold">No patient selected</p>
                <p className="text-xs text-slate-400 mt-1">
                  Choose a patient from the roster to start or manage a consultation.
                </p>
              </div>
            ) : callPhase === "connected" ? (
              <div className="aspect-video rounded-2xl bg-gradient-to-br from-slate-900 via-slate-950 to-teal-950/80 border border-teal-500/30 flex flex-col items-center justify-center text-center p-6 relative overflow-hidden shadow-inner">
                <div className="absolute top-4 right-4 flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 animate-pulse">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    Google Meet Live
                  </span>
                </div>

                <div className="w-20 h-20 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center p-3 mb-4 shadow-xl">
                  <GoogleMeetIcon className="w-12 h-12" />
                </div>

                <h3 className="text-xl font-bold text-white">Google Meet Consultation Live</h3>
                <p className="text-xs text-teal-300 mt-1">
                  Patient: <span className="font-semibold text-white">{patientName}</span> ({selectedPatient?.patientId})
                </p>

                {currentMeetUrl && (
                  <div className="mt-4 px-4 py-2 rounded-xl bg-black/40 border border-white/10 text-xs font-mono text-teal-300 flex items-center gap-2">
                    <span>{currentMeetUrl}</span>
                  </div>
                )}

                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => window.open(currentMeetUrl, "_blank", "noopener,noreferrer")}
                    className="px-5 py-2.5 rounded-xl bg-teal-500 hover:bg-teal-600 text-white font-bold text-xs flex items-center gap-2 shadow-lg transition-all"
                  >
                    <GoogleMeetIcon className="w-4 h-4" />
                    Open Google Meet Window
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCopyMeetLink(currentMeetUrl)}
                    className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs border border-white/20 flex items-center gap-2 transition-all"
                  >
                    {copiedLink ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        Copied!
                      </>
                    ) : (
                      <>
                        <ClipboardList className="w-4 h-4" />
                        Copy Link
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleEndConsultation}
                    className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs flex items-center gap-2 transition-all"
                  >
                    <PhoneOff className="w-4 h-4" />
                    End Consultation
                  </button>
                </div>
              </div>
            ) : (
              <div className="aspect-video rounded-2xl bg-slate-950 flex flex-col items-center justify-center text-center p-6 relative">
                <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-teal-600 to-blue-600 flex items-center justify-center text-white text-3xl font-bold">
                  {patientName.charAt(0).toUpperCase()}
                </div>

                <h3 className="text-white text-lg font-bold mt-4">{patientName}</h3>

                {targetAppointment ? (
                  <div className="mt-2 text-xs text-slate-300 space-y-1">
                    <p>
                      {targetAppointment.appointmentDate} · {targetAppointment.appointmentTime}
                    </p>
                    <p className="text-slate-400">
                      {targetAppointment.reason || "General Clinical Consultation"}
                    </p>
                  </div>
                ) : (
                  <p className="text-slate-400 text-xs mt-1">
                    No accepted video appointments for this patient.
                  </p>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  {isEligibleToStart ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Ready for Google Meet Video Consultation
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500/20 text-amber-300 text-xs font-semibold">
                      <LockKeyhole className="w-3.5 h-3.5" />
                      {targetAppointment?.status !== "ACCEPTED"
                        ? "Appointment Pending Doctor Acceptance"
                        : targetAppointment?.type !== "video"
                        ? "Clinic In-Person Appointment"
                        : "Session Ready to Start"}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 mt-5 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-600 dark:text-slate-400">
                {callPhase === "connected" ? (
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                    Consultation in progress via Google Meet
                  </span>
                ) : callPhase === "starting" ? (
                  <span className="text-teal-600 dark:text-teal-400 flex items-center gap-1.5">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Launching Google Meet consultation...
                  </span>
                ) : (
                  <div className="flex flex-col gap-0.5">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      Google Meet Telemedicine
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Click "Start Meeting" to open the session in a new tab and notify the patient.
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                {callPhase === "connected" ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleCopyMeetLink(currentMeetUrl)}
                      className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5"
                    >
                      {copiedLink ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <ClipboardList className="w-3.5 h-3.5" />
                      )}
                      {copiedLink ? "Copied" : "Copy Link"}
                    </button>

                    <button
                      type="button"
                      onClick={handleEndConsultation}
                      className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-2 shadow-sm transition-all"
                    >
                      <PhoneOff className="w-4 h-4" />
                      End Call
                    </button>
                  </>
                ) : (
                  <>
                    {currentMeetUrl && (
                      <button
                        type="button"
                        onClick={() => handleCopyMeetLink(currentMeetUrl)}
                        className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5"
                      >
                        {copiedLink ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <ClipboardList className="w-3.5 h-3.5" />
                        )}
                        {copiedLink ? "Copied" : "Copy Link"}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleStartGoogleMeet}
                      disabled={!isEligibleToStart || callPhase === "starting"}
                      className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-teal-600 to-blue-600 hover:from-teal-700 hover:to-blue-700 text-white text-xs font-bold flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed shadow-md transition-all"
                    >
                      {callPhase === "starting" ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          Launching...
                        </>
                      ) : (
                        <>
                          <GoogleMeetIcon className="w-4 h-4" />
                          Start Meeting
                        </>
                      )}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Patient appointment details card */}
          {selectedPatient && (
            <div className="rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
              <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-4">
                <Calendar className="w-5 h-5 text-blue-500" />
                {isHindi ? "अपॉइंटमेंट जानकारी" : "Appointment Details"}
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800">
                  <p className="text-xs text-slate-500">Patient ID</p>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white break-all">
                    {selectedPatient.patientId}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800">
                  <p className="text-xs text-slate-500">Appointment Type</p>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white capitalize">
                    {targetAppointment?.type || "video"} Consultation
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800">
                  <p className="text-xs text-slate-500">Status</p>
                  <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                    {targetAppointment?.status || selectedPatient.status}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800">
                  <p className="text-xs text-slate-500">Scheduled Time</p>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {targetAppointment
                      ? `${targetAppointment.appointmentDate} at ${targetAppointment.appointmentTime}`
                      : selectedPatient.nextFollowUp}
                  </p>
                </div>
              </div>

              {targetAppointment?.reason && (
                <div className="mt-4 p-3 rounded-xl bg-slate-50 dark:bg-slate-800">
                  <p className="text-xs text-slate-500 font-semibold mb-1">
                    Chief Reason for Consultation
                  </p>
                  <p className="text-sm text-slate-700 dark:text-slate-300">
                    {targetAppointment.reason}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Clinical Consultation Notes */}
          <div className="rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-2">
              <MessageSquare className="w-5 h-5 text-blue-500" />
              {t("consultation.sessionNotes", {}, "Clinical Consultation Notes")}
            </h3>

            <div className="space-y-3 max-h-52 overflow-y-auto">
              {chatMessages.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-5">
                  No notes recorded yet in this consultation session.
                </p>
              ) : (
                chatMessages.map((message) => (
                  <div key={message.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800">
                    <div className="flex justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        {message.sender === "doctor" ? "Doctor Note" : "Observation"}
                      </span>
                      <span className="text-[10px] text-slate-400">{message.time}</span>
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-300 mt-1">
                      {message.text}
                    </p>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleSendMessage} className="flex gap-2 mt-4">
              <input
                type="text"
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                placeholder="Write consultation note or observation..."
                className="flex-1 min-w-0 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="submit"
                disabled={!newMessage.trim()}
                className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50 transition-all"
                title="Add note"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
