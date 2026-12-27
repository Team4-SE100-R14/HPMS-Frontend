import { afterEach, describe, expect, it, vi } from "vitest";
import { playAlertTone, reconcileFetchedAlerts } from "./useWardMonitoring";
import type { MedicalAlertResponse } from "@/types/monitoring";

function sampleAlert(
  alertId: string,
  severity: "RED" | "YELLOW" = "RED",
  detectedAt = "2026-12-20T09:00:00Z",
): MedicalAlertResponse {
  return {
    alertId,
    alertCode: `CB-${alertId}`,
    severity,
    status: "TRIGGERED",
    vitalsId: `vit-${alertId}`,
    inpatientId: "BA-26-0001",
    patientCode: "BN-26-0001",
    patientName: "Nguyễn Văn A",
    department: "DEP_INPATIENT",
    location: "DEP_INPATIENT · 302 · Bed-302A",
    detectedAt,
    eventSequence: 1,
    acknowledgedAt: null,
    acknowledgedByStaffId: null,
    parameters: [{ parameter: "SPO2", value: 86, level: "RED" }],
    sourceVoided: false,
  };
}

describe("reconcileFetchedAlerts (IF-02)", () => {
  it("preserves a newer SSE alert when an earlier in-flight GET resolves without it", () => {
    const newerSse = sampleAlert("ALT-NEW", "RED", "2026-12-20T09:01:00Z");
    const result = reconcileFetchedAlerts([], {
      fetchStartSeq: 1,
      sseAlerts: new Map([["ALT-NEW", { alert: newerSse, seq: 2 }]]),
      acknowledgedIds: new Map(),
    });

    expect(result.map((a) => a.alertId)).toEqual(["ALT-NEW"]);
  });

  it("does not resurrect an alert that was acknowledged while the GET was in flight", () => {
    const staleAcked = sampleAlert("ALT-OLD", "YELLOW", "2026-12-20T08:55:00Z");
    const stillActive = sampleAlert("ALT-LIVE", "RED", "2026-12-20T09:00:00Z");

    const result = reconcileFetchedAlerts([staleAcked, stillActive], {
      fetchStartSeq: 3,
      sseAlerts: new Map(),
      acknowledgedIds: new Map([["ALT-OLD", 4]]),
    });

    expect(result.map((a) => a.alertId)).toEqual(["ALT-LIVE"]);
  });
});

describe("playAlertTone", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function installMockAudioContext(initialState: AudioContextState = "running") {
    const frequencies: number[] = [];
    const peakGains: number[] = [];
    const waveformTypes: OscillatorType[] = [];
    const resume = vi.fn().mockResolvedValue(undefined);
    const close = vi.fn().mockResolvedValue(undefined);
    const oscillators: Array<{ onended: (() => void) | null }> = [];

    class MockAudioContext {
      state: AudioContextState = initialState;
      currentTime = 1;
      destination = {} as AudioDestinationNode;
      resume = resume;
      close = close;

      createOscillator() {
        const osc = {
          type: "sine" as OscillatorType,
          frequency: {
            setValueAtTime: (freq: number) => {
              frequencies.push(freq);
              waveformTypes.push(osc.type);
            },
          },
          connect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(),
          onended: null as (() => void) | null,
        };
        oscillators.push(osc);
        return osc as unknown as OscillatorNode;
      }

      createGain() {
        return {
          gain: {
            setValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: (value: number) => {
              if (value > 0.01) peakGains.push(value);
            },
          },
          connect: vi.fn(),
        } as unknown as GainNode;
      }
    }

    vi.stubGlobal("window", {
      AudioContext: MockAudioContext,
    });
    return { frequencies, peakGains, waveformTypes, resume, close, oscillators };
  }

  it("plays a 3-pulse triangle hospital chime at louder gain for critical alerts and resumes suspended context", () => {
    const mock = installMockAudioContext("suspended");
    playAlertTone("critical");

    expect(mock.resume).toHaveBeenCalledTimes(1);
    expect(mock.frequencies).toEqual([880, 1046.5, 880]);
    expect(mock.waveformTypes).toEqual(["triangle", "triangle", "triangle"]);
    expect(mock.peakGains).toEqual([0.32, 0.32, 0.32]);

    mock.oscillators[2]?.onended?.();
    expect(mock.close).toHaveBeenCalledTimes(1);
  });

  it("plays a 2-pulse preview chime at moderate gain when toggling sound on", () => {
    const mock = installMockAudioContext("running");
    playAlertTone("preview");

    expect(mock.resume).not.toHaveBeenCalled();
    expect(mock.frequencies).toEqual([880, 1046.5]);
    expect(mock.peakGains).toEqual([0.22, 0.22]);
  });

  it("plays a distinct 2-tone ER arrival chime for emergency queue events", () => {
    const mock = installMockAudioContext("running");
    playAlertTone("emergency");

    expect(mock.frequencies).toEqual([784, 1174.7]);
    expect(mock.waveformTypes).toEqual(["triangle", "triangle"]);
    expect(mock.peakGains).toEqual([0.3, 0.3]);
  });

  it("fails silently when AudioContext is unavailable", () => {
    vi.stubGlobal("window", {});
    expect(() => playAlertTone("critical")).not.toThrow();
  });
});
