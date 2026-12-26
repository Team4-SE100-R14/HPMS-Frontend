import { useId } from "react";

export default function Favicon({
  size = 40,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  const gradientId = useId();

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden ${className}`}
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.25),
      }}
    >
      <svg
        viewBox="0 0 64 64"
        width={size}
        height={size}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient
            id={gradientId}
            x1="8"
            y1="4"
            x2="56"
            y2="60"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#0891b2" />
            <stop offset="55%" stopColor="#0e7490" />
            <stop offset="100%" stopColor="#164e63" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill={`url(#${gradientId})`} />
        <rect
          x="1.5"
          y="1.5"
          width="61"
          height="61"
          rx="14.5"
          stroke="#ffffff"
          strokeOpacity="0.14"
          strokeWidth="1.5"
        />
        <rect x="12" y="16" width="6" height="32" rx="3" fill="#a5f3fc" />
        <rect x="46" y="16" width="6" height="32" rx="3" fill="#a5f3fc" />
        <rect x="28" y="21" width="8" height="22" rx="3.5" fill="#ffffff" />
        <rect x="21" y="28" width="22" height="8" rx="3.5" fill="#ffffff" />
      </svg>
    </span>
  );
}
