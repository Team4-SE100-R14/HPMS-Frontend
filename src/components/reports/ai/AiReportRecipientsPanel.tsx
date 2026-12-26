import Button from "@/components/ui/Button";
import {
  Edit3,
  Mail,
  MessageSquareText,
  Plus,
  X,
} from "@/components/ui/Icon";
import RowActionMenu from "@/components/ui/RowActionMenu";
import TextInput from "@/components/ui/TextInput";
import {
  AI_REPORT_RECIPIENT_DESTINATION_MAX_LENGTH,
  AI_REPORT_RECIPIENT_LABEL_MAX_LENGTH,
} from "@/services/aiReportService";
import type {
  AiReportChannel,
  AiReportRecipientResponse,
} from "@/types/analytics";
import { FILTER_CONTROL, ReportPanel, TD, TH, TR_HOVER } from "../ReportParts";

interface AiReportRecipientsPanelProps {
  recipients: AiReportRecipientResponse[];
  loading: boolean;
  error: string | null;
  onRetry?: () => void;
  formOpen: boolean;
  editingRecipientId: string | null;
  channel: AiReportChannel;
  onChangeChannel: (channel: AiReportChannel) => void;
  destination: string;
  onChangeDestination: (value: string) => void;
  label: string;
  onChangeLabel: (value: string) => void;
  active: boolean;
  onChangeActive: (value: boolean) => void;
  formError: string | null;
  saving: boolean;
  busyRecipientId: string | null;
  confirmDeleteId: string | null;
  onRequestDelete: (id: string | null) => void;
  onOpenCreate: () => void;
  onOpenEdit: (item: AiReportRecipientResponse) => void;
  onCloseForm: () => void;
  onSave: (e: React.FormEvent) => void;
  onToggleActive: (item: AiReportRecipientResponse) => void;
  onConfirmDelete: (item: AiReportRecipientResponse) => void;
}

