import { useId, useState, type FormEvent } from "react";
import Button from "@/components/ui/Button";
import { X } from "@/components/ui/Icon";
import Modal from "@/components/ui/Modal";
import { Notice } from "@/components/ui/Notice";
import TextInput from "@/components/ui/TextInput";
import { useToast } from "@/components/ui/useToast";
import { getErrorMessage } from "@/services/apiError";
import { patientPortalService } from "@/services/patientPortalService";
import type {
  PatientProfileResponse,
  UpdateOwnProfileRequest,
} from "@/types/patient";

export interface EditPatientProfileModalProps {
  profile: PatientProfileResponse;
  onClose: () => void;
  onSaved: (updated: PatientProfileResponse) => void;
}

export function EditPatientProfileModal({
  profile,
  onClose,
  onSaved,
}: EditPatientProfileModalProps) {
  const titleId = useId();
  const [phoneNumber, setPhoneNumber] = useState("");
  const [address, setAddress] = useState(profile.address ?? "");
  const [emergencyContactName, setEmergencyContactName] = useState(
    profile.emergencyContact?.name ?? "",
  );
  const [emergencyContactPhone, setEmergencyContactPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setErrorState] = useState("");
  const toast = useToast();
  const setError = (msg: string) => {
    setErrorState(msg);
    if (msg.trim()) toast.show(msg, "error");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;

    const payload: UpdateOwnProfileRequest = {};
    const cleanPhone = phoneNumber.replace(/\D/g, "");
    const cleanEmergencyPhone = emergencyContactPhone.replace(/\D/g, "");
    const cleanAddress = address.trim();
    const cleanEmergencyName = emergencyContactName.trim();

    if (cleanPhone) {
      if (!/^0\d{9}$/.test(cleanPhone)) {
        setError("Số điện thoại phải gồm đúng 10 chữ số bắt đầu bằng 0.");
        return;
      }
      payload.phoneNumber = cleanPhone;
    }

    if (cleanAddress !== (profile.address ?? "")) {
      if (cleanAddress.length > 255) {
        setError("Địa chỉ không được vượt quá 255 ký tự.");
        return;
      }
      payload.address = cleanAddress;
    }

    if (
      cleanEmergencyName &&
      cleanEmergencyName !== (profile.emergencyContact?.name ?? "")
    ) {
      if (cleanEmergencyName.length < 2 || cleanEmergencyName.length > 100) {
        setError("Tên người liên hệ khẩn cấp phải từ 2 đến 100 ký tự.");
        return;
      }
      payload.emergencyContactName = cleanEmergencyName;
    }

    if (cleanEmergencyPhone) {
      if (!/^0\d{9}$/.test(cleanEmergencyPhone)) {
        setError("SĐT người liên hệ khẩn cấp phải gồm đúng 10 chữ số bắt đầu bằng 0.");
        return;
      }
      payload.emergencyContactPhone = cleanEmergencyPhone;
    }

    if (Object.keys(payload).length === 0) {
      setError("Bạn chưa thay đổi thông tin nào.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const updated = await patientPortalService.updateProfile(payload);
      onSaved(updated);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      titleId={titleId}
      onClose={() => {
        if (!saving) onClose();
      }}
      dismissible={!saving}
      panelClass="animate-modal-in overscroll-contain flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-clinical-xl"
    >
      <div className="flex shrink-0 items-center justify-between border-b border-border-subtle px-6 py-4">
        <h2 id={titleId} className="font-heading text-lg font-bold text-text-primary">
          Chỉnh sửa thông tin liên hệ
        </h2>
        <button
          type="button"
          onClick={() => {
            if (!saving) onClose();
          }}
          aria-label="Đóng"
          className="cursor-pointer rounded-lg p-1.5 text-text-muted hover:bg-subsurface hover:text-text-primary"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-6">
        <Notice tone="info">
          Các thông tin định danh y tế (Họ tên, Ngày sinh, Giới tính, CCCD, Số thẻ
          BHYT) được xác minh tại quầy Tiếp đón và không thể tự chỉnh sửa.
        </Notice>

        {error && <Notice tone="error">{error}</Notice>}

        <TextInput
          name="phoneNumber"
          label="Số điện thoại mới (để trống nếu giữ nguyên)"
          inputMode="numeric"
          placeholder={profile.phoneNumberMasked || "090xxxxxxx"}
          value={phoneNumber}
          disabled={saving}
          onChange={(e) => {
            setPhoneNumber(e.target.value.replace(/\D/g, "").slice(0, 10));
            setError("");
          }}
        />

        <TextInput
          name="address"
          label="Địa chỉ liên hệ"
          maxLength={255}
          placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành phố"
          value={address}
          disabled={saving}
          onChange={(e) => {
            setAddress(e.target.value);
            setError("");
          }}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput
            name="emergencyContactName"
            label="Người liên hệ khẩn cấp"
            maxLength={100}
            value={emergencyContactName}
            disabled={saving}
            onChange={(e) => {
              setEmergencyContactName(e.target.value);
              setError("");
            }}
          />

          <TextInput
            name="emergencyContactPhone"
            label="SĐT khẩn cấp mới (tùy chọn)"
            inputMode="numeric"
            placeholder={profile.emergencyContact?.phoneMasked || "091xxxxxxx"}
            value={emergencyContactPhone}
            disabled={saving}
            onChange={(e) => {
              setEmergencyContactPhone(
                e.target.value.replace(/\D/g, "").slice(0, 10),
              );
              setError("");
            }}
          />
        </div>

        </div>

        <div className="flex shrink-0 justify-end gap-2 border-t border-border-subtle bg-canvas px-6 py-4">
          <Button
            type="button"
            variant="ghost"
            disabled={saving}
            onClick={onClose}
          >
            Hủy
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Đang lưu..." : "Lưu thay đổi"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default EditPatientProfileModal;
