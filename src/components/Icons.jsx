// Inline line icons: 24px grid, 1.6 stroke, currentColor. Decorative unless a label is passed.
function Svg({ children, size = 20, label, className = '' }) {
  return (
    <svg
      className={`icon ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : 'true'}
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** Chess clock: two faces on one housing with a press button over each. */
export const ClockIcon = (p) => (
  <Svg {...p}>
    <path d="M7.5 6.5V4.5h2M14.5 4.5h2v2" />
    <rect x="2.5" y="7" width="19" height="12" rx="2" />
    <circle cx="8" cy="13" r="3" />
    <circle cx="16" cy="13" r="3" />
    <path d="M8 13l1.2-1.4M16 13v-1.8" />
  </Svg>
);

/** King: the winner's piece. */
export const KingIcon = (p) => (
  <Svg {...p}>
    <path d="M12 2.5v4M10 4.5h4" />
    <path d="M7.5 19.5l-.9-6.6c-.2-1.8 1.1-3.4 2.9-3.4h5c1.8 0 3.1 1.6 2.9 3.4l-.9 6.6" />
    <path d="M5.5 21.5h13M7.5 19.5h9" />
  </Svg>
);

/** Pawn: a contestant's seat. */
export const PawnIcon = (p) => (
  <Svg {...p}>
    <circle cx="12" cy="6.5" r="2.8" />
    <path d="M9.5 10.5h5l1.3 7.5H8.2z" />
    <path d="M6.5 21h11M7.5 18h9" />
  </Svg>
);

export const KeyIcon = (p) => (
  <Svg {...p}>
    <circle cx="8" cy="14" r="4" />
    <path d="M11 11l8.5-8.5M16.5 5.5l2.5 2.5M14 8l2 2" />
  </Svg>
);

export const BoardIcon = (p) => (
  <Svg {...p}>
    <rect x="3.5" y="3.5" width="17" height="17" rx="1.5" />
    <path d="M3.5 9.2h17M3.5 14.8h17M9.2 3.5v17M14.8 3.5v17" />
    <path d="M3.5 3.5h5.7v5.7H3.5zM14.8 3.5h5.7v5.7h-5.7zM9.2 9.2h5.6v5.6H9.2zM3.5 14.8h5.7v5.7H3.5zM14.8 14.8h5.7v5.7h-5.7z" fill="currentColor" fillOpacity="0.28" stroke="none" />
  </Svg>
);

export const CloseIcon = (p) => (
  <Svg {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
);

export const RematchIcon = (p) => (
  <Svg {...p}>
    <path d="M4 9a8 8 0 0 1 14-3l2 2" />
    <path d="M20 4v4h-4" />
    <path d="M20 15a8 8 0 0 1-14 3l-2-2" />
    <path d="M4 20v-4h4" />
  </Svg>
);

export const CopyIcon = (p) => (
  <Svg {...p}>
    <rect x="8.5" y="8.5" width="12" height="12" rx="1.5" />
    <path d="M15.5 8.5v-3a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3" />
  </Svg>
);

export const StopIcon = (p) => (
  <Svg {...p}>
    <rect x="6" y="6" width="12" height="12" rx="1.5" />
  </Svg>
);

export const SendIcon = (p) => (
  <Svg {...p}>
    <path d="M4 12h13M12 6l6 6-6 6" />
  </Svg>
);

export const ArrowLeftIcon = (p) => (
  <Svg {...p}>
    <path d="M20 12H7M12 6l-6 6 6 6" />
  </Svg>
);

export const CheckIcon = (p) => (
  <Svg {...p}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Svg>
);

export const AlertIcon = (p) => (
  <Svg {...p}>
    <path d="M12 3.5l9.5 16.5h-19z" />
    <path d="M12 10v4.5M12 17.5v.01" />
  </Svg>
);
