import { useId } from 'react';

interface BrandMarkProps {
  className?: string;
}

/**
 * Custom brand mark combining home (gable roof), kitchen warmth
 * (terracotta-amber glow + rising steam wisps), and notebook (open spread).
 */
export function BrandMark({ className = 'w-9 h-9 sm:w-10 sm:h-10' }: BrandMarkProps) {
  const gradientId = useId();

  return (
    <svg
      viewBox="0 0 32 32"
      className={`shrink-0 shadow-sm transition-transform duration-200 group-hover:scale-105 ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#D46F1A" />
          <stop offset="100%" stopColor="#9A3F06" />
        </linearGradient>
      </defs>

      <rect x="0" y="0" width="32" height="32" rx="8" fill={`url(#${gradientId})`} />
      <rect
        x="0.75"
        y="0.75"
        width="30.5"
        height="30.5"
        rx="7.25"
        fill="none"
        stroke="#FDE68A"
        strokeOpacity="0.22"
        strokeWidth="1"
      />

      {/* Home: pitched gable roof */}
      <path
        d="M6.5 13.5 L16 5.8 L25.5 13.5"
        fill="none"
        stroke="#FAF8F4"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Kitchen & warmth: gentle rising steam wisps */}
      <path
        d="M13.2 15.6 C12.2 14.3, 14.2 13.2, 13.2 11.7"
        fill="none"
        stroke="#FDE68A"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M18.8 15.6 C17.8 14.3, 19.8 13.2, 18.8 11.7"
        fill="none"
        stroke="#FDE68A"
        strokeWidth="1.5"
        strokeLinecap="round"
      />

      {/* Notebook: open recipe book pages with spine */}
      <path
        d="M8.5 17.8 C11.4 17.1, 13.9 17.5, 16 19.1 C18.1 17.5, 20.6 17.1, 23.5 17.8 L23.5 24.4 C20.6 23.7, 18.1 24.1, 16 25.5 C13.9 24.1, 11.4 23.7, 8.5 24.4 Z"
        fill="#FAF8F4"
        fillOpacity="0.22"
        stroke="#FAF8F4"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <line
        x1="16"
        y1="19.1"
        x2="16"
        y2="25.3"
        stroke="#FAF8F4"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
