import { useEffect, useState, type FormEvent } from "react";
import { ReportPanel, TD, TH } from "@/components/reports/ReportParts";
import Button from "@/components/ui/Button";
import { Check, RefreshCw, ShieldAlert } from "@/components/ui/Icon";
import { Notice } from "@/components/ui/Notice";
import { LoadingState } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/useToast";
import { getErrorMessage, isAbortError } from "@/services/apiError";
import {
  monitoringThresholdService,
  validateMonitoringThresholdsDraft,
  VITAL_PARAMETER_LABELS,
  type MonitoringThresholdConfigResponse,
  type ThresholdDraftRow,
} from "@/services/monitoringThresholdService";

function toDraftRows(
  config: MonitoringThresholdConfigResponse,
): ThresholdDraftRow[] {
  return config.parameters.map((param) => ({
    parameterName: param.parameterName,
    unit: param.unit,
    physiologicalMin: param.physiologicalMin,
    physiologicalMax: param.physiologicalMax,
    supportsUpperBound: param.supportsUpperBound,
    redLowMax: param.redLowMax == null ? "" : String(param.redLowMax),
    yellowLowMax: param.yellowLowMax == null ? "" : String(param.yellowLowMax),
    yellowHighMin:
      param.yellowHighMin == null ? "" : String(param.yellowHighMin),
    redHighMin: param.redHighMin == null ? "" : String(param.redHighMin),
  }));
}

export interface MonitoringThresholdPanelProps {
  initialConfig?: MonitoringThresholdConfigResponse;
}

