/**
 * ==============================================================================
 * Real-Time Telemetry & Emergency Alert Types
 * Aligned with Backend: com.hpms.entity.monitoring
 * ==============================================================================
 */

import type { ISODateTimeString } from "./common";
import type { Department, MedicalStaff } from "./auth";
import type { ClinicalEncounter } from "./consultation";
import type { BedCardResponse, InpatientRecord } from "./inpatient";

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

// ==============================================================================
// Real Monitoring & SSE Contracts (/api/v1/monitoring/**)
// ==============================================================================

export type VitalParameterName =
  | "PULSE_RATE"
  | "TEMPERATURE"
  | "SYSTOLIC_BP"
  | "DIASTOLIC_BP"
  | "RESPIRATORY_RATE"
  | "SPO2";

export type VitalLevelName = "NORMAL" | "YELLOW" | "RED" | "MISSING";

export type VitalCompletenessStatus = "COMPLETE" | "INCOMPLETE_VITAL_SIGNS";

export type MedicalAlertSeverity = "RED" | "YELLOW";

export type MedicalAlertStatus = "TRIGGERED" | "ACKNOWLEDGED" | "RESOLVED";

export interface AdmittedPatientResponse {
  inpatientId: string;
  patientCode: string;
  patientFullName: string;
  departmentCode: string;
  roomNumber: string | null;
  bedId: string | null;
  admittedAt: ISODateTimeString;
  latestMeasuredAt?: ISODateTimeString | null;
  latestReadings?: AlertParameterResponse[];
}

export interface ParameterLimitResponse {
  parameter: VitalParameterName;
  unit: string;
  min: number | string;
  max: number | string;
}

export interface VitalSignsResponse {
  vitalsId: string;
  vitalsCode: string;
  inpatientId: string;
  measuredAt: ISODateTimeString;
  recordedAt: ISODateTimeString;
  recordedByStaffId: string;
  pulseRate: number | null;
  temperature: number | null;
  systolicBp: number | null;
  diastolicBp: number | null;
  respiratoryRate: number | null;
  spo2: number | null;
  consciousnessLevel: ConsciousnessLevel | null;
  supplementalOxygen: boolean | null;
  completeness: VitalCompletenessStatus;
  missingParameters: VitalParameterName[];
  voided: boolean;
  voidedAt: ISODateTimeString | null;
  voidedByStaffId: string | null;
  voidReason: string | null;
}

export interface InpatientVitalsContextResponse {
  inpatientId: string;
  patientCode: string;
  patientFullName: string;
  departmentCode: string;
  roomNumber: string | null;
  bedId: string | null;
  admittedAt: ISODateTimeString;
  limits: ParameterLimitResponse[];
  latestVitals: VitalSignsResponse | null;
  latestReadings?: AlertParameterResponse[];
}

export interface RecordVitalsRequest {
  inpatientId: string;
  measuredAt: ISODateTimeString;
  pulseRate?: number | null;
  temperature?: number | null;
  systolicBp?: number | null;
  diastolicBp?: number | null;
  respiratoryRate?: number | null;
  spo2?: number | null;
  consciousnessLevel?: ConsciousnessLevel | null;
  supplementalOxygen?: boolean | null;
}

export interface VoidVitalsRequest {
  reason: string;
}

export interface AlertParameterResponse {
  parameter: VitalParameterName;
  value: number | null;
  level: VitalLevelName;
}

export interface MedicalAlertResponse {
  alertId: string;
  alertCode: string;
  severity: MedicalAlertSeverity;
  status: MedicalAlertStatus;
  vitalsId: string;
  inpatientId: string;
  patientCode: string;
  patientName: string;
  department: string;
  location: string;
  detectedAt: ISODateTimeString;
  eventSequence: number | null;
  acknowledgedAt: ISODateTimeString | null;
  acknowledgedByStaffId: string | null;
  parameters: AlertParameterResponse[];
  sourceVoided: boolean;
}

export interface ClinicalAlertEvent {
  sequence: number;
  alertId: string;
  alertCode: string;
  severity: MedicalAlertSeverity;
  vitalsId: string;
  inpatientId: string;
  patientCode: string;
  patientName: string;
  department: string;
  room: string;
  bed: string;
  location: string;
  detectedAt: ISODateTimeString;
  raisesPriority: boolean;
  parameters: AlertParameterResponse[];
}

export interface AlertAcknowledgedEvent {
  alertId: string;
  alertCode: string;
  department: string;
  acknowledgedAt: ISODateTimeString;
  acknowledgedByStaffId: string;
}

export interface VitalsUpdatedEvent {
  vitalsId: string;
  inpatientId: string;
  department: string;
  room: string;
  bed: string;
  measuredAt: ISODateTimeString;
  readings: AlertParameterResponse[];
  suppressed: VitalParameterName[];
}

export interface VitalsVoidedEvent {
  vitalsId: string;
  inpatientId: string;
  department: string;
  room: string;
  bed: string;
  voidedAt: ISODateTimeString;
  alertIds: string[];
  current: {
    vitalsId: string;
    measuredAt: ISODateTimeString;
    readings: AlertParameterResponse[];
  } | null;
}

export interface BedUpdatedEvent {
  department: string;
  card: BedCardResponse;
}

export interface AlertResyncEvent {
  reason: string;
}

export type MonitoringStreamEvent =
  | { type: "CLINICAL_ALERT"; id?: string; payload: ClinicalAlertEvent }
  | { type: "ALERT_ACKNOWLEDGED"; id?: string; payload: AlertAcknowledgedEvent }
  | { type: "VITALS_UPDATED"; id?: string; payload: VitalsUpdatedEvent }
  | { type: "VITALS_VOIDED"; id?: string; payload: VitalsVoidedEvent }
  | { type: "BED_UPDATED"; id?: string; payload: BedUpdatedEvent }
  | { type: "RESYNC"; id?: string; payload: AlertResyncEvent };

