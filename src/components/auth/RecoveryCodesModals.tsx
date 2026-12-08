import { useCallback, useState } from "react";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import { Copy, Download } from "@/components/ui/Icon";
import {
  SecurityAlert,
  SecurityDialogHeader,
} from "@/components/security/SecurityDialog";

export interface NewRecoveryCodesModalProps {
  codes: string[];
  username: string;
  onDone: () => void;
  title?: string;
  badgeText?: string;
}

export function NewRecoveryCodesModal({
  codes,
  username,
  onDone,
  title,
  badgeText,
}: NewRecoveryCodesModalProps) {
  const [acknowledged, setAcknowledged] = useState(false);
  const [closeWarning, setCloseWarning] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const codeCount = codes.length;
  const resolvedTitle =
    title ?? `${codeCount} Mã khôi phục dự phòng mới của bạn`;
  const resolvedBadge =
    badgeText ??
    `Đã kích hoạt: ${codeCount}/${codeCount} mã khả dụng (Mỗi mã dùng 1 lần duy nhất)`;

  const guardedClose = useCallback(() => {
    if (!acknowledged) {
      setCloseWarning(true);
      return;
    }
    onDone();
  }, [acknowledged, onDone]);

  const safeFilenamePart =
    username.trim().replace(/[^a-zA-Z0-9_-]+/g, "-") || "account";
  const text = `HPMS - Mã khôi phục dự phòng (${username})\nMỗi mã chỉ sử dụng một lần. Lưu tệp ở nơi bảo mật.\n\n${codes.map((code, index) => `${index + 1}. ${code}`).join("\n")}\n`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(codes.join("\n"));
      setNotice(`Đã sao chép tất cả ${codeCount} mã.`);
      setError("");
    } catch {
      setError(
        "Không thể sao chép tự động. Vui lòng tải tệp văn bản hoặc lưu các mã thủ công.",
      );
    }
  };

  const download = () => {
    const url = URL.createObjectURL(
      new Blob(["\uFEFF", text], { type: "text/plain;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `HPMS-ma-khoi-phuc-${safeFilenamePart}.txt`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice("Đã tạo tệp văn bản để tải về. Vui lòng kiểm tra tệp đã lưu.");
  };

  const displayOrder =
    codeCount === 8 ? [0, 4, 1, 5, 2, 6, 3, 7] : codes.map((_, index) => index);

  return (
    <Modal
      titleId="new-recovery-title"
      onClose={guardedClose}
      dismissible={acknowledged}
    >
      <SecurityDialogHeader
        titleId="new-recovery-title"
        title={resolvedTitle}
        onClose={guardedClose}
      />
      <div className="space-y-5 p-6">
        <p className="inline-flex rounded-full border border-normal/20 bg-normal-bg px-3 py-2 text-xs font-semibold text-normal">
          {resolvedBadge}
        </p>
        <p className="text-sm leading-relaxed text-text-muted">
          Lưu trữ {codeCount} mã này ở nơi bảo mật. Mỗi mã gồm 10 ký tự chữ/số
          và chỉ có giá trị sử dụng một lần (Single-use) để đăng nhập khẩn cấp
          khi mất thiết bị xác thực.
        </p>
        <div
          className="grid grid-cols-2 gap-2 sm:gap-3"
          aria-label={`${codeCount} mã khôi phục mới`}
        >
          {displayOrder.map((index) => (
            <div
              key={codes[index]}
              className="flex items-center gap-2 rounded-lg border border-border-strong bg-canvas px-3 py-3 font-mono text-xs font-semibold text-text-primary sm:text-sm"
            >
              <span className="font-normal text-text-muted">{index + 1}.</span>
              <code>{codes[index]}</code>
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-between">
          <Button
            variant="ghost"
            onClick={copy}
            className="flex items-center justify-center gap-2 border border-border-subtle"
          >
            <Copy aria-hidden="true" strokeWidth={1.75} className="h-4 w-4" />
            Sao chép tất cả {codeCount} mã
          </Button>
          <Button
            variant="ghost"
            onClick={download}
            className="flex items-center justify-center gap-2 border border-border-subtle"
          >
            <Download
              aria-hidden="true"
              strokeWidth={1.75}
              className="h-4 w-4"
            />
            Tải về tệp văn bản (.txt)
          </Button>
        </div>
        {notice && (
          <p role="status" className="text-xs text-normal">
            {notice}
          </p>
        )}
        {error && <SecurityAlert tone="danger">{error}</SecurityAlert>}
        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border-subtle bg-canvas p-4 text-sm leading-relaxed text-text-secondary">
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(event) => {
              setAcknowledged(event.target.checked);
              setCloseWarning(false);
            }}
            className="mt-1 h-4 w-4 shrink-0 accent-brand-primary"
          />
          Tôi xác nhận đã sao lưu và lưu trữ an toàn {codeCount} mã khôi phục
          này ở nơi bảo mật.
        </label>
        {closeWarning && (
          <p role="alert" className="text-sm text-warning">
            Bạn phải xác nhận đã lưu mã an toàn trước khi đóng.
          </p>
        )}
        <p className="text-xs text-text-muted">
          Bộ mã này chỉ hiển thị một lần duy nhất. Sau khi đóng hộp thoại, hệ
          thống không thể hiển thị lại các mã này.
        </p>
      </div>
      <div
        className="border-t border-border-subtle bg-canvas px-6 py-4"
        title={
          !acknowledged
            ? "Bạn phải xác nhận đã lưu mã an toàn trước khi đóng."
            : undefined
        }
        onClick={() => {
          if (!acknowledged) setCloseWarning(true);
        }}
      >
        <Button
          className={`w-full ${!acknowledged ? "pointer-events-none" : ""}`}
          disabled={!acknowledged}
          onClick={guardedClose}
        >
          Hoàn tất &amp; Đóng hộp thoại
        </Button>
      </div>
    </Modal>
  );
}
