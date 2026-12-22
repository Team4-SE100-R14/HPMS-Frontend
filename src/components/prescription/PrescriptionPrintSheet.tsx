import {
  formatPrescriptionDateTime,
  hasUnverifiedInteractions,
} from "@/services/prescriptionService";
import type {
  PrescriptionResponse,
  SafetyCheckResponse,
} from "@/types/prescription";

export interface PrintPatientInfo {
  id: string;
  name: string;
  age: number;
  gender: string;
  allergy?: string | null;
}

export interface PrescriptionPrintSheetProps {
  prescription: PrescriptionResponse;
  encounterId: string;
  patient: PrintPatientInfo;
  diagnosisText?: string | null;
  safetyCheck?: SafetyCheckResponse | null;
  safetyStale?: boolean;
}

function statusLabel(status: PrescriptionResponse["status"]): string {
  if (status === "LOCKED") return "Đơn chính thức (Đã ký & khóa)";
  if (status === "CANCELLED") return "Đã hủy";
  return "Bản nháp (Chưa ký khóa)";
}

function formatSafetyDecision(decision?: string | null): string {
  if (decision === "ALLOW") return "Cho phép";
  if (decision === "WARNING") return "Cảnh báo (cần giải trình)";
  if (decision === "BLOCK") return "Chặn (chống chỉ định)";
  return decision || "—";
}

function formatCheckResult(result?: string | null): string {
  if (result === "PASSED") return "Đạt";
  if (result === "CONFLICT") return "Có xung đột";
  if (result === "UNVERIFIED") return "Chưa xác minh được";
  if (result === "SKIPPED") return "Không áp dụng";
  return result || "—";
}

