import React from 'react';

export const BrandMark: React.FC<{ size?: number; className?: string }> = ({ size = 24, className }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
    <rect x="2" y="2" width="60" height="60" rx="14" fill="#0B0B0B" stroke="#2A2A2A" strokeWidth="2" />
    <path
      d="M46 18 H26 a8 8 0 0 0 0 16 h12 a8 8 0 0 1 0 16 H18"
      stroke="#ECECEC"
      strokeWidth="5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="46" cy="18" r="4" fill="#0B0B0B" stroke="#ECECEC" strokeWidth="3" />
    <circle cx="18" cy="50" r="4" fill="#ECECEC" />
  </svg>
);
