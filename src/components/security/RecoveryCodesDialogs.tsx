import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { SecurityDialog as Modal } from "./SecurityDialog";
import { Notice } from "@/components/ui/Notice";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { TextInput } from "@/components/ui/TextInput";
import type { SecurityPreviewState } from "@/types/security";
import { recoveryCodes } from "./securityFixtures";

export function RecoveryConfirmDialog({
  preview,
  onClose,
  onContinue,
}: {
  preview: SecurityPreviewState;
  onClose: () => void;
  onContinue: () => void;
}) {
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const busy = preview === "loading";
  return (
    <Modal
      title="Tạo lại mã khôi phục dự phòng"
      description="Xác nhận danh tính trước khi cấp bộ mã khôi phục mới."
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Hủy bỏ
          </Button>
          <Button
            type="submit"
            form="recovery-confirm-form"
            disabled={!password || otp.length !== 6 || busy}
          >
            {busy ? "Đang tạo mã…" : "Xác thực & Tạo 8 mã mới"}
          </Button>
        </>
      }
    >
      <form
        id="recovery-confirm-form"
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (password && /^\d{6}$/.test(otp) && !busy && preview !== "error")
            onContinue();
        }}
      >
        <PasswordInput
          label="Mật khẩu tài khoản"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
          disabled={busy}
        />
        <TextInput
          label="Mã xác thực từ ứng dụng Authenticator"
          value={otp}
          onChange={(event) =>
            setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))
          }
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          disabled={busy}
          placeholder="Nhập mã 6 số"
          className="font-mono tracking-widest"
        />
      </form>
      <Notice tone="warning">
        Bộ mã mới sẽ thay thế toàn bộ mã khôi phục cũ. Hãy lưu mã ở nơi an toàn.
      </Notice>
      {preview === "error" && (
        <Notice tone="error">
          Không thể xác nhận thông tin. Vui lòng kiểm tra mật khẩu và mã xác
          thực.
        </Notice>
      )}
    </Modal>
  );
}

export function RecoveryCodesDialog({ onDone }: { onDone: () => void }) {
  const [acknowledged, setAcknowledged] = useState(false);
  const [notice, setNotice] = useState("");
  const copyCodes = async () => {
    try {
      await navigator.clipboard.writeText(recoveryCodes.join("\n"));
      setNotice("Đã sao chép 8 mã mẫu.");
    } catch {
      setNotice(
        "Không thể sao chép tự động. Bạn có thể chọn và sao chép các mã bên dưới.",
      );
    }
  };
  const downloadCodes = () => {
    const url = URL.createObjectURL(
      new Blob(
        [
          "HPMS — Mã minh họa, không dùng cho tài khoản thực\n\n",
          recoveryCodes.join("\n"),
        ],
        { type: "text/plain;charset=utf-8" },
      ),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "hpms-ma-khoi-phuc-mau.txt";
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice("Đã tải tệp chứa 8 mã mẫu.");
  };
  return (
    <Modal
      title="Mã khôi phục dự phòng của bạn"
      description="Mỗi mã chỉ sử dụng một lần khi bạn không thể truy cập ứng dụng Authenticator."
      dismissible={false}
      onClose={onDone}
      footer={
        <Button className="w-full" disabled={!acknowledged} onClick={onDone}>
          Hoàn tất & Đóng hộp thoại
        </Button>
      }
    >
      <Notice tone="success">8/8 mã khả dụng · Bộ mã minh họa</Notice>
      <ol
        className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2"
        aria-label="8 mã khôi phục mẫu"
      >
        {recoveryCodes.map((code, index) => (
          <li
            key={code}
            className="flex items-center gap-2 rounded-lg border border-border-strong bg-canvas px-3 py-3 font-mono text-sm"
          >
            <span className="text-xs text-text-muted">{index + 1}.</span>
            <code>{code}</code>
          </li>
        ))}
      </ol>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button variant="secondary" className="flex-1" onClick={copyCodes}>
          Sao chép tất cả 8 mã
        </Button>
        <Button variant="secondary" className="flex-1" onClick={downloadCodes}>
          Tải tệp văn bản (.txt)
        </Button>
      </div>
      {notice && (
        <p role="status" className="text-sm text-info">
          {notice}
        </p>
      )}
      <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border-subtle bg-canvas p-4 text-sm leading-relaxed text-text-secondary">
        <input
          type="checkbox"
          checked={acknowledged}
          onChange={(event) => setAcknowledged(event.target.checked)}
          className="mt-1 h-4 w-4 shrink-0 accent-brand-deep"
        />
        Tôi xác nhận đã sao lưu và lưu trữ an toàn 8 mã khôi phục này.
      </label>
    </Modal>
  );
}
