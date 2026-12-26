import NamedIcon, { type IconName } from "./NamedIcon";

export type ToastTone = "success" | "error" | "info";

const TONE_META: Readonly<
  Record<
    ToastTone,
    {
      borderClass: string;
      iconWrapClass: string;
      titleClass: string;
      title: string;
      icon: IconName;
    }
  >
> = {
  success: {
    borderClass: "border-sptt-stable-border",
    iconWrapClass: "bg-sptt-stable-bg text-sptt-stable",
    titleClass: "text-sptt-stable",
    title: "Thành công",
    icon: "check",
  },
  error: {
    borderClass: "border-sptt-red-border",
    iconWrapClass: "bg-sptt-red-bg text-sptt-red",
    titleClass: "text-sptt-red",
    title: "Lỗi",
    icon: "alert",
  },
  info: {
    borderClass: "border-brand-primary/40",
    iconWrapClass: "bg-brand-surface text-brand-deep",
    titleClass: "text-brand-deep",
    title: "Thông báo",
    icon: "info",
  },
};

export function Toast({
  message,
  tone,
  closing = false,
  onClose,
}: {
  message: string;
  tone: ToastTone;
  closing?: boolean;
  onClose: () => void;
}) {
  const meta = TONE_META[tone];
  return (
    <div
      className={`${
        closing ? "animate-toast-out pointer-events-none" : "animate-toast-in"
      } fixed bottom-6 right-6 z-[70] flex max-w-md items-start gap-3 rounded-lg border bg-surface p-4 shadow-clinical-lg ${meta.borderClass}`}
      role={tone === "error" ? "alert" : "status"}
      aria-live={tone === "error" ? "assertive" : "polite"}
    >
      <div
        className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full ${meta.iconWrapClass}`}
      >
        <NamedIcon name={meta.icon} className="size-4" />
      </div>
      <div className="min-w-0 flex-1">
        <div className={`font-heading text-xs font-bold ${meta.titleClass}`}>
          {meta.title}
        </div>
        <div className="mt-1 break-words text-sm leading-5 text-text-secondary">
          {message}
        </div>
      </div>
      <button
        type="button"
        aria-label="Đóng thông báo"
        onClick={onClose}
        className="cursor-pointer rounded-md p-1 text-text-muted transition-colors hover:bg-subsurface hover:text-text-primary"
      >
        <NamedIcon name="close" className="size-4" />
      </button>
    </div>
  );
}
