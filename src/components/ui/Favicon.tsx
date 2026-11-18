export default function Favicon({
  size = 40,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-xl bg-brand-deep text-white ${className}`}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 32 32" width={size * 0.62} height={size * 0.62} fill="none">
        <path
          d="M3 17h6l3-8 4 14 3-9 2 3h8"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M16 28S5 21.7 5 12.8A5.8 5.8 0 0 1 16 10a5.8 5.8 0 0 1 11 2.8C27 21.7 16 28 16 28Z"
          stroke="currentColor"
          strokeWidth="1.5"
          opacity=".75"
        />
      </svg>
    </span>
  );
}
