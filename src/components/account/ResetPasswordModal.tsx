import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { CheckboxInput } from '@/components/ui/CheckboxInput';
import { Modal } from '@/components/ui/Modal';
import { TextArea } from '@/components/ui/TextArea';
import type { ManagedAccount } from '@/types/account';
import { ROLE_LABELS } from '@/utils/roles';

const MIN_JUSTIFICATION_LENGTH = 10;
const DEMO_TEMPORARY_PASSWORD = 'Hpms@Reset01';

type ResetPasswordModalProps = {
  account: ManagedAccount;
  onClose: () => void;
};

/** Admin-side password reset: the only reset path allowed by the business rules. */
export function ResetPasswordModal({ account, onClose }: ResetPasswordModalProps) {
  const [identityVerified, setIdentityVerified] = useState(false);
  const [revokeSessions, setRevokeSessions] = useState(true);
  const [justification, setJustification] = useState('');
  const [done, setDone] = useState(false);

  const trimmed = justification.trim();
  const justificationError =
    trimmed.length === 0
      ? 'Lý do đặt lại không được để trống.'
      : trimmed.length < MIN_JUSTIFICATION_LENGTH
        ? `Lý do cần tối thiểu ${MIN_JUSTIFICATION_LENGTH} ký tự để lưu vào nhật ký kiểm toán.`
        : undefined;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // UI milestone: the backend records the actor, the reason and the temporary password hash.
    setDone(true);
  };

  return (
    <Modal
      title={done ? 'Đã đặt lại mật khẩu' : 'Đặt lại mật khẩu tài khoản'}
      description={`${ROLE_LABELS[account.role]} · ${account.department}`}
      onClose={onClose}
      footer={
        done ? (
          <div className="flex justify-end">
            <Button onClick={onClose}>Đóng</Button>
          </div>
        ) : (
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={onClose}>
              Hủy bỏ
            </Button>
            <Button
              type="submit"
              form="reset-password-form"
              icon="refresh"
              disabled={!identityVerified || !!justificationError}
            >
              Tạo mật khẩu tạm
            </Button>
          </div>
        )
      }
    >
      {done ? (
        <div className="space-y-5 p-6">
          <Alert tone="success" title="Mật khẩu tạm đã sẵn sàng">
            Tài khoản <span className="font-mono">{account.username}</span> phải đổi mật khẩu ở lần đăng nhập kế tiếp;
            mã TOTP hiện tại vẫn còn hiệu lực.
          </Alert>
          <div className="rounded-lg border border-border-strong bg-canvas px-4 py-3">
            <p className="text-xs font-semibold text-text-muted">Mật khẩu khởi tạo (minh họa)</p>
            <p className="mt-1 font-mono text-sm font-semibold text-text-primary">{DEMO_TEMPORARY_PASSWORD}</p>
          </div>
          <p className="text-xs leading-relaxed text-text-muted">
            Giai đoạn giao diện: chưa ghi nhật ký kiểm toán. Khi tích hợp backend, thao tác này lưu người thực hiện,
            lý do và thời điểm.
          </p>
        </div>
      ) : (
        <form id="reset-password-form" onSubmit={handleSubmit} className="space-y-5 p-6" noValidate>
          <div className="rounded-lg border border-border-subtle bg-canvas px-4 py-3">
            <p className="text-sm font-semibold text-text-primary">{account.fullName}</p>
            <p className="mt-1 font-mono text-xs text-text-muted">
              {account.username} · {account.id}
            </p>
          </div>
          <Alert tone="warning">
            Chỉ đặt lại sau khi xác minh danh tính trực tiếp. Hệ thống không hỗ trợ tự đặt lại mật khẩu qua email cho
            bất kỳ vai trò nào.
          </Alert>
          <TextArea
            label="Lý do đặt lại (ghi vào nhật ký kiểm toán)"
            rows={3}
            value={justification}
            onChange={(event) => setJustification(event.target.value)}
            placeholder="vd: Đã xác minh CCCD tại quầy, nhân viên quên mật khẩu khi bàn giao ca."
            error={justification ? justificationError : undefined}
            hint={`Tối thiểu ${MIN_JUSTIFICATION_LENGTH} ký tự.`}
            required
          />
          <CheckboxInput
            label="Tôi xác nhận đã kiểm tra nhân thân qua CCCD hoặc xác nhận của khoa chủ quản."
            checked={identityVerified}
            onChange={setIdentityVerified}
          />
          <CheckboxInput
            label="Thu hồi mọi phiên đăng nhập đang hoạt động của tài khoản này."
            description="Khuyến nghị bật khi nghi ngờ lộ mật khẩu."
            checked={revokeSessions}
            onChange={setRevokeSessions}
          />
        </form>
      )}
    </Modal>
  );
}

export default ResetPasswordModal;
