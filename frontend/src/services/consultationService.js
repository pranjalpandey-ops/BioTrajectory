/**
 * BioTrajectory Video Consultation Service (Google Meet REST API Integration)
 * 
 * Handles interaction with backend Google Meet consultation endpoints:
 * - Doctor Google account OAuth connection (scope: https://www.googleapis.com/auth/meetings.space.created)
 * - Real Google Meet space creation upon appointment acceptance
 * - Doctor meeting initiation (marks call active)
 * - Patient real-time meeting join (strictly active calls)
 * - Session termination
 * 
 * Daily.co and deterministic/fake Meet URL generation have been completely purged.
 */

import { auth } from "./firebase";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

async function getAuthHeader() {
  const user = auth?.currentUser;
  if (!user) {
    throw new Error("You must be logged in to participate in a video consultation.");
  }
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}

export const consultationService = {
  /**
   * Check video consultation provider status
   */
  async getStatus() {
    try {
      const response = await fetch(`${API_BASE_URL}/api/consultations/status`, {
        method: "GET",
        headers: { Accept: "application/json" },
      });
      if (response.ok) {
        return await response.json();
      }
    } catch (error) {
      console.warn("Could not check consultation status:", error);
    }
    return {
      isConfigured: false,
      provider: "google_meet",
      supportedProviders: ["google_meet"],
      message: "Google Meet consultation service initializing.",
    };
  },

  /**
   * Get Google OAuth authorization URL for the doctor
   */
  async getGoogleAuthUrl(redirectUri = null) {
    const headers = await getAuthHeader();
    const query = redirectUri ? `?redirect_uri=${encodeURIComponent(redirectUri)}` : "";
    const response = await fetch(`${API_BASE_URL}/api/consultations/google/auth-url${query}`, {
      method: "GET",
      headers,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || "Failed to generate Google authorization URL.");
    }

    return await response.json();
  },

  /**
   * Check doctor Google Meet connection status
   */
  async getGoogleConnectionStatus(doctorUid = null) {
    try {
      const headers = await getAuthHeader();
      const query = doctorUid ? `?doctor_uid=${encodeURIComponent(doctorUid)}` : "";
      const response = await fetch(`${API_BASE_URL}/api/consultations/google/status${query}`, {
        method: "GET",
        headers,
      });

      if (response.ok) {
        return await response.json();
      }
    } catch (e) {
      console.warn("Could not fetch Google connection status:", e);
    }
    return { connected: false, configured: false };
  },

  /**
   * Disconnect doctor Google account
   */
  async disconnectGoogleAccount() {
    const headers = await getAuthHeader();
    const response = await fetch(`${API_BASE_URL}/api/consultations/google/disconnect`, {
      method: "POST",
      headers,
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.detail || "Failed to disconnect Google account.");
    }

    return await response.json();
  },

  /**
   * Doctor accepts appointment: creates real Google Meet space via backend
   */
  async acceptAppointment(appointmentId) {
    if (!appointmentId) {
      throw new Error("Appointment ID is required to accept appointment.");
    }

    const headers = await getAuthHeader();
    const response = await fetch(
      `${API_BASE_URL}/api/consultations/appointments/${encodeURIComponent(appointmentId)}/accept`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({ appointment_id: appointmentId }),
      }
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const detail = data.detail || "Failed to accept appointment.";
      const error = new Error(detail);
      error.status = response.status;
      error.isGoogleNotConnected =
        response.status === 412 || detail.toLowerCase().includes("google account not connected");
      throw error;
    }

    return data;
  },

  /**
   * Doctor starts consultation: marks call ACTIVE and returns verified Google Meet URL
   */
  async startConsultation(appointmentId) {
    if (!appointmentId) {
      throw new Error("Appointment ID is required to start consultation.");
    }

    const headers = await getAuthHeader();
    const response = await fetch(
      `${API_BASE_URL}/api/consultations/appointments/${encodeURIComponent(appointmentId)}/start`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          appointment_id: appointmentId,
          provider: "google_meet",
        }),
      }
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.detail || "Failed to start Google Meet consultation.");
    }

    const roomUrl = data.room_url || data.meeting_url || data.meetingUri;

    // Dispatch custom event to notify local tabs
    try {
      window.dispatchEvent(
        new CustomEvent("biotraj_call_status_change", {
          detail: {
            appointmentId,
            status: "ACTIVE",
            meetUrl: roomUrl,
            provider: "google_meet",
          },
        })
      );
    } catch {}

    return {
      roomUrl,
      meetingUri: roomUrl,
      callStatus: data.call_status || "ACTIVE",
      role: "doctor",
      appointmentId: data.appointment_id || appointmentId,
      provider: "google_meet",
    };
  },

  /**
   * Patient or doctor joins consultation
   */
  async joinConsultation(appointmentId) {
    if (!appointmentId) {
      throw new Error("Appointment ID is required to join consultation.");
    }

    const headers = await getAuthHeader();
    const response = await fetch(
      `${API_BASE_URL}/api/consultations/appointments/${encodeURIComponent(appointmentId)}/join`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          appointment_id: appointmentId,
          provider: "google_meet",
        }),
      }
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const error = new Error(data.detail || "Failed to join consultation.");
      error.status = response.status;
      throw error;
    }

    return {
      roomUrl: data.room_url,
      meetingUri: data.room_url,
      callStatus: data.call_status,
      role: data.role || "patient",
      appointmentId: data.appointment_id || appointmentId,
      provider: "google_meet",
    };
  },

  /**
   * End the consultation session
   */
  async endConsultation(appointmentId) {
    if (!appointmentId) {
      throw new Error("Appointment ID is required to end consultation.");
    }

    const headers = await getAuthHeader();
    const response = await fetch(
      `${API_BASE_URL}/api/consultations/appointments/${encodeURIComponent(appointmentId)}/end`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({ appointment_id: appointmentId }),
      }
    );

    try {
      window.dispatchEvent(
        new CustomEvent("biotraj_call_status_change", {
          detail: { appointmentId, status: "ENDED" },
        })
      );
    } catch {}

    if (response.ok) {
      return await response.json();
    }

    return { appointment_id: appointmentId, call_status: "ENDED" };
  },
};

export default consultationService;
