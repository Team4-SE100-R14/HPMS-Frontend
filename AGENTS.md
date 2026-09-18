# AGENTS.md

## WHY

This repository is the frontend web application for the **Hospital & Patient Management System (HPMS)** — a specialized clinical healthcare platform (*phần mềm chuyên môn y tế*).

> **Core Mission Statement:**  
> *"HPMS là phần mềm chuyên môn y tế tập trung vào việc số hóa và tự động hóa toàn bộ quy trình quản lý hồ sơ sức khỏe, khám chữa bệnh, theo dõi sinh hiệu thời gian thực và phát cảnh báo y tế khẩn cấp. Bệnh nhân được hỗ trợ qua Web để đặt lịch khám, tra cứu kết quả và quản lý sổ sức khỏe cá nhân."*  
> *(HPMS focuses on digitizing and automating the complete lifecycle of health records management, medical examinations and treatments, real-time vital signs monitoring, and emergency medical alerting, while empowering patients via a web portal to book appointments, look up results, and manage their personal health booklet).*

### Core Goals:
- **Digital Health Records & Workflow Automation (*Số hóa & Tự động hóa hồ sơ sức khỏe*)**: Streamlined digital workflows replacing paper records across all clinical departments, consultations, and treatment encounters.
- **Real-Time Vital Signs Telemetry & Emergency Alerting (*Theo dõi sinh hiệu thời gian thực & Cảnh báo khẩn cấp*)**: High-visibility dashboards that continuously track patient physiological metrics and instantly trigger unambiguous visual emergency alerts for life-threatening threshold violations or acute drug contraindications.
- **Patient Self-Service Web Portal (*Cổng thông tin bệnh nhân qua Web*)**: An intuitive, accessible web interface for patients to book outpatient appointments, securely inspect laboratory/imaging results, and manage their longitudinal personal health booklet (**"Sổ sức khỏe cá nhân"**).
- **Clinical Efficiency & High Legibility**: Low-latency, legible, and distraction-free user experience tailored for clinicians during ward rounds, urgent triage, and outpatient consultations.
- **Data Integrity, Privacy & Compliance (HIPAA / PHI / PII)**: Role-based access control (RBAC), strict sanitization of sensitive medical records, and zero credential or health data leaks in client-side logs.

---

## Tech Stack

- **Package Manager**: `pnpm` (v10+, strictly enforced for speed and deterministic dependency isolation).
- **Runtime & UI**: React 19 with TypeScript for rigorous type safety and predictable component contracts.
- **Build Tool**: Vite (configured with `@` path alias mapped to `./src`).
- **Styling**: Tailwind CSS v4 using the official `@tailwindcss/vite` plugin.
- **Routing**: React Router v7 (`react-router-dom`) with client-side SPA routing and role guards.
- **Deployment**: Nginx with `nginx.conf.template` supporting SPA client routing fallback and dynamic environment substitution.

---

## WHAT

AI agents and developers working in this frontend repository should focus on:

### 1. Clinical Examination & Treatment Modules (*Khám chữa bệnh & Lâm sàng*)
- **Clinical Encounter & Consultation (*Lịch sử khám & Điều trị*)**:
  - Outpatient and inpatient consultation interfaces, doctor notes, ICD-10 diagnostic coding, clinical impressions, and treatment plans.
- **Real-Time Vital Signs Monitoring (*Theo dõi sinh hiệu thời gian thực*)**:
  - Live charts and metric cards for heart rate (nhịp tim), blood pressure (huyết áp), SpO2 (độ bão hòa oxy trong máu), body temperature (nhiệt độ cơ thể), and respiratory rate (nhịp thở).
- **Emergency Medical Alert System (*Phát cảnh báo y tế khẩn cấp*)**:
  - Unambiguous, high-contrast alert banners and modal prompts for critical physiological crises (e.g., severe bradycardia/tachycardia, hypertensive crisis, hypoxia) and severe allergy or drug contraindications.
- **Prescriptions & Pharmacy (*Kê đơn & Dược phẩm*)**:
  - Medication ordering with dosage, frequency, route of administration, and automated allergy warning indicators.

### 2. Patient Web Portal Modules (*Cổng bệnh nhân qua Web*)
- **Online Appointment Booking (*Đặt lịch khám trực tuyến*)**:
  - Department and specialist selection, interactive doctor schedule and time-slot selector, booking confirmation, and appointment status management.
- **Examination & Lab Results Lookup (*Tra cứu kết quả khám & Cận lâm sàng*)**:
  - Secure patient access to laboratory test panels (hematology, biochemistry, urinalysis), reference ranges with abnormal flags, and imaging reports.