export function MonitoringThresholdPanel({
  initialConfig,
}: MonitoringThresholdPanelProps) {
  const toast = useToast();
  const [reloadNonce, setReloadNonce] = useState(0);
  const [loading, setLoading] = useState(!initialConfig);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [formError, setFormError] = useState("");

  const [rows, setRows] = useState<ThresholdDraftRow[]>(() =>
    initialConfig ? toDraftRows(initialConfig) : [],
  );
  const [yellowCount, setYellowCount] = useState(() =>
    initialConfig ? String(initialConfig.yellowParameterCount) : "2",
  );
  const [suppressionMinutes, setSuppressionMinutes] = useState(() =>
    initialConfig ? String(initialConfig.alertSuppressionMinutes) : "15",
  );
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (initialConfig && reloadNonce === 0) return;
    const controller = new AbortController();
    let active = true;
    setLoading(true);
    setLoadError("");

    monitoringThresholdService
      .getConfig({ signal: controller.signal })
      .then((config) => {
        if (!active) return;
        setRows(toDraftRows(config));
        setYellowCount(String(config.yellowParameterCount));
        setSuppressionMinutes(String(config.alertSuppressionMinutes));
        setDirty(false);
        setFormError("");
        setLoading(false);
      })
      .catch((err) => {
        if (!active || isAbortError(err)) return;
        setLoadError(getErrorMessage(err));
        setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [initialConfig, reloadNonce]);

  const updateCell = (
    parameterName: string,
    field: "redLowMax" | "yellowLowMax" | "yellowHighMin" | "redHighMin",
    value: string,
  ) => {
    setRows((prev) =>
      prev.map((row) =>
        row.parameterName === parameterName ? { ...row, [field]: value } : row,
      ),
    );
    setDirty(true);
    setFormError("");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || loading) return;

    const checked = validateMonitoringThresholdsDraft({
      rows,
      yellowParameterCount: yellowCount,
      alertSuppressionMinutes: suppressionMinutes,
    });

    if (checked.error || !checked.payload) {
      const msg = checked.error ?? "Dữ liệu ngưỡng cảnh báo không hợp lệ.";
      setFormError(msg);
      toast.show(msg, "error");
      return;
    }

    setSaving(true);
    setFormError("");
    try {
      const saved = await monitoringThresholdService.updateConfig(
        checked.payload,
      );
      setRows(toDraftRows(saved));
      setYellowCount(String(saved.yellowParameterCount));
      setSuppressionMinutes(String(saved.alertSuppressionMinutes));
      setDirty(false);
      toast.show(
        "Đã lưu cấu hình ngưỡng cảnh báo sinh hiệu (SPTT) và áp dụng ngay cho giám sát nội trú.",
      );
    } catch (err) {
      const msg = getErrorMessage(err);
      setFormError(msg);
      toast.show(msg, "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="heading-page text-text-primary">
            Ngưỡng cảnh báo sinh hiệu (SPTT)
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            Cấu hình các mốc phân loại mức Đỏ / Vàng và thời gian nén cảnh báo lặp
            cho toàn bộ khoa nội trú mà không cần sửa mã nguồn.
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          disabled={loading || saving}
          onClick={() => setReloadNonce((n) => n + 1)}
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
          />
          Tải lại cấu hình
        </Button>
      </div>

      {loadError && <Notice tone="error">{loadError}</Notice>}
      {formError && <Notice tone="error">{formError}</Notice>}

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
        <ReportPanel
          title="Chính sách kích hoạt & nén cảnh báo"
          subtitle="Áp dụng tức thì cho các phiếu sinh hiệu nội trú ghi nhận sau thời điểm lưu."
        >
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="sptt-yellow-count"
                className="mb-1.5 block text-xs font-semibold text-text-secondary"
              >
                Số chỉ số mức Vàng để phát cảnh báo Vàng (1 – 6)
              </label>
              <input
                id="sptt-yellow-count"
                type="number"
                min={1}
                max={6}
                step={1}
                disabled={loading || saving}
                value={yellowCount}
                onChange={(e) => {
                  setYellowCount(e.target.value);
                  setDirty(true);
                  setFormError("");
                }}
                className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2 font-mono text-sm text-text-primary focus:border-brand-primary focus:bg-surface focus:outline-none"
              />
              <p className="mt-1 text-xs text-text-muted">
                Chuẩn SPTT mặc định: 2 chỉ số Vàng (chỉ cần 1 chỉ số Đỏ sẽ lập tức
                phát cảnh báo Đỏ).
              </p>
            </div>

            <div>
              <label
                htmlFor="sptt-suppression-minutes"
                className="mb-1.5 block text-xs font-semibold text-text-secondary"
              >
                Thời gian nén cảnh báo lặp (phút, 1 – 1440)
              </label>
              <input
                id="sptt-suppression-minutes"
                type="number"
                min={1}
                max={1440}
                step={1}
                disabled={loading || saving}
                value={suppressionMinutes}
                onChange={(e) => {
                  setSuppressionMinutes(e.target.value);
                  setDirty(true);
                  setFormError("");
                }}
                className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2 font-mono text-sm text-text-primary focus:border-brand-primary focus:bg-surface focus:outline-none"
              />
              <p className="mt-1 text-xs text-text-muted">
                Chống phát chuông lặp cùng mức độ trong cửa sổ thời gian này; nếu
                leo thang từ Vàng lên Đỏ vẫn phát ngay.
              </p>
            </div>
          </div>
        </ReportPanel>

        <ReportPanel
          title="Bảng ngưỡng phân loại 6 chỉ số sinh hiệu"
          subtitle="Thứ tự bắt buộc: Đỏ thấp < Vàng thấp < Vàng cao < Đỏ cao (nằm trong miền sinh lý cho phép)."
        >
          {loading && rows.length === 0 ? (
            <div className="p-6">
              <LoadingState
                compact
                size="sm"
                label="Đang tải cấu hình ngưỡng SPTT…"
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left">
                <thead>
                  <tr className="border-b border-border-subtle bg-subsurface/60">
                    <th className={TH}>Chỉ số sinh hiệu</th>
                    <th className={TH}>Miền sinh lý</th>
                    <th className={TH}>
                      <span className="text-critical">Đỏ thấp (≤)</span>
                    </th>
                    <th className={TH}>
                      <span className="text-warning">Vàng thấp (≤)</span>
                    </th>
                    <th className={TH}>
                      <span className="text-warning">Vàng cao (≥)</span>
                    </th>
                    <th className={TH}>
                      <span className="text-critical">Đỏ cao (≥)</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {rows.map((row) => {
                    const label =
                      VITAL_PARAMETER_LABELS[row.parameterName] ??
                      row.parameterName;
                    const step = row.parameterName === "TEMPERATURE" ? "0.1" : "1";
                    return (
                      <tr key={row.parameterName}>
                        <td className={TD}>
                          <div className="font-semibold text-text-primary">
                            {label}
                          </div>
                          <div className="font-mono text-[11px] text-text-muted">
                            {row.unit}
                          </div>
                        </td>
                        <td className={`${TD} font-mono text-xs text-text-secondary`}>
                          {row.physiologicalMin} – {row.physiologicalMax}
                        </td>
                        <td className={TD}>
                          <input
                            type="number"
                            step={step}
                            min={row.physiologicalMin}
                            max={row.physiologicalMax}
                            disabled={saving}
                            aria-label={`${label} Đỏ thấp`}
                            value={row.redLowMax}
                            onChange={(e) =>
                              updateCell(
                                row.parameterName,
                                "redLowMax",
                                e.target.value,
                              )
                            }
                            className="w-24 rounded-lg border border-critical/40 bg-critical-bg/30 px-2.5 py-1.5 font-mono text-sm text-text-primary focus:border-critical focus:bg-surface focus:outline-none"
                          />
                        </td>
                        <td className={TD}>
                          <input
                            type="number"
                            step={step}
                            min={row.physiologicalMin}
                            max={row.physiologicalMax}
                            disabled={saving}
                            aria-label={`${label} Vàng thấp`}
                            value={row.yellowLowMax}
                            onChange={(e) =>
                              updateCell(
                                row.parameterName,
                                "yellowLowMax",
                                e.target.value,
                              )
                            }
                            className="w-24 rounded-lg border border-warning/40 bg-warning-bg/30 px-2.5 py-1.5 font-mono text-sm text-text-primary focus:border-warning focus:bg-surface focus:outline-none"
                          />
                        </td>
                        <td className={TD}>
                          {row.supportsUpperBound ? (
                            <input
                              type="number"
                              step={step}
                              min={row.physiologicalMin}
                              max={row.physiologicalMax}
                              disabled={saving}
                              aria-label={`${label} Vàng cao`}
                              value={row.yellowHighMin}
                              onChange={(e) =>
                                updateCell(
                                  row.parameterName,
                                  "yellowHighMin",
                                  e.target.value,
                                )
                              }
                              className="w-24 rounded-lg border border-warning/40 bg-warning-bg/30 px-2.5 py-1.5 font-mono text-sm text-text-primary focus:border-warning focus:bg-surface focus:outline-none"
                            />
                          ) : (
                            <span className="rounded-full bg-subsurface px-2.5 py-1 text-xs text-text-muted">
                              Không áp dụng
                            </span>
                          )}
                        </td>
                        <td className={TD}>
                          {row.supportsUpperBound ? (
                            <input
                              type="number"
                              step={step}
                              min={row.physiologicalMin}
                              max={row.physiologicalMax}
                              disabled={saving}
                              aria-label={`${label} Đỏ cao`}
                              value={row.redHighMin}
                              onChange={(e) =>
                                updateCell(
                                  row.parameterName,
                                  "redHighMin",
                                  e.target.value,
                                )
                              }
                              className="w-24 rounded-lg border border-critical/40 bg-critical-bg/30 px-2.5 py-1.5 font-mono text-sm text-text-primary focus:border-critical focus:bg-surface focus:outline-none"
                            />
                          ) : (
                            <span className="rounded-full bg-subsurface px-2.5 py-1 text-xs text-text-muted">
                              Không áp dụng
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle bg-canvas px-5 py-4">
            <div className="flex items-center gap-2 text-xs text-text-muted">
              <ShieldAlert className="h-4 w-4 shrink-0 text-warning" />
              <span>
                Mọi thay đổi ngưỡng SPTT được ghi nhận vào Nhật ký kiểm toán hệ
                thống.
              </span>
            </div>
            <Button
              type="submit"
              disabled={loading || saving || rows.length === 0 || !dirty}
            >
              <Check className="h-4 w-4" />
              {saving ? "Đang lưu cấu hình…" : "Lưu cấu hình ngưỡng"}
            </Button>
          </div>
        </ReportPanel>
      </form>

      {toast.node}
    </section>
  );
}

export default MonitoringThresholdPanel;
