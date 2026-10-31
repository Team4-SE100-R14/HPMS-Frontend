/**
 * ==============================================================================
 * Real-Time Telemetry & Emergency Alert Types
 * Aligned with Backend: com.hpms.entity.monitoring
 * ==============================================================================
 */

import type { ISODateTimeString } from "./common";
import type { Department, MedicalStaff } from "./auth";
import type { ClinicalEncounter } from "./consultation";
import type { InpatientRecord } from "./inpatient";

/**
 * Vital signs measurement workflow context.
 */
export type MeasurementContext = "TRIAGE" | "INPATIENT";

/**
 * AVPU neurological consciousness assessment scale:
 * - A: Alert
 * - V: Voice (Responsive to Voice)
 * - P: Pain (Responsive to Pain)
 * - U: Unresponsive
 */
export type ConsciousnessLevel = "A" | "V" | "P" | "U";

/**
 * Emergency alert triage severity classification.
 */
export type AlertSeverity = "RED" | "ORANGE" | "YELLOW" | "BLUE" | "GREEN";

/**
 * Emergency alert processing status.
 */
export type AlertProcessingStatus = "TRIGGERED" | "ACKNOWLEDGED" | "RESOLVED";

/**
 * Threshold breach severity level.
 */
export type AlertThresholdLevel = "RED" | "ORANGE" | "YELLOW";

/**
 * Vital signs telemetry measurement record.
 * Matches backend `com.hpms.entity.monitoring.VitalSignsRecord`.
 */
export interface VitalSignsRecord {
  vitalsId: string;
  inpatientId?: string | null;
  inpatientRecord?: InpatientRecord | null;
  encounterId?: string | null;
  encounter?: ClinicalEncounter | null;
  measurementContext: MeasurementContext;
  recordedDateTime: ISODateTimeString;
  pulseRate?: number | null; // bpm (0-300)
  temperature?: number | null; // Celsius (30.0-45.0)
  systolicBp?: number | null; // mmHg (40-300)
  diastolicBp?: number | null; // mmHg (20-200)
  respiratoryRate?: number | null; // breaths/min (0-80)
  spo2?: number | null; // % (0-100)
  consciousnessLevel: ConsciousnessLevel;
  supplementalOxygen: boolean;
  recordedBy?: MedicalStaff | null;
  completenessStatus?: string | null;
  vitalsCode?: string | null;
  createdAt: ISODateTimeString;
}

/**
 * Medical alert parameter breach detail.
 * Matches backend `com.hpms.entity.monitoring.MedicalAlertParameter`.
 */
export interface MedicalAlertParameter {
  alertParamId: string;
  alertId: string;
  parameterName: string;
  measuredValue: string;
  thresholdLevel: AlertThresholdLevel;
  createdAt: ISODateTimeString;
}

/**
 * Critical physiological emergency alert incident.
 * Matches backend `com.hpms.entity.monitoring.MedicalAlert`.
 */
export interface MedicalAlert {
  alertId: string;
  vitalsId: string;
  vitalsRecord?: VitalSignsRecord | null;
  detectedTime: ISODateTimeString;
  severity: AlertSeverity;
  violatingParameters?: string | null;
  patientLocation?: string | null;
  notificationChannel: string;
  processingStatus: AlertProcessingStatus;
  handledByStaffId?: string | null;
  handledByStaff?: MedicalStaff | null;
  acknowledgedAt?: ISODateTimeString | null;
  inpatientId?: string | null;
  inpatientRecord?: InpatientRecord | null;
  departmentCode?: string | null;
  department?: Department | null;
  alertCode?: string | null;
  resolvedAt?: ISODateTimeString | null;
  parameters?: MedicalAlertParameter[];
  createdAt: ISODateTimeString;
  updatedAt: ISODateTimeString;
}

// ==============================================================================
// Monitoring Payloads & DTOs
// ==============================================================================

export interface CreateVitalSignsPayload {
  measurementContext: MeasurementContext;
  inpatientId?: string;
  encounterId?: string;
  pulseRate?: number;
  temperature?: number;
  systolicBp?: number;
  diastolicBp?: number;
  respiratoryRate?: number;
  spo2?: number;
  consciousnessLevel: ConsciousnessLevel;
  supplementalOxygen?: boolean;
}

export interface AcknowledgeAlertPayload {
  alertId: string;
}

export interface ResolveAlertPayload {
  alertId: string;
  resolutionNote?: string;
}

