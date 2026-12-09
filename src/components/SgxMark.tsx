import React from 'react';

export const SgxBoltIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M13.6 2L4.8 13.1h5.8L8.9 22l10.3-12.1h-5.9L13.6 2z" />
  </svg>
);

/** Official SGX Icon emblem (geared outer frame + central geometric SGX lightning core) */
export const SgxIconMark: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
    {/* 8-tooth precision SGX outer gear ring */}
    <path
      d="M13.8 2h4.4l.7 3.1a11 11 0 0 1 2.7 1.1l2.7-1.7 3.1 3.1-1.7 2.7a11 11 0 0 1 1.1 2.7L30 13.8v4.4l-3.1.7a11 11 0 0 1-1.1 2.7l1.7 2.7-3.1 3.1-2.7-1.7a11 11 0 0 1-2.7 1.1L18.2 30h-4.4l-.7-3.1a11 11 0 0 1-2.7-1.1l-2.7 1.7-3.1-3.1 1.7-2.7a11 11 0 0 1-1.1-2.7L2 18.2v-4.4l3.1-.7a11 11 0 0 1 1.1-2.7L4.5 7.7l3.1-3.1 2.7 1.7a11 11 0 0 1 2.7-1.1L13.8 2Z"
      fill="#FDCC0D"
    />
    {/* Recessed dark inner ring */}
    <circle cx="16" cy="16" r="9.4" fill="#0A0C10" />
    {/* Cyan technical inner hairline */}
    <circle cx="16" cy="16" r="8.2" stroke="#00DDFF" strokeWidth="1.1" strokeOpacity="0.85" />
    {/* Iconic central SGX bolt */}
    <path d="M17.4 8.2L10.3 17h4.6l-1.4 6.8L21.7 15h-4.7l.4-6.8Z" fill="#FDCC0D" />
  </svg>
);

export const SgxGearIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
    <path d="M12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6z" />
    <path d="M19.4 13.5a7.6 7.6 0 0 0 .1-3l2-1.5-2-3.5-2.4.8a7.4 7.4 0 0 0-2.6-1.5L14 2h-4l-.5 2.8a7.4 7.4 0 0 0-2.6 1.5l-2.4-.8-2 3.5 2 1.5a7.6 7.6 0 0 0 .1 3l-2 1.5 2 3.5 2.4-.8a7.4 7.4 0 0 0 2.6 1.5L10 22h4l.5-2.8a7.4 7.4 0 0 0 2.6-1.5l2.4.8 2-3.5-2.1-1.5z" />
  </svg>
);

/** Four responsive SGX Yellow viewfinder L-corners framing the 3D/AR stage */
export const SgxViewfinderCorners: React.FC = () => (
  <div className="pointer-events-none fixed inset-1.5 sm:inset-3 z-10" aria-hidden="true">
    <div className="absolute top-0 left-0 w-3.5 h-3.5 sm:w-[18px] sm:h-[18px] border-t-2 border-l-2 border-[#FDCC0D]" />
    <div className="absolute top-0 right-0 w-3.5 h-3.5 sm:w-[18px] sm:h-[18px] border-t-2 border-r-2 border-[#FDCC0D]" />
    <div className="absolute bottom-0 left-0 w-3.5 h-3.5 sm:w-[18px] sm:h-[18px] border-b-2 border-l-2 border-[#FDCC0D]" />
    <div className="absolute bottom-0 right-0 w-3.5 h-3.5 sm:w-[18px] sm:h-[18px] border-b-2 border-r-2 border-[#FDCC0D]" />
  </div>
);