function resolveSignatureDate(prescribedAt?: string | null): Date {
  if (prescribedAt) {
    const parsed = new Date(prescribedAt);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  return new Date();
}

export default function PrescriptionPrintSheet({
  prescription,
  encounterId,
  patient,
  diagnosisText,
  safetyCheck,
  safetyStale = false,
}: PrescriptionPrintSheetProps) {
  const unverified = hasUnverifiedInteractions(safetyCheck ?? null);
  const signatureDate = resolveSignatureDate(prescription.prescribedAt);

  return (
    <section
      aria-label="Bản in đơn thuốc điện tử"
      data-testid="prescription-print-sheet"
      className="hidden print:block bg-white text-black"
    >
      <div className="border-b-2 border-black pb-3">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider">
              BỆNH VIỆN ĐA KHOA TRUNG TÂM · HPMS
            </p>
            <h1 className="mt-1 text-xl font-bold uppercase">
              ĐƠN THUỐC ĐIỆN TỬ
            </h1>
            <p className="mt-0.5 text-xs">
              Trạng thái: {statusLabel(prescription.status)}
            </p>
          </div>
          <div className="text-right text-xs">
            <p>
              Mã đơn thuốc:{" "}
              <strong className="font-mono">
                {prescription.prescriptionCode || prescription.prescriptionId}
              </strong>
            </p>
            <p className="mt-0.5">
              Mã lượt khám: <strong className="font-mono">{encounterId}</strong>
            </p>
            <p className="mt-0.5">
              Ngày kê đơn: {formatPrescriptionDateTime(prescription.prescribedAt)}
            </p>
          </div>
        </div>

        {prescription.status !== "LOCKED" && (
          <div className="mt-2 border border-black px-3 py-1 text-center text-xs font-bold uppercase">
            {prescription.status === "CANCELLED"
              ? "ĐƠN THUỐC ĐÃ HỦY — KHÔNG CÓ GIÁ TRỊ CẤP PHÁT"
              : "BẢN NHÁP — CHƯA CÓ GIÁ TRỊ PHÁP LÝ"}
          </div>
        )}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1.5 border-b border-black/30 pb-3 text-xs">
        <p>
          <strong>Họ và tên:</strong> {patient.name}
        </p>
        <p>
          <strong>Mã bệnh nhân:</strong>{" "}
          <span className="font-mono">{patient.id}</span>
        </p>
        <p>
          <strong>Tuổi / Giới tính:</strong>{" "}
          {patient.age > 0 ? `${patient.age} tuổi` : "—"} · {patient.gender}
        </p>
        <p>
          <strong>Tiền sử dị ứng:</strong>{" "}
          {patient.allergy || "Chưa ghi nhận dị ứng"}
        </p>
        {diagnosisText && (
          <p className="col-span-2">
            <strong>Chẩn đoán:</strong> {diagnosisText}
          </p>
        )}
      </div>

      {prescription.replacesPrescriptionId && (
        <div className="mt-3 border border-black/40 p-2 text-xs">
          <strong>Thay thế cho đơn:</strong>{" "}
          <span className="font-mono">{prescription.replacesPrescriptionId}</span>
          {prescription.replacementReason && (
            <span> · Lý do: {prescription.replacementReason}</span>
          )}
        </div>
      )}

      <div className="mt-4">
        <h2 className="mb-2 text-sm font-bold uppercase">
          Chỉ định dùng thuốc ({prescription.lines.length} khoản)
        </h2>
        <table className="w-full border-collapse border border-black text-xs">
          <thead>
            <tr className="bg-gray-100">
              <th className="border border-black px-2 py-1.5 text-center">STT</th>
              <th className="border border-black px-2 py-1.5 text-left">
                Tên thuốc / Hoạt chất / Hàm lượng
              </th>
              <th className="border border-black px-2 py-1.5 text-center">SL</th>
              <th className="border border-black px-2 py-1.5 text-left">
                Liều lượng &amp; Đường dùng
              </th>
              <th className="border border-black px-2 py-1.5 text-left">
                Cách dùng &amp; Thời gian
              </th>
            </tr>
          </thead>
          <tbody>
            {prescription.lines.map((line, index) => (
              <tr key={line.detailId || `${line.medication?.medicationId ?? "line"}-${index}`}>
                <td className="border border-black px-2 py-1.5 text-center">
                  {index + 1}
                </td>
                <td className="border border-black px-2 py-1.5">
                  <div className="font-bold">
                    {line.medication?.commercialName ?? "—"}
                  </div>
                  <div className="text-[11px]">
                    {[
                      line.medication?.activeIngredient,
                      line.medication?.dosageStrength,
                      line.medication?.dosageForm,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </td>
                <td className="border border-black px-2 py-1.5 text-center font-mono">
                  {line.quantity}{" "}
                  {line.medication?.unitOfMeasure || ""}
                </td>
                <td className="border border-black px-2 py-1.5">
                  <div>{line.dosageInstructions}</div>
                  <div className="text-[11px]">{line.administrationRoute}</div>
                </td>
                <td className="border border-black px-2 py-1.5">
                  <div>{line.usageFrequency}</div>
                  <div className="text-[11px]">
                    Thời gian: {line.durationDays} ngày
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {prescription.doctorInstructions && (
        <div className="mt-4 text-xs">
          <strong>Lời dặn của bác sĩ:</strong>{" "}
          <span>{prescription.doctorInstructions}</span>
        </div>
      )}

      {safetyCheck && (
        <div className="mt-4 border-t border-black/30 pt-3 text-[11px]">
          {safetyStale ? (
            <p className="font-semibold">
              Lưu ý an toàn: Đơn nháp đã thay đổi sau lần kiểm tra an toàn gần
              nhất ({safetyCheck.checkId}) — kết quả trước đó đã lỗi thời và
              không còn hiệu lực cho danh sách thuốc hiện tại.
            </p>
          ) : (
            <>
              <p className="font-bold">
                Bản chụp kiểm tra an toàn ({safetyCheck.checkId}):
              </p>
              <p className="mt-0.5">
                Thời điểm:{" "}
                {formatPrescriptionDateTime(safetyCheck.evaluationDateTime)} ·
                Quyết định: {formatSafetyDecision(safetyCheck.systemDecision)} ·
                Dị ứng: {formatCheckResult(safetyCheck.allergyCheckResult)} ·
                Tương tác: {formatCheckResult(safetyCheck.ddiCheckResult)}
              </p>
              {unverified && (
                <p className="mt-0.5 font-semibold">
                  Lưu ý: Không kiểm tra được tương tác thuốc qua dịch vụ RxCheck
                  cho một số cặp hoạt chất (chưa xác minh).
                </p>
              )}
              {safetyCheck.clinicalJustification && (
                <p className="mt-0.5">
                  Lý do lâm sàng: {safetyCheck.clinicalJustification}
                </p>
              )}
            </>
          )}
        </div>
      )}

      <div className="mt-8 flex justify-end text-center text-xs">
        <div className="min-w-52">
          <p className="italic">
            Ngày {signatureDate.getDate()} tháng {signatureDate.getMonth() + 1}{" "}
            năm {signatureDate.getFullYear()}
          </p>
          <p className="mt-1 font-bold uppercase">Bác sĩ kê đơn</p>
          <p className="mt-10 font-bold">
            {prescription.doctor?.fullName || "—"}
          </p>
          {prescription.doctor?.staffId && (
            <p className="font-mono text-[11px]">
              Mã NV: {prescription.doctor.staffId}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

