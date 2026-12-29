import React from 'react';

interface PriorityMarkProps {
  className?: string;
  style?: React.CSSProperties;
}

/** Crisp double-chevron diamond emblem representing top-priority status. */
export function PriorityMark({ className = 'w-3.5 h-3.5', style }: PriorityMarkProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
      style={style}
    >
      <path
        d="M12 2.2L21.8 12L12 21.8L2.2 12L12 2.2Z"
        fill="currentColor"
        fillOpacity="0.2"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path
        d="M7.6 11.4L12 6.9L16.4 11.4"
        stroke="currentColor"
        strokeWidth="2.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M8.6 16.1L12 12.6L15.4 16.1"
        stroke="currentColor"
        strokeWidth="2.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
