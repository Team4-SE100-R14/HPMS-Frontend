import Button from "@/components/ui/Button";
import { Info, ShieldCheck } from "@/components/ui/Icon";
import Modal from "@/components/ui/Modal";

export default function PatientPasswordReset({
  onClose,
}: {
  onClose: () => void;
}) {
  return (
    <Modal
      titleId="reset-title"
      descriptionId="reset-description"
      onClose={onClose}
      widthClass="max-w-lg"
    >
      <div className="border-b border-border-subtle p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-surface text-brand-deep">
            <ShieldCheck aria-hidden="true" className="h-5 w-5" />
          </div>
          <div>
            <h2 id="reset-title" className="heading-section text-text-primary">
              Hỗ trợ đặt lại mật khẩu bệnh nhân
            </h2>
            <p
              id="reset-description"
              className="caption-meta mt-1 text-text-muted"
            >
              Quy trình cấp lại mật khẩu an toàn tại bệnh viện.
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-4 p-6">
        <ol className="space-y-3 text-sm leading-relaxed text-text-secondary">
          <li className="flex gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-surface text-xs font-semibold text-brand-deep">
              1
            </span>
            <span>
              Liên hệ <strong>Quầy tiếp đón</strong> hoặc{" "}
              <strong>Quản trị viên bệnh viện</strong> và xuất trình CCCD cùng
              mã bệnh nhân để xác minh danh tính.
            </span>
          </li>
          <li className="flex gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-surface text-xs font-semibold text-brand-deep">
              2
            </span>
            <span>
              Quản trị viên sẽ cấp <strong>mật khẩu tạm thời</strong> cho tài
              khoản Cổng Bệnh nhân của bạn.
            </span>
          </li>
          <li className="flex gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-surface text-xs font-semibold text-brand-deep">
              3
            </span>
            <span>
              Đăng nhập bằng mật khẩu tạm thời (và xác thực 2 bước nếu đã bật),
              hệ thống sẽ yêu cầu bạn đặt mật khẩu mới trước khi truy cập hồ sơ.
            </span>
          </li>
        </ol>

        <div className="flex items-start gap-2.5 rounded-lg border border-border-subtle bg-canvas p-3.5 text-xs leading-relaxed text-text-muted">
          <Info aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            Nếu bạn cũng mất thiết bị xác thực (Authenticator) và không còn mã
            khôi phục, vui lòng nhờ Quản trị viên đặt lại MFA cùng lúc.
          </p>
        </div>
      </div>

      <div className="flex justify-end border-t border-border-subtle bg-canvas px-6 py-4">
        <Button type="button" onClick={onClose}>
          Về đăng nhập
        </Button>
      </div>
    </Modal>
  );
}
