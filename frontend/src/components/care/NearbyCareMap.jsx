import React, { useEffect, useRef, useState, useMemo } from 'react';
import {
  Navigation,
  ExternalLink,
  ZoomIn,
  ZoomOut,
  LocateFixed,
  Info
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

export default function NearbyCareMap({
  center,
  places = [],
  selectedPlace = null,
  onSelectPlace,
  radiusMeters = 5000
}) {
  const { t } = useLanguage();
  const mapContainerRef = useRef(null);
  const googleMapRef = useRef(null);
  const markersRef = useRef({});
  const infoWindowRef = useRef(null);
  const radiusCircleRef = useRef(null);

  const clientGoogleApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  const hasValidClientKey = Boolean(
    clientGoogleApiKey &&
    !clientGoogleApiKey.includes('your_browser') &&
    !clientGoogleApiKey.includes('placeholder')
  );

  const [useGoogleMaps, setUseGoogleMaps] = useState(
    () => Boolean(typeof window !== 'undefined' && window.google?.maps && hasValidClientKey)
  );

  // Vector map zoom & pan state for fallback interactive map
  const [zoomLevel, setZoomLevel] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  // 1. Check & Load Google Maps JavaScript API if key is available
  useEffect(() => {
    if (!hasValidClientKey || useGoogleMaps) return;

    if (window.google?.maps) {
      return;
    }

    const scriptId = 'google-maps-platform-script';
    if (!document.getElementById(scriptId)) {
      const script = document.createElement('script');
      script.id = scriptId;
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
        clientGoogleApiKey
      )}&libraries=places`;
      script.async = true;
      script.defer = true;
      script.onload = () => {
        setUseGoogleMaps(true);
      };
      script.onerror = () => {
        console.warn('[NearbyCareMap] Google Maps script failed to load. Using interactive vector map fallback.');
      };
      document.head.appendChild(script);
    }
  }, [hasValidClientKey, clientGoogleApiKey, useGoogleMaps]);

  // 2. Initialize Google Map instance if Google Maps is active
  useEffect(() => {
    if (!useGoogleMaps || !window.google?.maps || !mapContainerRef.current) return;

    const initialCenter = center?.lat && center?.lng
      ? { lat: center.lat, lng: center.lng }
      : { lat: 37.7749, lng: -122.4194 };

    const map = new window.google.maps.Map(mapContainerRef.current, {
      center: initialCenter,
      zoom: 13,
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: true,
      zoomControl: true,
      styles: [
        {
          featureType: 'poi.medical',
          elementType: 'geometry',
          stylers: [{ color: '#f5f5f5' }]
        }
      ]
    });

    infoWindowRef.current = new window.google.maps.InfoWindow();
    googleMapRef.current = map;

    return () => {
      // Cleanup markers
      Object.values(markersRef.current).forEach((m) => m.setMap(null));
      markersRef.current = {};
    };
  }, [useGoogleMaps, center?.lat, center?.lng]);

  // 3. Update Google Maps markers when places or selectedPlace change
  useEffect(() => {
    if (!useGoogleMaps || !googleMapRef.current || !window.google?.maps) return;

    const map = googleMapRef.current;

    // Remove old markers
    Object.values(markersRef.current).forEach((m) => m.setMap(null));
    markersRef.current = {};

    if (radiusCircleRef.current) {
      radiusCircleRef.current.setMap(null);
      radiusCircleRef.current = null;
    }

    const bounds = new window.google.maps.LatLngBounds();

    // Search center marker & radius circle
    if (center?.lat && center?.lng) {
      const centerLatLng = new window.google.maps.LatLng(center.lat, center.lng);
      bounds.extend(centerLatLng);

      // Search origin marker
      new window.google.maps.Marker({
        position: centerLatLng,
        map,
        title: 'Search Center',
        icon: {
          path: window.google.maps.SymbolPath.CIRCLE,
          scale: 8,
          fillColor: '#0284C7',
          fillOpacity: 1,
          strokeColor: '#FFFFFF',
          strokeWeight: 2
        }
      });

      // Translucent radius circle
      radiusCircleRef.current = new window.google.maps.Circle({
        strokeColor: '#0284C7',
        strokeOpacity: 0.35,
        strokeWeight: 1,
        fillColor: '#0284C7',
        fillOpacity: 0.05,
        map,
        center: centerLatLng,
        radius: radiusMeters
      });
    }

    // Provider Markers
    places.forEach((place) => {
      if (!place.lat || !place.lng) return;
      const latLng = new window.google.maps.LatLng(place.lat, place.lng);
      bounds.extend(latLng);

      const isSel = selectedPlace?.id === place.id;
      const markerColor =
        place.category === 'pharmacy'
          ? '#10B981'
          : place.category === 'doctor'
          ? '#6366F1'
          : '#0284C7';

      const marker = new window.google.maps.Marker({
        position: latLng,
        map,
        title: place.name,
        animation: isSel ? window.google.maps.Animation.BOUNCE : null,
        icon: {
          path: 'M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z',
          fillColor: markerColor,
          fillOpacity: 1,
          strokeColor: '#FFFFFF',
          strokeWeight: 1.5,
          scale: isSel ? 1.8 : 1.4,
          anchor: new window.google.maps.Point(12, 22)
        }
      });

      marker.addListener('click', () => {
        if (onSelectPlace) onSelectPlace(place);

        if (infoWindowRef.current) {
          const content = `
            <div style="font-family: system-ui; max-width: 240px; padding: 4px;">
              <strong style="color: #0F172A; font-size: 14px;">${place.name}</strong>
              <p style="color: #475569; font-size: 12px; margin: 4px 0;">${place.address || ''}</p>
              <div style="margin-top: 6px;">
                <a href="${place.directions_url}" target="_blank" rel="noopener noreferrer" 
                   style="display: inline-block; background: #0284C7; color: white; padding: 4px 10px; border-radius: 8px; font-size: 11px; font-weight: bold; text-decoration: none;">
                  Get Directions →
                </a>
              </div>
            </div>
          `;
          infoWindowRef.current.setContent(content);
          infoWindowRef.current.open(map, marker);
        }
      });

      markersRef.current[place.id] = marker;
    });

    if (places.length > 0) {
      map.fitBounds(bounds, { top: 40, bottom: 40, left: 40, right: 40 });
    } else if (center?.lat && center?.lng) {
      map.setCenter({ lat: center.lat, lng: center.lng });
      map.setZoom(13);
    }
  }, [useGoogleMaps, places, center, selectedPlace, radiusMeters, onSelectPlace]);

  // Center on selected place in Google Maps
  useEffect(() => {
    if (!useGoogleMaps || !googleMapRef.current || !selectedPlace) return;
    if (selectedPlace.lat && selectedPlace.lng) {
      googleMapRef.current.panTo({ lat: selectedPlace.lat, lng: selectedPlace.lng });
      googleMapRef.current.setZoom(15);
      const marker = markersRef.current[selectedPlace.id];
      if (marker && infoWindowRef.current) {
        const content = `
          <div style="font-family: system-ui; max-width: 240px; padding: 4px;">
            <strong style="color: #0F172A; font-size: 14px;">${selectedPlace.name}</strong>
            <p style="color: #475569; font-size: 12px; margin: 4px 0;">${selectedPlace.address || ''}</p>
            <div style="margin-top: 6px;">
              <a href="${selectedPlace.directions_url}" target="_blank" rel="noopener noreferrer" 
                 style="display: inline-block; background: #0284C7; color: white; padding: 4px 10px; border-radius: 8px; font-size: 11px; font-weight: bold; text-decoration: none;">
                Get Directions →
              </a>
            </div>
          </div>
        `;
        infoWindowRef.current.setContent(content);
        infoWindowRef.current.open(googleMapRef.current, marker);
      }
    }
  }, [useGoogleMaps, selectedPlace]);

  // ----------------------------------------------------
  // VECTOR / SVG INTERACTIVE MAP ENGINE (Fallback & Instant Display)
  // ----------------------------------------------------
  const baseCenter = useMemo(() => {
    if (center?.lat && center?.lng) return { lat: center.lat, lng: center.lng };
    if (places.length > 0) return { lat: places[0].lat, lng: places[0].lng };
    return { lat: 37.7749, lng: -122.4194 };
  }, [center, places]);

  // Compute bounding box coordinates for relative SVG plotting
  const mappedPoints = useMemo(() => {
    const latSpan = (radiusMeters / 111320) * 1.35 || 0.05;
    const lngSpan =
      (radiusMeters / (111320 * Math.cos((baseCenter.lat * Math.PI) / 180))) * 1.35 || 0.05;

    return places.map((place) => {
      // Normalize to 0 - 100 percentage in SVG viewBox (50, 50 is center)
      const dLat = place.lat - baseCenter.lat;
      const dLng = place.lng - baseCenter.lng;
      const x = 50 + (dLng / lngSpan) * 40;
      const y = 50 - (dLat / latSpan) * 40;
      return {
        ...place,
        svgX: Math.max(5, Math.min(95, x)),
        svgY: Math.max(5, Math.min(95, y))
      };
    });
  }, [places, baseCenter, radiusMeters]);

  const handleZoom = (delta) => {
    setZoomLevel((prev) => Math.max(0.7, Math.min(2.5, prev + delta)));
  };

  const handleResetView = () => {
    setZoomLevel(1);
    setPanOffset({ x: 0, y: 0 });
  };

  return (
    <div className="relative w-full h-[360px] sm:h-[480px] lg:h-[620px] rounded-3xl overflow-hidden glass-card border border-slate-200/90 dark:border-slate-800 shadow-md flex flex-col">
      {/* If Google Maps is enabled, show the Google Maps container */}
      {useGoogleMaps ? (
        <div ref={mapContainerRef} className="w-full h-full" />
      ) : (
        /* Accessible Interactive Vector Map Display */
        <div
          className="relative w-full h-full bg-slate-50 dark:bg-[#1A120B] overflow-hidden select-none cursor-grab active:cursor-grabbing"
          onMouseDown={(e) => {
            setIsDragging(true);
            setDragStart({ x: e.clientX - panOffset.x, y: e.clientY - panOffset.y });
          }}
          onMouseMove={(e) => {
            if (!isDragging) return;
            setPanOffset({
              x: e.clientX - dragStart.x,
              y: e.clientY - dragStart.y
            });
          }}
          onMouseUp={() => setIsDragging(false)}
          onMouseLeave={() => setIsDragging(false)}
        >
          {/* Subtle Grid Backdrop */}
          <div
            className="absolute inset-0 opacity-[0.06] dark:opacity-[0.12] pointer-events-none"
            style={{
              backgroundImage: `radial-gradient(#0284C7 1px, transparent 1px)`,
              backgroundSize: '24px 24px'
            }}
          />

          {/* SVG Map Canvas */}
          <svg
            viewBox="0 0 100 100"
            className="w-full h-full transition-transform duration-100 ease-out"
            style={{
              transform: `scale(${zoomLevel}) translate(${panOffset.x / 4}px, ${panOffset.y / 4}px)`
            }}
          >
            {/* Concentric Search Radius Rings */}
            <circle
              cx="50"
              cy="50"
              r="38"
              fill="rgba(2, 132, 199, 0.03)"
              stroke="rgba(2, 132, 199, 0.25)"
              strokeWidth="0.4"
              strokeDasharray="1.5 1.5"
            />
            <circle
              cx="50"
              cy="50"
              r="24"
              fill="rgba(2, 132, 199, 0.02)"
              stroke="rgba(2, 132, 199, 0.2)"
              strokeWidth="0.3"
              strokeDasharray="1 1"
            />
            <circle
              cx="50"
              cy="50"
              r="12"
              fill="rgba(2, 132, 199, 0.02)"
              stroke="rgba(2, 132, 199, 0.15)"
              strokeWidth="0.3"
            />

            {/* Center Crosshairs */}
            <line x1="50" y1="46" x2="50" y2="54" stroke="rgba(2, 132, 199, 0.4)" strokeWidth="0.3" />
            <line x1="46" y1="50" x2="54" y2="50" stroke="rgba(2, 132, 199, 0.4)" strokeWidth="0.3" />

            {/* Center Search Location Marker */}
            <circle cx="50" cy="50" r="2.2" fill="#0284C7" stroke="#FFFFFF" strokeWidth="0.6" />
            <circle cx="50" cy="50" r="4.5" fill="none" stroke="#0284C7" strokeWidth="0.3" opacity="0.6">
              <animate attributeName="r" values="2;7" dur="2.5s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="0.8;0" dur="2.5s" repeatCount="indefinite" />
            </circle>

            {/* Connecting lines to selected place */}
            {mappedPoints.map((p) => {
              const isSel = selectedPlace?.id === p.id;
              if (!isSel) return null;
              return (
                <line
                  key={`line-${p.id}`}
                  x1="50"
                  y1="50"
                  x2={p.svgX}
                  y2={p.svgY}
                  stroke="#0284C7"
                  strokeWidth="0.5"
                  strokeDasharray="1 1"
                />
              );
            })}

            {/* Provider Markers */}
            {mappedPoints.map((place) => {
              const isSel = selectedPlace?.id === place.id;
              const color =
                place.category === 'pharmacy'
                  ? '#10B981'
                  : place.category === 'doctor'
                  ? '#6366F1'
                  : '#0284C7';

              return (
                <g
                  key={place.id}
                  transform={`translate(${place.svgX}, ${place.svgY})`}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onSelectPlace) onSelectPlace(place);
                  }}
                  className="cursor-pointer transition-transform duration-200"
                  style={{
                    transformOrigin: `${place.svgX}px ${place.svgY}px`
                  }}
                >
                  {/* Selected Pulse Ring */}
                  {isSel && (
                    <circle cx="0" cy="-2.5" r="5" fill="none" stroke={color} strokeWidth="0.5">
                      <animate attributeName="r" values="3;7" dur="1.8s" repeatCount="indefinite" />
                      <animate attributeName="opacity" values="0.9;0" dur="1.8s" repeatCount="indefinite" />
                    </circle>
                  )}

                  {/* Marker Pin Pinpoint */}
                  <path
                    d="M0 0 L-2 -4 A2.4 2.4 0 1 1 2 -4 Z"
                    fill={color}
                    stroke="#FFFFFF"
                    strokeWidth={isSel ? '0.6' : '0.4'}
                    transform={isSel ? 'scale(1.4)' : 'scale(1)'}
                  />

                  {/* Inner Symbol Dot */}
                  <circle cx="0" cy="-2.8" r="0.8" fill="#FFFFFF" />
                </g>
              );
            })}
          </svg>

          {/* Floating Selected Place Popover on Vector Map */}
          {selectedPlace && (
            <div className="absolute bottom-4 left-4 right-4 sm:left-6 sm:right-auto sm:max-w-xs p-4 rounded-2xl glass-card border border-cyan-500/40 shadow-xl z-20 space-y-2 backdrop-blur-xl bg-white/95 dark:bg-[#2B1E15]/95 animate-in fade-in slide-in-from-bottom-2 duration-200">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                    {selectedPlace.category_label || selectedPlace.category}
                  </span>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-1">
                    {selectedPlace.name}
                  </h4>
                </div>
                {selectedPlace.distance_km !== undefined && (
                  <span className="text-[11px] font-mono font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                    {selectedPlace.distance_km} km
                  </span>
                )}
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                {selectedPlace.address}
              </p>

              <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
                <a
                  href={selectedPlace.maps_url || selectedPlace.directions_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-cyan-600 flex items-center gap-1"
                >
                  <span>Google Maps</span>
                  <ExternalLink className="w-3 h-3" />
                </a>

                <a
                  href={selectedPlace.directions_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold bg-cyan-500 hover:bg-cyan-400 text-slate-950 shadow-xs"
                >
                  <Navigation className="w-3 h-3" />
                  <span>{t('Directions')}</span>
                </a>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Floating Map Controls & Map Legend */}
      <div className="absolute top-4 right-4 z-20 flex flex-col gap-2">
        <button
          onClick={() => handleZoom(0.25)}
          className="p-2 rounded-xl glass-card bg-white/90 dark:bg-[#2B1E15]/90 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:text-cyan-600 hover:bg-slate-100 dark:hover:bg-slate-800 shadow-sm cursor-pointer transition-all"
          title="Zoom In"
          aria-label="Zoom In"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          onClick={() => handleZoom(-0.25)}
          className="p-2 rounded-xl glass-card bg-white/90 dark:bg-[#2B1E15]/90 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:text-cyan-600 hover:bg-slate-100 dark:hover:bg-slate-800 shadow-sm cursor-pointer transition-all"
          title="Zoom Out"
          aria-label="Zoom Out"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          onClick={handleResetView}
          className="p-2 rounded-xl glass-card bg-white/90 dark:bg-[#2B1E15]/90 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:text-cyan-600 hover:bg-slate-100 dark:hover:bg-slate-800 shadow-sm cursor-pointer transition-all"
          title="Reset View"
          aria-label="Reset View"
        >
          <LocateFixed className="w-4 h-4" />
        </button>
      </div>

      {/* Map Legend Overlay */}
      <div className="absolute top-4 left-4 z-20 hidden sm:flex items-center gap-3 px-3 py-1.5 rounded-xl glass-card bg-white/90 dark:bg-[#2B1E15]/90 border border-slate-200/90 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 shadow-sm backdrop-blur-md">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-cyan-500 shadow-[0_0_6px_rgba(2,132,199,0.6)]" />
          <span>{t('Clinics')}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-indigo-500 shadow-[0_0_6px_rgba(99,102,241,0.6)]" />
          <span>{t('Doctors')}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.6)]" />
          <span>{t('Pharmacies')}</span>
        </div>
      </div>

      {/* Google Maps Directions Banner Footer */}
      <div className="p-2.5 px-4 bg-white/90 dark:bg-[#1F150E]/90 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 z-10 shrink-0">
        <div className="flex items-center gap-1.5">
          <Info className="w-3.5 h-3.5 text-cyan-500" />
          <span>
            {useGoogleMaps
              ? 'Google Maps Platform Active'
              : 'Interactive map. Directions & routes open directly in Google Maps.'}
          </span>
        </div>
        <span className="font-semibold text-slate-700 dark:text-slate-300">
          Radius: {radiusMeters / 1000} km
        </span>
      </div>
    </div>
  );
}
