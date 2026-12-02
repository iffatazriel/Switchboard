import React from 'react';

interface AgentLogoProps {
  logo?: string;
  size?: number;
}

export const AgentLogo: React.FC<AgentLogoProps> = ({ logo = 'opencode', size = 16 }) => {
  switch (logo) {
    case 'claude':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" aria-hidden="true" className="shrink-0">
          <path
            d="M12 2.5v19M2.5 12h19M5.3 5.3l13.4 13.4M18.7 5.3L5.3 18.7M8.3 3.2l7.4 17.6M20.8 8.3L3.2 15.7"
            stroke="#D97757"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'codex':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" aria-hidden="true" className="shrink-0">
          <path
            d="M12 3.2a4.6 4.6 0 0 1 4.1 2.5 4.6 4.6 0 0 1 4.1 6.4 4.6 4.6 0 0 1-2.1 6.2 4.6 4.6 0 0 1-6.1 2.5 4.6 4.6 0 0 1-4.1-2.5 4.6 4.6 0 0 1-4.1-6.4 4.6 4.6 0 0 1 2.1-6.2A4.6 4.6 0 0 1 12 3.2Z"
            stroke="#F4F4F4"
            strokeWidth="1.6"
          />
          <circle cx="12" cy="12" r="2.7" stroke="#F4F4F4" strokeWidth="1.5" />
        </svg>
      );
    case 'gemini':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" aria-hidden="true" className="shrink-0">
          <defs>
            <linearGradient id="gemini-star-grad" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#60A5FA" />
              <stop offset="55%" stopColor="#818CF8" />
              <stop offset="100%" stopColor="#C084FC" />
            </linearGradient>
          </defs>
          <path
            d="M12 2C12.7 7.6 16.4 11.3 22 12c-5.6.7-9.3 4.4-10 10-.7-5.6-4.4-9.3-10-10 5.6-.7 9.3-4.4 10-10Z"
            fill="url(#gemini-star-grad)"
          />
        </svg>
      );
    case 'commandcode':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" aria-hidden="true" className="shrink-0">
          <rect x="2.5" y="2.5" width="19" height="19" rx="5" fill="#141414" stroke="#38BDF8" strokeWidth="1.6" />
          <path d="M8 9.5 11.2 12 8 14.5M12.8 14.5h3.4" stroke="#38BDF8" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'ollama':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" aria-hidden="true" className="shrink-0">
          <path
            d="M8.5 7.5V4.8c0-.7.9-1 1.4-.5l1.3 1.5h1.6l1.3-1.5c.5-.5 1.4-.2 1.4.5v2.7a5.5 5.5 0 0 1 2 4.3c0 3.2-2.5 5.7-5.5 5.7s-5.5-2.5-5.5-5.7a5.5 5.5 0 0 1 2-4.3Z"
            stroke="#E5E5E5"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <circle cx="10.2" cy="11.5" r=".9" fill="#E5E5E5" />
          <circle cx="13.8" cy="11.5" r=".9" fill="#E5E5E5" />
        </svg>
      );
    case 'openrouter':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" aria-hidden="true" className="shrink-0">
          <circle cx="5.5" cy="12" r="2.2" stroke="#D4D4D8" strokeWidth="1.6" />
          <circle cx="18.5" cy="6.5" r="2.2" stroke="#D4D4D8" strokeWidth="1.6" />
          <circle cx="18.5" cy="17.5" r="2.2" stroke="#D4D4D8" strokeWidth="1.6" />
          <path d="M7.7 11.2 16.3 7.3M7.7 12.8l8.6 3.9" stroke="#D4D4D8" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" aria-hidden="true" className="shrink-0">
          <rect x="3" y="4" width="18" height="16" rx="3.5" stroke="#E5E5E5" strokeWidth="1.7" />
          <path d="M8 10l2.5 2L8 14M13 14h3" stroke="#E5E5E5" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
};
