/* oxlint-disable react/only-export-components */
import type { ComponentPropsWithoutRef, ReactNode } from 'react';

export type IconSvgProps = ComponentPropsWithoutRef<'svg'> & {
  className?: string;
  size?: number | string;
  strokeWidth?: number | string;
};

export type IconComponent = (props: IconSvgProps) => ReactNode;

export function createIcon(content: ReactNode): IconComponent {
  return function IconElement({
    className = 'h-5 w-5',
    size,
    strokeWidth = 1.8,
    children,
    ...props
  }: IconSvgProps) {
    return (
      <svg
        aria-hidden="true"
        className={className}
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        width={size}
        height={size}
        {...props}
      >
        {content}
        {children}
      </svg>
    );
  };
}

const RAW_ICONS = {
  arrow: <path d="M19 12H5m6-6-6 6 6 6" />,
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6m0-10h.01" />
    </>
  ),
  hospital: <path d="M5 21V5h14v16M9 21v-4h6v4M9 8h6m-3-3v6m-4 3h1m6 0h1M2 21h20" />,
  shield: (
    <>
      <path d="M12 3l7 3v5c0 4.7-2.8 8-7 10-4.2-2-7-5.3-7-10V6l7-3z" />
      <path d="M9.5 12l1.5 1.5 3.5-4" />
    </>
  ),
  eye: (
    <>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  eyeOff: (
    <>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
      <path d="M3 3l18 18" />
    </>
  ),
  lock: (
    <>
      <path d="M8 10V7a4 4 0 018 0v3" />
      <path d="M6 10h12v10H6z" />
    </>
  ),
  unlock: (
    <>
      <path d="M7 10V7a5 5 0 019.5-2" />
      <path d="M6 10h12v10H6z" />
    </>
  ),
  alert: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v4m0 4h.01" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6L6 18" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="M16.5 16.5L21 21" />
    </>
  ),
  chevronLeft: <path d="M15 18l-6-6 6-6" />,
  chevronRight: <path d="M9 6l6 6-6 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="M5 13l4 4L19 7" />,
  copy: (
    <>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V4H4v12h4" />
    </>
  ),
  download: (
    <>
      <path d="M12 15V3" />
      <path d="m7 10 5 5 5-5" />
      <path d="M20 21H4" />
    </>
  ),
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 7l9 6 9-6" />
    </>
  ),
  phone: <path d="M5 4h4l2 5-2.5 1.5a11 11 0 006 6L16 14l5 2v4a1 1 0 01-1 1A16 16 0 014 5a1 1 0 011-1z" />,
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2 20c1.2-3.4 3.8-5 7-5s5.8 1.6 7 5" />
      <path d="M17 7h5m-2.5-2.5v5" />
    </>
  ),
  key: (
    <>
      <circle cx="8" cy="15" r="4" />
      <path d="M11 12l7-7 3 3-2 2-2-2m2 2l-3 3" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 7v5h-5" />
      <path d="M19 12a7 7 0 10-2 5" />
    </>
  ),
  arrowRight: <path d="M5 12h14m-5-5l5 5-5 5" />,
  device: (
    <>
      <rect x="7" y="2" width="10" height="20" rx="2" />
      <path d="M11 19h2" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  heart: (
    <path d="M4.3 6.3a4.5 4.5 0 000 6.4L12 20.4l7.7-7.7a4.5 4.5 0 00-6.4-6.4L12 7.6l-1.3-1.3a4.5 4.5 0 00-6.4 0z" />
  ),

  // 9 requested Lucide standard SVG paths
  alertTriangle: (
    <>
      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </>
  ),
  bed: (
    <>
      <path d="M2 4v16" />
      <path d="M2 8h18a2 2 0 0 1 2 2v10" />
      <path d="M2 17h20" />
      <path d="M6 8v9" />
    </>
  ),
  fileCheck: (
    <>
      <path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z" />
      <path d="M14 2v5a1 1 0 0 0 1 1h5" />
      <path d="m9 15 2 2 4-4" />
    </>
  ),
  fileImage: (
    <>
      <path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z" />
      <path d="M14 2v5a1 1 0 0 0 1 1h5" />
      <circle cx="10" cy="12" r="2" />
      <path d="m20 17-1.296-1.296a2.41 2.41 0 0 0-3.408 0L9 22" />
    </>
  ),
  fileText: (
    <>
      <path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z" />
      <path d="M14 2v5a1 1 0 0 0 1 1h5" />
      <path d="M10 9H8" />
      <path d="M16 13H8" />
      <path d="M16 17H8" />
    </>
  ),
  logOut: (
    <>
      <path d="m16 17 5-5-5-5" />
      <path d="M21 12H9" />
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    </>
  ),
  messageSquareText: (
    <>
      <path d="M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z" />
      <path d="M7 11h10" />
      <path d="M7 15h6" />
      <path d="M7 7h8" />
    </>
  ),
  upload: (
    <>
      <path d="M12 3v12" />
      <path d="m17 8-5-5-5 5" />
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    </>
  ),
  userCheck: (
    <>
      <path d="m16 11 2 2 4-4" />
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
    </>
  ),

  // Additional Lucide standards
  alertCircle: (
    <>
      <circle cx="12" cy="12" r="10" />
      <line x1="12" x2="12" y1="8" y2="12" />
      <line x1="12" x2="12.01" y1="16" y2="16" />
    </>
  ),
  chevronsLeft: (
    <>
      <path d="m11 17-5-5 5-5" />
      <path d="m18 17-5-5 5-5" />
    </>
  ),
  chevronsRight: (
    <>
      <path d="m6 17 5-5-5-5" />
      <path d="m13 17 5-5-5-5" />
    </>
  ),
  flaskConical: (
    <>
      <path d="M14 2v6a2 2 0 0 0 .245.96l5.51 10.08A2 2 0 0 1 18 22H6a2 2 0 0 1-1.755-2.96l5.51-10.08A2 2 0 0 0 10 8V2" />
      <path d="M6.453 15h11.094" />
      <path d="M8.5 2h7" />
    </>
  ),
  heartPulse: (
    <>
      <path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5" />
      <path d="M3.22 13H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27" />
    </>
  ),
  shieldCheck: (
    <>
      <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  stethoscope: (
    <>
      <path d="M4.8 2.3A.3.3 0 1 0 5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6V4a2 2 0 0 0-2-2h-1a.2.2 0 1 0 .3.3" />
      <path d="M8 15v1a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6v-4" />
      <circle cx="20" cy="10" r="2" />
    </>
  ),
  idCard: (
    <>
      <path d="M16 10h2" />
      <path d="M16 14h2" />
      <path d="M6.17 15a3 3 0 0 1 5.66 0" />
      <circle cx="9" cy="11" r="2" />
      <rect x="2" y="5" width="20" height="14" rx="2" />
    </>
  ),
  activity: (
    <path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2" />
  ),
  sparkles: (
    <>
      <path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z" />
      <path d="M20 2v4" />
      <path d="M22 4h-4" />
      <circle cx="4" cy="20" r="2" />
    </>
  ),
  calendar: (
    <>
      <path d="M8 2v3" />
      <path d="M16 2v3" />
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M3 9h18" />
    </>
  ),
  moreVertical: (
    <>
      <circle cx="12" cy="12" r="1" />
      <circle cx="12" cy="5" r="1" />
      <circle cx="12" cy="19" r="1" />
    </>
  ),
  x: <path d="M18 6 6 18M6 6l12 12" />,
} satisfies Record<string, ReactNode>;

export const ICONS = {
  ...RAW_ICONS,
  // PascalCase aliases
  AlertTriangle: RAW_ICONS.alertTriangle,
  Bed: RAW_ICONS.bed,
  FileCheck: RAW_ICONS.fileCheck,
  FileImage: RAW_ICONS.fileImage,
  FileText: RAW_ICONS.fileText,
  LogOut: RAW_ICONS.logOut,
  MessageSquareText: RAW_ICONS.messageSquareText,
  Upload: RAW_ICONS.upload,
  UserCheck: RAW_ICONS.userCheck,
  AlertCircle: RAW_ICONS.alertCircle,
  FlaskConical: RAW_ICONS.flaskConical,
  HeartPulse: RAW_ICONS.heartPulse,
  ShieldCheck: RAW_ICONS.shieldCheck,
  Stethoscope: RAW_ICONS.stethoscope,
  IdCard: RAW_ICONS.idCard,
  ChevronsLeft: RAW_ICONS.chevronsLeft,
  ChevronsRight: RAW_ICONS.chevronsRight,
  Activity: RAW_ICONS.activity,
  Sparkles: RAW_ICONS.sparkles,
  Calendar: RAW_ICONS.calendar,
  X: RAW_ICONS.x,
  // Kebab-case & semantic aliases
  'heart-pulse': RAW_ICONS.heartPulse,
  'shield-check': RAW_ICONS.shieldCheck,
  'user-check': RAW_ICONS.userCheck,
  'id-card': RAW_ICONS.idCard,
  'more-vertical': RAW_ICONS.moreVertical,
  flask: RAW_ICONS.flaskConical,
  document: RAW_ICONS.fileText,
  chevron: RAW_ICONS.chevronRight,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof ICONS;

// 9 required icon components via createIcon helper
export const AlertTriangle = createIcon(RAW_ICONS.alertTriangle);
export const Bed = createIcon(RAW_ICONS.bed);
export const FileCheck = createIcon(RAW_ICONS.fileCheck);
export const FileImage = createIcon(RAW_ICONS.fileImage);
export const FileText = createIcon(RAW_ICONS.fileText);
export const LogOut = createIcon(RAW_ICONS.logOut);
export const MessageSquareText = createIcon(RAW_ICONS.messageSquareText);
export const Upload = createIcon(RAW_ICONS.upload);
export const UserCheck = createIcon(RAW_ICONS.userCheck);

// Additional standard Lucide icon components
export const AlertCircle = createIcon(RAW_ICONS.alertCircle);
export const Check = createIcon(RAW_ICONS.check);
export const ChevronLeft = createIcon(RAW_ICONS.chevronLeft);
export const ChevronRight = createIcon(RAW_ICONS.chevronRight);
export const ChevronsLeft = createIcon(RAW_ICONS.chevronsLeft);
export const ChevronsRight = createIcon(RAW_ICONS.chevronsRight);
export const Download = createIcon(RAW_ICONS.download);
export const Eye = createIcon(RAW_ICONS.eye);
export const EyeOff = createIcon(RAW_ICONS.eyeOff);
export const FlaskConical = createIcon(RAW_ICONS.flaskConical);
export const HeartPulse = createIcon(RAW_ICONS.heartPulse);
export const ShieldCheck = createIcon(RAW_ICONS.shieldCheck);
export const Stethoscope = createIcon(RAW_ICONS.stethoscope);
export const IdCard = createIcon(RAW_ICONS.idCard);
export const X = createIcon(RAW_ICONS.x);
export const Activity = createIcon(RAW_ICONS.activity);
export const Sparkles = createIcon(RAW_ICONS.sparkles);
export const Calendar = createIcon(RAW_ICONS.calendar);
export const MoreVertical = createIcon(RAW_ICONS.moreVertical);
export const User = createIcon(RAW_ICONS.user);
export const Lock = createIcon(RAW_ICONS.lock);
export const Info = createIcon(RAW_ICONS.info);
export const Search = createIcon(RAW_ICONS.search);

export function Icon({
  name,
  className = 'h-5 w-5',
  strokeWidth = 1.8,
  ...props
}: IconSvgProps & { name: IconName }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      {ICONS[name]}
    </svg>
  );
}

export default Icon;
