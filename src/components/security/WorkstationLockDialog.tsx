import { useState } from "react";
import Button from "@/components/ui/Button";
import { Lock } from "@/components/ui/Icon";
import { SecurityDialog as Modal } from "./SecurityDialog";
import { Notice } from "@/components/ui/Notice";
import { PasswordInput } from "@/components/ui/PasswordInput";
import type { SecurityPreviewState, SecurityProfile } from "@/types/security";

export function WorkstationLockDialog({
  profile,
  preview,
  onUnlock,
  onLogout,
}: {
  profile: SecurityProfile;
  preview: SecurityPreviewState;
  onUnlock: () => void;
  onLogout: () => void;
}) {
  const [password, setPassword] = useState("");
  const busy = preview === "loading";
  const formId = "workstation-unlock-form";
  return (
    <Modal
      title="Phiên làm việc đã tự động khóa"
      description="Máy trạm không có thao tác trong thời gian quy định. Nhập mật khẩu để tiếp tục làm việc."
      dismissible={false}
      backdrop="workstation"
      onClose={onLogout}
      footer={
        <>
          <Button variant="secondary" onClick={onLogout}>
            Đăng xuất tài khoản
          </Button>
          <Button type="submit" form={formId} disabled={!password || busy}>
            {busy ? "Đang mở khóa…" : "Mở khóa phiên làm việc"}
          </Button>
        </>
      }
    >
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-surface text-brand-deep">
        <Lock aria-hidden="true" strokeWidth={1.8} className="h-8 w-8" />
      </div>
      <div className="rounded-xl border border-border-subtle bg-canvas p-4 text-center">
        <p className="font-semibold">{profile.displayName}</p>
        <p className="mt-1 text-xs text-text-muted">
          {profile.department} · {profile.username}
        </p>
      </div>
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();
          if (password && !busy && preview !== "error") onUnlock();
        }}
      >
        <PasswordInput
          label="Mật khẩu tài khoản"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
          disabled={busy}
          placeholder="Nhập mật khẩu của bạn"
          error={
            preview === "error"
              ? "Mật khẩu không chính xác. Bạn đã nhập sai 1/3 lần."
              : undefined
          }
        />
      </form>
      <Notice tone="warning">
        Nhập sai mật khẩu quá 3 lần sẽ hủy phiên và yêu cầu xác thực lại với
        MFA.
      </Notice>
    </Modal>
  );
}
