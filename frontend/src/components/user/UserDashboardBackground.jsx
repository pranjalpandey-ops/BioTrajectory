import React from 'react';
import App3DBackground from '../common/App3DBackground';

/**
 * UserDashboardBackground
 * Unified 3D atmospheric background for BioTrajectory User Dashboard.
 * - WHITE THEME: Luminous white background with radiant ambient glows & animated 3D iridescent helical ribbon (landing page background).
 * - DARK THEME: Preserves the current deep roasted brown & DNA double-helix telemetry video effect intact.
 */
export default function UserDashboardBackground({ className = '', fixed = false }) {
  return <App3DBackground showVideo={true} fixed={fixed} className={className} />;
}
