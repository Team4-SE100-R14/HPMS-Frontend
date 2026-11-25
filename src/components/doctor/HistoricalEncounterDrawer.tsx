import Button from "@/components/ui/Button";
import { Calendar, FileText, Lock, Plus, Stethoscope, User, X } from "@/components/ui/Icon";
import Modal from "@/components/ui/Modal";
import {
  readHistoricalEncounterAddenda,
  type HistoricalEncounter,
} from "@/utils/clinicalWorkflow";

export default function HistoricalEncounterDrawer({
  patientName,
  patientId,
  encounter,
  onClose,
  onRequestAddendum,
}: {
  patientName: string;
  patientId: string;
  encounter: HistoricalEncounter;
  onClose: () => void;
  onRequestAddendum: (encounter: HistoricalEncounter) => void;
}) {
  const allAddenda = [
    ...encounter.addenda,
    ...readHistoricalEncounterAddenda(encounter.encounterId),
  ];

  return (
    <Modal
      titleId="historical-encounter-title"
      descriptionId="historical-encounter-desc"
      widthClass="max-w-4xl"
      onClose={onClose}
    >
      <div className="flex items-start justify-between gap-4 border-b border-border-subtle px-6 py-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-brand-surface px-2.5 py-0.5 font-mono text-xs font-bold text-brand-deep">
              {encounter.encounterId}
            </span>
            {encounter.locked && (
              <span className="inline-flex items-center gap-1 rounded-full bg-subsurface px-2.5 py-0.5 text-xs font-semibold text-text-secondary">
                <Lock aria-hidden="true" strokeWidth={2} className="h-3 w-3" />
                Đã khóa bất biến
              </span>
            )}
          </div>
          <h2
            id="historical-encounter-title"
            className="mt-2 font-display text-xl font-semibold text-text-primary"
          >
            Chi tiết Phiếu khám lịch sử
          </h2>
          <p
            id="historical-encounter-desc"
            className="mt-1 text-sm text-text-muted"
          >
            {patientName} (<span className="font-mono">{patientId}</span>) ·{" "}
            {encounter.department}
          </p>
        </div>
        <Button
          variant="ghost"
          className="shrink-0 px-2"
          onClick={onClose}
          aria-label="Đóng hộp thoại"
        >
          <X aria-hidden="true" strokeWidth={1.75} className="h-5 w-5" />
        </Button>
      </div>

      <div className="space-y-5 p-6">
        <div className="grid gap-3 sm:grid-cols-3">
          <MetaCard
            icon={<Calendar aria-hidden="true" strokeWidth={1.75} className="h-4 w-4 text-brand-deep" />}
            label="Ngày khám"
            value={encounter.date}
          />
          <MetaCard
            icon={<User aria-hidden="true" strokeWidth={1.75} className="h-4 w-4 text-brand-deep" />}
            label="Bác sĩ khám"
            value={encounter.doctor}
          />
          <MetaCard
            icon={<Stethoscope aria-hidden="true" strokeWidth={1.75} className="h-4 w-4 text-brand-deep" />}
            label="Chẩn đoán ICD-10"
            value={`${encounter.diagnosisCode} - ${encounter.diagnosisName}`}
          />
        </div>

        <div className="space-y-4 rounded-xl border border-border-subtle bg-canvas p-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-wide text-text-muted">
              Lý do khám
            </div>
            <div className="mt-1 text-sm font-medium text-text-primary">
              {encounter.chiefComplaint}
            </div>
          </div>
          <div>
            <div className="text-xs font-bold uppercase tracking-wide text-text-muted">
              Triệu chứng lâm sàng
            </div>
            <div className="mt-1 text-sm leading-relaxed text-text-secondary">
              {encounter.symptoms}
            </div>
          </div>
          {encounter.paraclinicalSummary && (
            <div>
              <div className="text-xs font-bold uppercase tracking-wide text-text-muted">
                Tóm tắt cận lâm sàng
              </div>
              <div className="mt-1 rounded-lg border border-border-subtle bg-surface px-3 py-2 text-sm text-text-secondary">
                {encounter.paraclinicalSummary}
              </div>
            </div>
          )}
          <div>
            <div className="text-xs font-bold uppercase tracking-wide text-text-muted">
              Kết luận điều trị
            </div>
            <div className="mt-1 text-sm leading-relaxed text-text-primary">
              {encounter.conclusion}
            </div>
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-text-muted">
            <FileText aria-hidden="true" strokeWidth={1.75} className="h-4 w-4" />
            Đơn thuốc đã kê ({encounter.medications.length})
          </div>
          {encounter.medications.length ? (
            <div className="overflow-hidden rounded-xl border border-border-subtle">
              <table className="w-full text-left text-sm">
                <thead className="bg-subsurface text-xs uppercase tracking-wide text-text-muted">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Tên thuốc</th>
                    <th className="px-4 py-2.5 font-semibold">Liều dùng</th>
                    <th className="px-4 py-2.5 font-semibold">Thời gian</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle bg-surface">
                  {encounter.medications.map((med) => (
                    <tr key={med.name}>
                      <td className="px-4 py-2.5 font-medium text-text-primary">
                        {med.name}
                      </td>
                      <td className="px-4 py-2.5 text-text-secondary">
                        {med.dosage}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-text-muted">
                        {med.duration}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-xl border border-border-subtle bg-canvas p-4 text-sm text-text-muted">
              Không kê đơn thuốc trong lượt khám này.
            </div>
          )}
        </div>

        <div className="space-y-3 border-t border-border-subtle pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-text-primary">
                Phụ lục bệnh án ({allAddenda.length})
              </div>
              <div className="text-xs text-text-muted">
                Theo REQ-EXAM-07, bác sĩ đang điều trị có thể thêm phụ lục mà không sửa nội dung gốc.
              </div>
            </div>
            {encounter.locked && (
              <Button
                size="sm"
                onClick={() => onRequestAddendum(encounter)}
              >
                <Plus aria-hidden="true" strokeWidth={1.75} className="h-4 w-4" />
                Thêm phụ lục
              </Button>
            )}
          </div>

          {allAddenda.length ? (
            <div className="space-y-2.5">
              {allAddenda.map((item, idx) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-border-subtle border-l-4 border-l-brand-primary bg-surface p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-text-primary">
                      Phụ lục #{idx + 1}
                      {item.author ? ` · ${item.author}` : ""}
                    </span>
                    <span className="font-mono text-text-muted">
                      {item.createdAt}
                    </span>
                  </div>
                  {item.reason && (
                    <div className="mt-1 text-xs font-semibold text-brand-deep">
                      Lý do: {item.reason}
                    </div>
                  )}
                  <div className="mt-1.5 text-sm leading-relaxed text-text-secondary">
                    {item.content}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-border-subtle p-4 text-center text-xs text-text-muted">
              Chưa có phụ lục nào cho phiếu khám này.
            </div>
          )}
        </div>
      </div>

      <div className="flex justify-end border-t border-border-subtle bg-canvas px-6 py-4">
        <Button variant="secondary" onClick={onClose}>
          Đóng
        </Button>
      </div>
    </Modal>
  );
}

function MetaCard({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl border border-border-subtle bg-surface p-3.5">
      <div className="flex items-center gap-1.5 text-xs font-medium text-text-muted">
        {icon}
        <span>{label}</span>
      </div>
      <div className="mt-1.5 text-sm font-semibold text-text-primary">
        {value}
      </div>
    </div>
  );
}

