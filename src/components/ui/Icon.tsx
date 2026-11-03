import type { SVGProps } from "react";

const paths = {
  shield: "M12 3 4 6v6c0 4 5 7 8 9 3-2 8-5 8-9V6l-8-3Z M8 12l3 3 5-6",
  lock: "M7 10V7a5 5 0 0 1 10 0v3 M5 10h14v11H5V10Z M12 14v3",
  clock: "M12 8v5l3 2 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  key: "M14 7a5 5 0 1 1-4 8l-7 6v-4l5-5 M16 7h.01",
  arrow: "M19 12H5 M11 6l-6 6 6 6",
  close: "m6 6 12 12 M6 18 18 6",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  eyeOff:
    "m3 3 18 18 M10 5a12 12 0 0 1 12 7s-1 3-4 5 M6 6c-3 2-4 6-4 6s4 7 10 7c2 0 3 0 4-1 M10 10a3 3 0 0 0 4 4",
  info: "M12 11v6 M12 7h.01 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  check: "m5 12 4 4L19 6",
  hospital:
    "M5 21V5h14v16 M9 21v-4h6v4 M9 8h6 M12 5v6 M8 14h1 M15 14h1 M2 21h20",
};

type IconProps = SVGProps<SVGSVGElement> & { name: keyof typeof paths };

export function Icon({ name, className = "h-5 w-5", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d={paths[name]} />
    </svg>
  );
}
