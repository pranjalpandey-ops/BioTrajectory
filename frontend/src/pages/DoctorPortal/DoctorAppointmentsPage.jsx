import React, { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Calendar as CalendarIcon,
  Clock,
  Video,
  User,
  CheckCircle2,
  XCircle,
  AlertCircle,
  CalendarDays,
  List,
  RefreshCw,
  Search,
  Building,
  ExternalLink,
  ShieldCheck,
  Link2,
  Copy,
  Check,
  X,
} from "lucide-react";

import { useDoctorAuth } from "../../context/DoctorAuthContext";
import { useLanguage } from "../../context/LanguageContext";
import { appointmentService } from "../../services/appointmentService";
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

function getToday() {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}

function formatDate(value) {
  if (!value) return "Date not provided";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function statusStyle(status) {
  switch (status) {
    case "ACCEPTED":
      return "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300";
    case "REJECTED":
      return "bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300";
    case "COMPLETED":
      return "bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300";
    case "CANCELLED":
      return "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400";
    default:
      return "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300";
  }
}

export default function DoctorAppointmentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { doctor, isVerified } = useDoctorAuth();
  const { isHindi } = useLanguage();

  const [appointments, setAppointments] = useState([]);
  const [activeTab, setActiveTab] = useState("all");
  const [viewMode, setViewMode] = useState("list");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState(null);
  const [startingCallId, setStartingCallId] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [toastMessage, setToastMessage] = useState("");
  const [copiedId, setCopiedId] = useState(null);

  // Google Meet Connection State
  const [googleStatus, setGoogleStatus] = useState({
    connected: false,
    configured: true,
    loading: true,
  });
  const [connectingGoogle, setConnectingGoogle] = useState(false);
  const [googleModalOpen, setGoogleModalOpen] = useState(false);

  // Check Google Meet connection status on load
  const checkGoogleStatus = async () => {
    if (!doctor?.uid) return;
    try {
      const res = await consultationService.getGoogleConnectionStatus(doctor.uid);
      setGoogleStatus({
        connected: Boolean(res?.connected),
        configured: Boolean(res?.configured ?? true),
        loading: false,
      });
    } catch {
      setGoogleStatus({ connected: false, configured: false, loading: false });
    }
  };

  useEffect(() => {
    checkGoogleStatus();
  }, [doctor?.uid]);

  // Handle post-OAuth redirect query or window message
  useEffect(() => {
    if (searchParams.get("google_connected") === "true") {
      setGoogleStatus((prev) => ({ ...prev, connected: true, loading: false }));
      setToastMessage(
        isHindi
          ? "गूगल मीट सफलतापूर्वक कनेक्ट हुआ!"
          : "Google Meet connected successfully! You can now accept video appointments."
      );
      setSearchParams((params) => {
        params.delete("google_connected");
        return params;
      });
      setTimeout(() => setToastMessage(""), 4000);
    }

    const handleMessage = (e) => {
      if (e.data?.type === "GOOGLE_MEET_CONNECTED") {
        setGoogleStatus((prev) => ({ ...prev, connected: true, loading: false }));
        setToastMessage(
          isHindi
            ? "गूगल मीट सफलतापूर्वक कनेक्ट हुआ!"
            : "Google Meet connected successfully! You can now accept video appointments."
        );
        setGoogleModalOpen(false);
        setTimeout(() => setToastMessage(""), 4000);
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [searchParams, setSearchParams, isHindi]);

  // Subscribe to doctor appointments
  useEffect(() => {
    if (!doctor?.uid || !isVerified) {
      setAppointments([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    const unsubscribe = appointmentService.subscribeToDoctorAppointments(
      doctor.uid,
      (data) => {
        setAppointments(Array.isArray(data) ? data : []);
        setLoading(false);
        setError("");
      },
      (err) => {
        console.error("Appointment subscription failed:", err);
        setError(err?.message || "Unable to load appointments.");
        setLoading(false);
      }
    );

    return unsubscribe;
  }, [doctor?.uid, isVerified]);

  const handleRefresh = async () => {
    if (!doctor?.uid || !isVerified) {
      setError("A verified doctor account is required.");
      return;
    }

    setRefreshing(true);
    setError("");

    try {
      const data = await appointmentService.getDoctorAppointments(doctor.uid);
      setAppointments(Array.isArray(data) ? data : []);
      await checkGoogleStatus();
    } catch (err) {
      console.error("Manual refresh failed:", err);
      setError(err?.message || "Unable to refresh appointments.");
    } finally {
      setRefreshing(false);
    }
  };

  const handleConnectGoogle = async () => {
    try {
      setConnectingGoogle(true);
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
      console.error("Google auth URL initiation failed:", err);
      setError(err?.message || "Failed to start Google account connection.");
    } finally {
      setConnectingGoogle(false);
    }
  };

  const handleDisconnectGoogle = async () => {
    if (!window.confirm("Are you sure you want to disconnect your Google account from Google Meet?")) {
      return;
    }
    try {
      await consultationService.disconnectGoogleAccount();
      setGoogleStatus((prev) => ({ ...prev, connected: false }));
      setToastMessage(
        isHindi ? "गूगल मीट डिस्कनेक्ट कर दिया गया।" : "Google Meet disconnected."
      );
      setTimeout(() => setToastMessage(""), 3000);
    } catch (err) {
      setError(err?.message || "Failed to disconnect Google account.");
    }
  };

  const handleUpdateStatus = async (appointmentId, status) => {
    if (!doctor?.uid || !isVerified) {
      setError("A verified doctor account is required.");
      return;
    }

    try {
      setUpdatingId(appointmentId);
      setError("");

      const targetApt = appointments.find((a) => a.id === appointmentId);

      // If accepting a video appointment, use backend Google Meet creator
      if (status === "ACCEPTED" && targetApt?.type === "video") {
        try {
          const res = await consultationService.acceptAppointment(appointmentId);
          setAppointments((prev) =>
            prev.map((a) =>
              a.id === appointmentId
                ? {
                    ...a,
                    status: "ACCEPTED",
                    meetingUrl: res.meetingUrl,
                    meetingUri: res.meetingUrl,
                    callStatus: "WAITING",
                  }
                : a
            )
          );
          setToastMessage(
            isHindi
              ? "अपॉइंटमेंट स्वीकृत! गूगल मीट स्पेस तैयार है।"
              : "Video appointment accepted! Google Meet space created successfully."
          );
        } catch (err) {
          if (err.isGoogleNotConnected) {
            setGoogleModalOpen(true);
            setError(
              isHindi
                ? "गूगल अकाउंट कनेक्ट नहीं है। वीडियो अपॉइंटमेंट स्वीकार करने के लिए कृपया अपना गूगल अकाउंट कनेक्ट करें।"
                : "Google account not connected. Connect your Google account to create Google Meet appointments."
            );
          } else {
            setError(err?.message || "Failed to accept video appointment with Google Meet.");
          }
          return;
        }
      } else {
        await appointmentService.updateStatus(appointmentId, status);
        setAppointments((prev) =>
          prev.map((a) => (a.id === appointmentId ? { ...a, status } : a))
        );
        setToastMessage(
          isHindi
            ? `अपॉइंटमेंट स्थिति ${status} में अपडेट की गई।`
            : `Appointment status updated to ${status}.`
        );
      }

      setTimeout(() => setToastMessage(""), 3500);
    } catch (err) {
      console.error("Appointment update failed:", err);
      setError(err?.message || "Could not update appointment.");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleStartMeeting = async (apt) => {
    try {
      setStartingCallId(apt.id);
      setError("");

      const res = await consultationService.startConsultation(apt.id);
      const urlToOpen = res.roomUrl || apt.meetingUrl;

      // Update callStatus locally for immediate feedback
      setAppointments((prev) =>
        prev.map((a) =>
          a.id === apt.id ? { ...a, callStatus: "ACTIVE", meetingUrl: urlToOpen } : a
        )
      );

      if (urlToOpen) {
        window.open(urlToOpen, "_blank", "noopener,noreferrer");
      }

      setToastMessage(
        isHindi ? "गूगल मीट सत्र सक्रिय हो गया है।" : "Google Meet consultation started in new tab."
      );
      setTimeout(() => setToastMessage(""), 3500);
    } catch (err) {
      console.error("Failed to start Google Meet call:", err);
      setError(err?.message || "Failed to start Google Meet consultation.");
    } finally {
      setStartingCallId(null);
    }
  };

  const handleCopyLink = (aptId, url) => {
    if (!url) return;
    navigator.clipboard.writeText(url).then(() => {
      setCopiedId(aptId);
      setTimeout(() => setCopiedId(null), 2000);
    });
  };

  const filteredAppointments = useMemo(() => {
    let list = [...appointments];

    if (activeTab === "today") {
      list = list.filter((apt) => apt.appointmentDate === getToday());
    } else if (activeTab === "video") {
      list = list.filter((apt) => apt.type === "video");
    } else if (activeTab === "in-person") {
      list = list.filter((apt) => apt.type === "in-person");
    } else if (activeTab === "completed") {
      list = list.filter((apt) => apt.status === "COMPLETED");
    } else if (activeTab === "pending") {
      list = list.filter((apt) => apt.status === "PENDING");
    }

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      list = list.filter((apt) => {
        return (
          (apt.patientName || "").toLowerCase().includes(query) ||
          (apt.reason || "").toLowerCase().includes(query) ||
          (apt.appointmentDate || "").toLowerCase().includes(query) ||
          (apt.type || "").toLowerCase().includes(query) ||
          (apt.id || "").toLowerCase().includes(query)
        );
      });
    }

    return list.sort((a, b) => {
      const dateA = `${a.appointmentDate || ""}T${a.appointmentTime || ""}`;
      const dateB = `${b.appointmentDate || ""}T${b.appointmentTime || ""}`;
      return dateB.localeCompare(dateA);
    });
  }, [appointments, activeTab, searchQuery]);

  const tabs = [
    { id: "all", label: isHindi ? "सभी नियुक्तियां" : "All Appointments" },
    { id: "pending", label: isHindi ? "लंबित अनुरोध" : "Pending Requests" },
    { id: "today", label: isHindi ? "आज का कार्यक्रम" : "Today's Schedule" },
    { id: "video", label: isHindi ? "वीडियो परामर्श" : "Video Consultations" },
    { id: "in-person", label: isHindi ? "प्रत्यक्ष मुलाकात" : "In-Person Visits" },
    { id: "completed", label: isHindi ? "पूर्ण" : "Completed" },
  ];

  const counts = {
    total: appointments.length,
    pending: appointments.filter((a) => a.status === "PENDING").length,
    accepted: appointments.filter((a) => a.status === "ACCEPTED").length,
    completed: appointments.filter((a) => a.status === "COMPLETED").length,
  };

  if (!isVerified) {
    return (
      <div className="p-6 rounded-2xl border border-amber-200 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300">
        <AlertCircle className="inline mr-2" size={18} />
        Doctor verification is required to access appointment management.
      </div>
    );
  }

  return (
    <div className="space-y-7 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold px-3 py-1 rounded-full bg-teal-100 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300">
            {isHindi ? "क्लिनिक शेड्यूलिंग" : "Practice Scheduling"}
          </span>

          <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white mt-3">
            {isHindi ? "परामर्श नियुक्तियां" : "Consultation Appointments"}
          </h1>

          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {isHindi
              ? "अपने मरीजों से प्राप्त परामर्श अनुरोध प्रबंधित करें और वास्तविक गूगल मीट सत्र शुरू करें।"
              : "Manage patient consultation requests with authenticated Google Meet sessions."}
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={loading || refreshing}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50 transition-all shadow-sm"
        >
          <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
          {refreshing ? "Refreshing..." : isHindi ? "रिफ्रेश" : "Refresh"}
        </button>
      </div>

      {/* Google Meet Connection Status Banner */}
      <div
        className={`p-4 md:p-5 rounded-2xl border transition-all ${
          googleStatus.connected
            ? "bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-transparent border-emerald-500/30 dark:border-emerald-500/20"
            : "bg-gradient-to-r from-blue-500/10 via-amber-500/10 to-transparent border-blue-500/30 dark:border-blue-500/20"
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 shadow-sm ${
                googleStatus.connected
                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300"
                  : "bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300"
              }`}
            >
              {googleStatus.connected ? (
                <GoogleMeetIcon className="w-6 h-6" />
              ) : (
                <GoogleIcon className="w-6 h-6" />
              )}
            </div>

            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold text-slate-900 dark:text-white text-base">
                  {googleStatus.connected
                    ? isHindi
                      ? "गूगल मीट कनेक्ट है"
                      : "Google Meet Connected"
                    : isHindi
                    ? "गूगल अकाउंट कनेक्ट करें"
                    : "Connect Google Account for Video Appointments"}
                </h3>
                {googleStatus.connected && (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                    <CheckCircle2 size={12} />
                    Ready for Telemedicine
                  </span>
                )}
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
                {googleStatus.connected
                  ? isHindi
                    ? "स्वीकृत वीडियो नियुक्तियों के लिए आपके गूगल अकाउंट के तहत वास्तविक गूगल मीट स्पेस बनाए जाते हैं।"
                    : "Accepted video appointments will automatically generate genuine, unique Google Meet spaces under your connected Google account."
                  : isHindi
                  ? "वीडियो अपॉइंटमेंट स्वीकार करने के लिए गूगल अकाउंट कनेक्ट करें (Google Meet API)। बिना कनेक्शन के वीडियो अपॉइंटमेंट स्वीकार नहीं किए जा सकते।"
                  : "Connect your Google account to enable Google Meet appointments. Only verified spaces under your authorized account are used."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:self-center shrink-0">
            {googleStatus.connected ? (
              <button
                type="button"
                onClick={handleDisconnectGoogle}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 border border-slate-200 dark:border-slate-800 hover:border-rose-300 bg-white dark:bg-slate-900 transition-all"
              >
                Disconnect
              </button>
            ) : (
              <button
                type="button"
                onClick={handleConnectGoogle}
                disabled={connectingGoogle}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-sm hover:shadow transition-all disabled:opacity-50"
              >
                <GoogleIcon className="w-4 h-4 bg-white rounded-full p-0.5" />
                {connectingGoogle
                  ? "Connecting..."
                  : isHindi
                  ? "गूगल अकाउंट कनेक्ट करें"
                  : "Connect Google Account"}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 rounded-xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm">
          <p className="text-xs text-slate-500">Total</p>
          <p className="text-2xl font-bold text-slate-900 dark:text-white">
            {loading ? "—" : counts.total}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm">
          <p className="text-xs text-slate-500">Pending</p>
          <p className="text-2xl font-bold text-amber-600">
            {loading ? "—" : counts.pending}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm">
          <p className="text-xs text-slate-500">Accepted</p>
          <p className="text-2xl font-bold text-emerald-600">
            {loading ? "—" : counts.accepted}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm">
          <p className="text-xs text-slate-500">Completed</p>
          <p className="text-2xl font-bold text-blue-600">
            {loading ? "—" : counts.completed}
          </p>
        </div>
      </div>

      {/* Search Bar */}
      <div className="bg-white dark:bg-slate-900 p-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center gap-3 shadow-sm">
        <Search className="w-4 h-4 text-slate-400 ml-2" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={
            isHindi
              ? "मरीज का नाम, समस्या, दिनांक या आईडी से खोजें..."
              : "Search by patient name, reason, date, or appointment ID..."
          }
          className="w-full py-2 bg-transparent text-sm text-slate-900 dark:text-white outline-none"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            className="text-xs text-blue-600 px-2 hover:underline"
          >
            Clear
          </button>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-sm flex items-start gap-2.5">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="flex-1">
            <span>{error}</span>
            {!googleStatus.connected && (
              <button
                type="button"
                onClick={handleConnectGoogle}
                className="block mt-2 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
              >
                Connect Google Account Now →
              </button>
            )}
          </div>
        </div>
      )}

      {/* Filters and View Controls */}
      <div className="flex flex-col gap-3">
        <div className="flex gap-2 overflow-x-auto pb-2">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                activeTab === tab.id
                  ? "bg-blue-600 text-white shadow-sm"
                  : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-slate-300"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex gap-2 justify-end">
          <button
            type="button"
            onClick={() => setViewMode("list")}
            className={`p-2 rounded-lg transition-all ${
              viewMode === "list"
                ? "bg-blue-600 text-white"
                : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
            }`}
            title="List View"
          >
            <List size={18} />
          </button>

          <button
            type="button"
            onClick={() => setViewMode("calendar")}
            className={`p-2 rounded-lg transition-all ${
              viewMode === "calendar"
                ? "bg-blue-600 text-white"
                : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
            }`}
            title="Calendar View"
          >
            <CalendarDays size={18} />
          </button>
        </div>
      </div>

      {/* Appointment List / Calendar */}
      {loading ? (
        <div className="text-center py-16 text-slate-500">
          <RefreshCw className="animate-spin mx-auto mb-3" />
          Loading appointments...
        </div>
      ) : filteredAppointments.length === 0 ? (
        <div className="text-center py-14 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          <CalendarIcon className="mx-auto mb-3 text-slate-400" size={34} />
          <p className="font-semibold text-slate-800 dark:text-white">
            {isHindi ? "कोई नियुक्ति नहीं मिली" : "No appointments found"}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {isHindi
              ? "मरीजों द्वारा बुक की गई नियुक्तियां यहां दिखाई देंगी।"
              : "Appointments booked by patients will appear here."}
          </p>
        </div>
      ) : viewMode === "list" ? (
        <div className="space-y-4">
          {filteredAppointments.map((apt) => (
            <div
              key={apt.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm hover:border-slate-300 dark:hover:border-slate-700 transition-all"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-xl bg-blue-100 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0">
                    <User size={22} />
                  </div>

                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-bold text-slate-900 dark:text-white">
                        {apt.patientName || "Patient"}
                      </h3>
                      {apt.callStatus === "ACTIVE" && (
                        <span className="flex items-center gap-1.5 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 animate-pulse">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                          Meet Live
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {apt.reason || "No reason provided"}
                    </p>

                    <div className="flex flex-wrap gap-3 mt-3 text-xs text-slate-500 dark:text-slate-400">
                      <span className="flex items-center gap-1">
                        <CalendarIcon size={14} />
                        {formatDate(apt.appointmentDate)}
                      </span>

                      <span className="flex items-center gap-1">
                        <Clock size={14} />
                        {apt.appointmentTime || "Time not provided"}
                      </span>

                      <span className="flex items-center gap-1">
                        {apt.type === "video" ? (
                          <Video size={14} className="text-purple-500" />
                        ) : (
                          <Building size={14} className="text-sky-500" />
                        )}
                        {apt.type === "video" ? "Google Meet Video" : "In-Person Visit"}
                      </span>

                      {apt.meetingUrl && (
                        <span className="flex items-center gap-1 font-mono text-[11px] text-teal-600 dark:text-teal-400">
                          <GoogleMeetIcon className="w-3 h-3" />
                          {apt.meetingUrl.replace("https://meet.google.com/", "")}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <span
                    className={`text-xs font-semibold px-3 py-1.5 rounded-full ${statusStyle(
                      apt.status
                    )}`}
                  >
                    {apt.status || "PENDING"}
                  </span>

                  {/* Pending actions */}
                  {apt.status === "PENDING" && (
                    <>
                      <button
                        disabled={updatingId === apt.id}
                        onClick={() => handleUpdateStatus(apt.id, "ACCEPTED")}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50 flex items-center gap-1.5 transition-all shadow-sm"
                      >
                        {updatingId === apt.id ? (
                          <RefreshCw size={13} className="animate-spin" />
                        ) : (
                          <CheckCircle2 size={14} />
                        )}
                        Accept
                      </button>

                      <button
                        disabled={updatingId === apt.id}
                        onClick={() => handleUpdateStatus(apt.id, "REJECTED")}
                        className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50 flex items-center gap-1.5 transition-all shadow-sm"
                      >
                        <XCircle size={14} />
                        Reject
                      </button>
                    </>
                  )}

                  {/* Accepted video actions */}
                  {apt.status === "ACCEPTED" && (
                    <>
                      {apt.type === "video" && (
                        <>
                          <button
                            type="button"
                            disabled={startingCallId === apt.id}
                            onClick={() => handleStartMeeting(apt)}
                            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all ${
                              apt.callStatus === "ACTIVE"
                                ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                                : "bg-purple-600 hover:bg-purple-700 text-white"
                            }`}
                          >
                            <GoogleMeetIcon className="w-4 h-4" />
                            {startingCallId === apt.id
                              ? "Starting..."
                              : apt.callStatus === "ACTIVE"
                              ? isHindi
                                ? "मीटिंग में शामिल हों"
                                : "Join Active Meet"
                              : isHindi
                              ? "मीटिंग शुरू करें"
                              : "Start Meeting"}
                          </button>

                          {apt.meetingUrl && (
                            <button
                              type="button"
                              onClick={() => handleCopyLink(apt.id, apt.meetingUrl)}
                              title="Copy Google Meet Link"
                              className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-slate-50 dark:bg-slate-800/60"
                            >
                              {copiedId === apt.id ? (
                                <Check size={14} className="text-emerald-500" />
                              ) : (
                                <Copy size={14} />
                              )}
                            </button>
                          )}

                          <Link
                            to={`/doctor/video-consultation?appointmentId=${apt.id}&patientId=${apt.patientId}`}
                            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1"
                          >
                            Workspace
                          </Link>
                        </>
                      )}

                      <button
                        disabled={updatingId === apt.id}
                        onClick={() => handleUpdateStatus(apt.id, "COMPLETED")}
                        className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50"
                      >
                        Complete
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5">
          <h3 className="font-bold mb-4">
            {isHindi ? "नियुक्ति कैलेंडर" : "Appointment Calendar"}
          </h3>
          <div className="space-y-3">
            {[...filteredAppointments]
              .filter((apt) => apt.appointmentDate)
              .sort((a, b) => a.appointmentDate.localeCompare(b.appointmentDate))
              .map((apt) => (
                <div
                  key={apt.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800"
                >
                  <div>
                    <p className="font-semibold text-sm">
                      {formatDate(apt.appointmentDate)}
                    </p>
                    <p className="text-xs text-slate-500">
                      {apt.appointmentTime || "Time not provided"} · {apt.patientName || "Patient"}
                    </p>
                  </div>
                  <span className={`text-xs px-2 py-1 rounded-full ${statusStyle(apt.status)}`}>
                    {apt.status}
                  </span>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Google Connect Prompt Modal */}
      {googleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 flex items-center justify-center">
                <GoogleIcon className="w-5 h-5" />
              </div>
              <button
                type="button"
                onClick={() => setGoogleModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={18} />
              </button>
            </div>

            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {isHindi ? "गूगल अकाउंट कनेक्शन आवश्यक है" : "Google Account Connection Required"}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                {isHindi
                  ? "वीडियो परामर्श नियुक्तियों को स्वीकार करने के लिए आपके अधिकृत गूगल खाते के तहत एक वास्तविक गूगल मीट स्पेस बनाना अनिवार्य है। बायो-ट्रैजेक्टरी कभी भी नकली या अनुमानित लिंक उत्पन्न नहीं करता।"
                  : "To accept video appointments, a genuine Google Meet space must be created under your authorized Google account. Connect your Google account with Google Meet permissions to proceed."}
              </p>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <p className="font-semibold text-slate-800 dark:text-slate-200">
                Security & Reliability:
              </p>
              <p>• Scopes: <code className="text-blue-600 dark:text-blue-400">meetings.space.created</code> only.</p>
              <p>• Only this appointment's patient can join after you start.</p>
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setGoogleModalOpen(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-400"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setGoogleModalOpen(false);
                  handleConnectGoogle();
                }}
                className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm"
              >
                <GoogleIcon className="w-3.5 h-3.5" />
                Connect Google
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 p-4 rounded-2xl bg-slate-900 text-white border border-teal-500/40 shadow-2xl flex items-center gap-3 animate-slide-up">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span className="text-xs sm:text-sm font-semibold">{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
