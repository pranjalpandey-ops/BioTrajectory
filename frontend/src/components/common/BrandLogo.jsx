import React from 'react';
import { Link } from 'react-router-dom';

export default function BrandLogo({
  to = '/',
  showText = true,
  size = 'md', // 'sm' | 'md' | 'lg'
  subtitle = null,
  className = '',
  onClick = null
}) {
  const isSm = size === 'sm';
  const isLg = size === 'lg';

  const boxSize = isLg
    ? 'w-12 h-12 rounded-2xl p-1'
    : isSm
    ? 'w-9 h-9 rounded-xl p-0.5'
    : 'w-11 h-11 rounded-2xl p-1';

  const textSize = isLg ? 'text-2xl md:text-3xl' : isSm ? 'text-lg' : 'text-2xl';

  return (
    <Link
      to={to}
      onClick={onClick}
      className={`flex items-center gap-3 group select-none ${className}`}
    >
      {/* Official BioTrajectory Logo Emblem with Bioluminescent Glow */}
      <div className="relative shrink-0">
        {/* Soft Ambient Halo */}
        <div className="absolute -inset-1 rounded-2xl bg-gradient-to-r from-cyan-500/20 via-blue-500/20 to-teal-500/20 blur-sm opacity-50 group-hover:opacity-100 transition-opacity duration-300" />

        <div
          className={`relative ${boxSize} bg-white dark:bg-[#2B1E15] rounded-2xl shadow-md shadow-cyan-500/20 group-hover:shadow-lg group-hover:shadow-cyan-500/35 transition-all duration-300 group-hover:scale-105 border border-[#E5DACB] dark:border-cyan-500/30 flex items-center justify-center overflow-hidden p-1`}
        >
          {/* Specular Highlight Overlay */}
          <div className="absolute inset-0 bg-gradient-to-b from-white/30 via-transparent to-transparent pointer-events-none" />

          <img
            src="/biotrajectory-emblem.png"
            alt="BioTrajectory"
            className="w-full h-full object-contain select-none relative z-10 transition-transform duration-300 group-hover:scale-105"
            draggable={false}
          />
        </div>
      </div>

      {/* High-Contrast Brand Typography */}
      {showText && (
        <div className="flex flex-col justify-center">
          <span
            className={`font-extrabold ${textSize} tracking-tight text-[#3D291A] dark:text-[#F6F0E4] leading-none transition-colors`}
          >
            Bio
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#6B4F3A] to-[#2672A8] dark:from-[#A9D6F5] dark:to-[#E4F3FD] font-extrabold ml-[1px]">
              Trajectory
            </span>
          </span>
          {subtitle && (
            <span className="text-[11px] font-bold text-[#2672A8] dark:text-[#A9D6F5] uppercase tracking-wider mt-1 leading-none">
              {subtitle}
            </span>
          )}
        </div>
      )}
    </Link>
  );
}