- **Personal Health Booklet Management (*Quản lý sổ sức khỏe cá nhân*)**:
  - Longitudinal health booklet view (*sổ sức khỏe theo thời gian*), vaccination history, documented allergies, past medical conditions, and emergency contact details.

### 3. Hospital Administration & Patient Flow
- **Queue & Admission Management**: Outpatient queue status, triage priority display, bed allocation, and discharge coordination.

---

## HOW

### 1. Architectural Guidelines & Source Layout
Organize the source code cleanly under `src/`:

- `src/pages/`: Page-level components organized by domain:
  - `pages/clinical/`: `ConsultationPage`, `VitalSignsPage`, `EmergencyAlertsPage`, `PrescriptionPage`.
  - `pages/patient/`: `AppointmentBookingPage`, `ResultsLookupPage`, `HealthBookletPage`.
  - `pages/auth/` & `pages/dashboard/`: Authentication and role-tailored dashboards.
- `src/components/`: Modular, reusable UI components:
  - `components/ui/`: Core design system primitives (buttons, modals, input fields, badges, tables).
  - `components/health/`: Healthcare components (`VitalCard`, `AlertBanner`, `AllergyBadge`, `LabResultRow`, `PrescriptionTable`).
  - `components/patient/`: Patient portal components (`AppointmentSlotPicker`, `HealthBookletSummary`).
  - `components/layout/`: Common layouts (`AppLayout`, `Navbar`, `Sidebar`, `RoleGuardedRoute`).
- `src/router/`: Route configuration, navigation trees, and role-based route guards (`router/index.tsx`).
- `src/services/`: API client modules, HTTP endpoints, error mappers, and response contracts.
- `src/types/`: TypeScript type declarations (`patient.ts`, `clinical.ts`, `vitals.ts`, `appointment.ts`, `healthBooklet.ts`).
- `src/hooks/`: Custom React hooks for business logic and data lifecycle (`useVitals`, `useAppointments`, `useHealthBooklet`).
- `src/contexts/`: Shared React contexts (authentication, active patient session, emergency alert stream).
- `src/utils/`: Pure utilities (vital sign validators, unit converters, date/time formatters).

### 2. Clinical UI & Healthcare Design Principles
- **Clarity over Flashiness**: Medical workflows demand high contrast, legible typography, and strict visual hierarchy (*phân cấp thị giác rõ ràng*).
- **Critical Alerts Visibility**: Severe vital sign anomalies and drug conflicts must use immediate, high-priority visual cues (red/amber warning banners, badges) that cannot be overlooked by medical personnel.
- **Unambiguous Metric States**: Always distinguish between "Value is zero", "Not recorded", and "Normal range". Never render ambiguous default placeholders for medical data.
- **Accessibility & Contrast**: Adhere to WCAG AA contrast standards so interfaces remain clear under diverse clinic and emergency lighting conditions.

### 3. Patient Privacy & Security Constraints
- **Zero Real PHI/PII in Commits**: Never commit real patient names, citizen identification numbers (CCCD/CMND), phone numbers, or genuine medical records. Use realistic synthetic data.
- **Zero Sensitive Data in Client Logs**: Never print patient medical records, lab findings, or JWT authorization tokens to the browser console.
- **Role-Based Guards**: Strictly enforce user roles (Doctor, Nurse, Pharmacist, Hospital Admin, Patient) before exposing clinical actions or patient-specific records.

### 4. Git Workflow, Commits, and PRs
- **Branch Hierarchy**:
  - `main`: Production-ready branch. Direct commits are forbidden.
  - `staging`: Pre-production team integration branch (*nhánh tích hợp tiền sản xuất*). All feature PRs target `staging`.
  - `features/<task-id>` or `fixes/<task-id>`: Work branches created from `staging`. (There is NO `dev` branch).
- **Commit Format (Scope-based)**:
  - Format: `<type>(<scope>): <short description in imperative mood>`
  - Commits MUST use `<scope>`, not task-id (e.g., `feat(vitals): add real-time telemetry card`, `fix(booking): prevent duplicate appointment slot selection`).
- **Pull Request Convention (Task-ID based)**:
  - Format: `<type>(<TASK-ID>): <short description>` (e.g., `feat(TASK-204): integrate patient online appointment booking`).
  - PRs must target `staging`.

### 5. Verification Commands
Before completing any task, agents must run and verify:
```bash
# Verify code formatting and lint rules
pnpm lint

# Verify TypeScript compilation and production build
pnpm build
```

---

## Progressive Disclosure

Read further documentation in `agent-docs/` only when relevant to your current subtask:
- `agent-docs/code_conventions.md`: Coding style, typing rules, naming patterns, and component structure.
- `agent-docs/testing.md`: Testing guidelines, runner configuration, and assertions for clinical components.