export default function AiReportRecipientsPanel({
  recipients,
  loading,
  error,
  onRetry,
  formOpen,
  editingRecipientId,
  channel,
  onChangeChannel,
  destination,
  onChangeDestination,
  label,
  onChangeLabel,
  active,
  onChangeActive,
  formError,
  saving,
  busyRecipientId,
  confirmDeleteId,
  onRequestDelete,
  onOpenCreate,
  onOpenEdit,
  onCloseForm,
  onSave,
  onToggleActive,
  onConfirmDelete,
}: AiReportRecipientsPanelProps) {
  return (
    <ReportPanel
      title="Người nhận báo cáo AI"
      subtitle="Các địa chỉ đang bật sẽ tự động nhận báo cáo sau khi xác minh số liệu."
      actions={
        <Button
          size="sm"
          variant="primary"
          onClick={onOpenCreate}
          className="inline-flex items-center gap-1.5"
        >
          <Plus aria-hidden="true" className="size-3.5" />
          Thêm người nhận
        </Button>
      }
    >
      {formOpen && (
        <form
          onSubmit={onSave}
          className="border-b border-border-subtle bg-subsurface/45 p-5"
        >
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-heading text-sm font-bold text-text-primary">
              {editingRecipientId
                ? "Chỉnh sửa người nhận báo cáo AI"
                : "Thêm người nhận báo cáo AI"}
            </h3>
            <button
              type="button"
              aria-label="Đóng biểu mẫu người nhận"
              onClick={onCloseForm}
              className="cursor-pointer rounded p-1 text-text-muted hover:bg-subsurface hover:text-text-primary"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="recipient-channel"
                className="mb-1 block font-heading text-xs font-semibold text-text-secondary"
              >
                Kênh giao nhận
              </label>
              <select
                id="recipient-channel"
                value={channel}
                onChange={(e) =>
                  onChangeChannel(e.target.value as AiReportChannel)
                }
                className={FILTER_CONTROL}
              >
                <option value="TELEGRAM">Telegram (Chat ID)</option>
                <option value="EMAIL">Email</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="recipient-destination"
                className="mb-1 block font-heading text-xs font-semibold text-text-secondary"
              >
                {channel === "TELEGRAM"
                  ? "Telegram Chat ID"
                  : "Địa chỉ Email"}
              </label>
              <TextInput
                id="recipient-destination"
                maxLength={AI_REPORT_RECIPIENT_DESTINATION_MAX_LENGTH}
                placeholder={
                  channel === "TELEGRAM"
                    ? "VD: 6048123456 hoặc -1001234567890"
                    : "VD: director@hospital.vn"
                }
                value={destination}
                onChange={(e) => onChangeDestination(e.target.value)}
              />
            </div>

            <div>
              <label
                htmlFor="recipient-label"
                className="mb-1 block font-heading text-xs font-semibold text-text-secondary"
              >
                Nhãn mô tả (tối đa {AI_REPORT_RECIPIENT_LABEL_MAX_LENGTH} ký tự)
              </label>
              <TextInput
                id="recipient-label"
                maxLength={AI_REPORT_RECIPIENT_LABEL_MAX_LENGTH}
                placeholder="VD: Ban Giám đốc · Nhóm điều hành"
                value={label}
                onChange={(e) => onChangeLabel(e.target.value)}
              />
            </div>

            <div className="flex items-end gap-2">
              <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-border-strong bg-surface px-3 text-xs font-medium text-text-secondary">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => onChangeActive(e.target.checked)}
                  className="size-4 accent-brand-primary"
                />
                Đang bật
              </label>
              <Button
                type="submit"
                size="sm"
                variant="primary"
                disabled={saving}
                className="h-10 flex-1"
              >
                {saving ? "Đang lưu..." : "Lưu"}
              </Button>
            </div>
          </div>

          {formError && (
            <p role="alert" className="mt-2 text-xs font-medium text-sptt-red">
              {formError}
            </p>
          )}
        </form>
      )}

      {loading ? (
        <div className="px-5 py-8 text-center text-sm text-text-muted">
          Đang tải danh sách người nhận...
        </div>
      ) : error ? (
        <div
          role="alert"
          className="px-5 py-6 text-center text-sm text-sptt-red"
        >
          <p className="font-medium">{error}</p>
          {onRetry && (
            <Button
              size="sm"
              variant="secondary"
              className="mt-3"
              onClick={onRetry}
            >
              Thử tải lại
            </Button>
          )}
        </div>
      ) : recipients.length === 0 ? (
        <div className="px-5 py-8 text-center text-sm text-text-muted">
          Chưa có người nhận nào được cấu hình. Nhấn &ldquo;Thêm người
          nhận&rdquo; để đăng ký Telegram Chat ID hoặc Email nhận báo cáo AI.
        </div>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-subsurface">
              {[
                "Kênh",
                "Địa chỉ / Chat ID",
                "Nhãn",
                "Trạng thái",
                "Thao tác",
              ].map((h) => (
                <th key={h} className={TH}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {recipients.map((item) => {
              const isBusy = busyRecipientId === item.recipientId;
              const isConfirmingDelete = confirmDeleteId === item.recipientId;
              return (
                <tr key={item.recipientId} className={TR_HOVER}>
                  <td className={TD}>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-subsurface px-2.5 py-0.5 font-heading text-xs font-semibold text-text-primary">
                      {item.channel === "TELEGRAM" ? (
                        <MessageSquareText
                          aria-hidden="true"
                          className="size-3.5 text-brand-primary"
                        />
                      ) : (
                        <Mail
                          aria-hidden="true"
                          className="size-3.5 text-brand-primary"
                        />
                      )}
                      {item.channel === "TELEGRAM" ? "Telegram" : "Email"}
                    </span>
                  </td>
                  <td className={`${TD} font-mono text-xs text-text-primary`}>
                    {item.destination}
                  </td>
                  <td className={`${TD} text-text-secondary`}>
                    {item.label || "—"}
                  </td>
                  <td className={TD}>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onToggleActive(item)}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-heading text-xs font-semibold transition-colors disabled:opacity-50 ${
                        item.active
                          ? "border-sptt-stable-border/50 bg-sptt-stable-bg text-sptt-stable"
                          : "border-border-strong bg-subsurface text-text-muted"
                      }`}
                    >
                      <span
                        className={`size-1.5 rounded-full ${
                          item.active
                            ? "bg-sptt-stable-border"
                            : "bg-border-strong"
                        }`}
                      />
                      {item.active ? "Đang bật" : "Tạm dừng"}
                    </button>
                  </td>
                  <td className={TD}>
                    {isConfirmingDelete ? (
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={isBusy}
                          onClick={() => onConfirmDelete(item)}
                          className="border-sptt-red-border bg-sptt-red-bg text-sptt-red"
                        >
                          Xác nhận xóa
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={isBusy}
                          onClick={() => onRequestDelete(null)}
                        >
                          Hủy
                        </Button>
                      </div>
                    ) : (
                      <RowActionMenu
                        ariaLabel={`Thao tác cho ${item.label || item.destination}`}
                        disabled={isBusy}
                        items={[
                          {
                            id: "edit",
                            label: "Chỉnh sửa người nhận",
                            icon: <Edit3 className="size-3.5" />,
                            disabled: isBusy,
                            onClick: () => onOpenEdit(item),
                          },
                          {
                            id: "delete",
                            label: "Xóa người nhận",
                            tone: "danger",
                            disabled: isBusy,
                            onClick: () => onRequestDelete(item.recipientId),
                          },
                        ]}
                      />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </ReportPanel>
  );
}
