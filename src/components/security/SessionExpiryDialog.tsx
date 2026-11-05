import Button from "@/components/ui/Button";
import { Clock } from "@/components/ui/Icon";
import { SecurityDialog as Modal } from "./SecurityDialog";
import { Notice } from "@/components/ui/Notice";
import type { SecurityPreviewState } from "@/types/security";

export function SessionExpiryDialog({
  preview,
  onRenew,
  onLogout,
}: {
  preview: SecurityPreviewState;
  onRenew: () => void;
  onLogout: () => void;
}) {
  const expired = preview === "expired";
  const busy = preview === "loading";
  return (
    <Modal
      title={
        expired
          ? "Phiên làm việc đã hết hạn"
          : "Cảnh báo phiên làm việc sắp hết hạn"
      }
      description={
        expired
          ? "Vui lòng đăng nhập lại để tiếp tục sử dụng hệ thống."
          : "Bạn có muốn tiếp tục làm việc và gia hạn phiên bảo mật?"
      }
      onClose={onLogout}
      dismissible={false}
      footer={
        expired ? (
          <Button onClick={onLogout}>Quay lại đăng nhập</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onLogout}>
              Đăng xuất ngay
            </Button>
            <Button
              disabled={busy}
              onClick={() => {
                if (preview !== "error") onRenew();
              }}
            >
              {busy ? "Đang gia hạn…" : "Gia hạn phiên làm việc"}
            </Button>
          </>
        )
      }
    >
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-warning-bg text-warning">
        <Clock aria-hidden="true" strokeWidth={1.8} className="h-8 w-8" />
      </div>
      {!expired && (
        <div className="rounded-xl border border-warning/20 bg-warning-bg p-5 text-center text-warning">
          <p className="text-sm">Phiên làm việc sẽ kết thúc sau</p>
          <p className="mt-2 font-mono text-4xl font-semibold">
            30 <span className="font-sans text-sm font-normal">giây</span>
          </p>
        </div>
      )}
      <p className="text-sm leading-relaxed text-text-secondary">
        Để bảo vệ thông tin sức khỏe, hệ thống sẽ kết thúc phiên khi không có
        thao tác hoặc phiên bảo mật hết hiệu lực.
      </p>
      {preview === "error" && (
        <Notice tone="error">
          Không thể gia hạn phiên. Vui lòng thử lại hoặc đăng nhập lại.
        </Notice>
      )}
    </Modal>
  );
}
