# AGENTS.md

## WHY

This repository is the frontend for the **Hospital & Patient Management System (HPMS)** — a specialized healthcare application designed to manage hospital workflows, patient care, and the centralized digital health booklet (**"Sổ sức khỏe điện tử"**).

The system serves healthcare professionals (doctors, nurses, specialists, hospital administrators) and patients by providing real-time, secure, and reliable access to longitudinal health data (*dữ liệu sức khỏe theo thời gian*).

### Core Goals:
- **Centralized Health Booklet ("Sổ sức khỏe")**: Continuous tracking of patient medical history, allergies, vital signs, immunization/vaccination records, laboratory results, and prescriptions across hospital visits.
- **Clinical Efficiency**: Fast, legible, and intuitive workflows for clinicians during consultations, ward rounds, and emergency intake.
- **Data Integrity & Confidentiality**: Strict handling of Sensitive Personal Health Information (PHI/PII) with full auditability (*khả năng truy vết kiểm toán*).

---

## Tech Stack

- **Package Manager**: `pnpm` (v10+, strictly required for performance and dependency isolation).
- **Runtime & UI**: React 19 with TypeScript for type safety and deterministic contracts.
- **Build Tool**: Vite (configured with `@` path alias to `./src`).
- **Styling**: Tailwind CSS v4 using `@tailwindcss/vite`.
- **Routing**: React Router v7 (`react-router-dom`) with client-side SPA routing.
- **Deployment**: Nginx with `nginx.conf.template` supporting SPA fallback and dynamic environment substitution.

---

## WHAT

AI agents and human developers building features in this repository should focus on:
1. **Health Booklet Modules ("Sổ sức khỏe điện tử")**:
   - **Patient Summary & Dossier**: Demographics, blood type, emergency contacts, primary physician.
   - **Vital Signs Tracking (*Chỉ số sinh tồn*)**: Heart rate, blood pressure, SpO2, temperature, BMI trends over time.
   - **Medical History & Consultations (*Lịch sử khám bệnh*)**: Diagnostic notes, ICD codes, clinical impressions.
   - **Allergies & Contraindications (*Dị ứng & Chống chỉ định*)**: High-priority alert displays across all clinical views.
   - **Prescriptions & Medication Schedule (*Đơn thuốc & Lịch uống thuốc*)**: Dosage, frequency, active ingredients, instructions.
   - **Lab & Imaging Results (*Kết quả cận lâm sàng & Chẩn đoán hình ảnh*)**: Reports, reference ranges, abnormal flag indicators.
2. **Hospital Operations**:
   - Department workflows, appointment scheduling, queue management, and patient admission/discharge.

---

## HOW

### 1. Architectural Guidelines & Source Layout
Follow the directory structure defined below:

- `src/pages/`: Screen-level components (e.g., `PatientDossierPage`, `HealthBookletPage`, `ConsultationPage`, `DashboardPage`).
- `src/components/`: Modular, reusable UI components:
  - `components/ui/`: Base design system primitives (buttons, badges, modals, input fields).
  - `components/health/`: Domain-specific components (e.g., `VitalCard`, `AllergyBanner`, `PrescriptionTable`, `HealthBookletView`).
  - `components/layout/`: Common structural components (`AppLayout`, `Navbar`, `Sidebar`).
- `src/router/`: Route definitions and navigation guards (`router/index.tsx`).
- `src/services/`: API interaction layer, HTTP client calls, and data mapping.
- `src/types/`: Domain TypeScript declarations (`patient.ts`, `healthBooklet.ts`, `prescription.ts`, `vitals.ts`).
- `src/hooks/`: Custom React hooks for business logic and data fetching (`useHealthBooklet`, `usePatient`).
- `src/contexts/`: Shared React context providers (auth, patient session).
- `src/utils/`: Pure utilities (vital sign validators, date/time formatters, medical unit converters).

### 2. Clinical UI & Healthcare Design Principles
- **Clarity over Flashiness**: Medical interfaces require high legibility, clear typography, and immediate visual hierarchy (*phân cấp thị giác rõ ràng*).
- **Critical Alerts Visibility**: Abnormal vitals, severe drug interactions, and patient allergies must be surfaced with unambiguous, high-contrast visual cues (warning banners, danger badges).
- **Defensive Error Handling**: Health data displays must distinguish explicitly between "Value is zero", "Not recorded", and "Normal". Never display ambiguous default states for medical metrics.
- **Accessibility & Contrast**: Maintain WCAG AA compliance so screens are legible under diverse hospital lighting conditions.

### 3. Patient Privacy & Security Constraints
- **No Mock PII/PHI in Commits**: Never commit real patient names, citizen identification numbers (CCCD/CMND), phone numbers, or actual diagnostic histories.
- **No Sensitive Logs**: Never log patient medical records or authorization tokens to the browser console.
- **Role-Based Guards**: Clinical actions (prescribing, modifying records) must be guarded based on user roles (Doctor, Nurse, Admin, Patient).

### 4. Git Workflow, Commits, and PRs
- **Branch Hierarchy**:
  - `main`: Production-ready branch.
  - `staging`: Pre-production team integration branch (*nhánh tích hợp tiền sản xuất*). All feature PRs target `staging`.
  - `features/<task-id>` or `fixes/<task-id>`: Work branches branched off `staging`. (There is NO `dev` branch).
- **Commit Format (Scope-based)**:
  - Format: `<type>(<scope>): <short description in imperative mood>`
  - Commits MUST use `<scope>`, not task-id (e.g., `feat(health-booklet): add vital signs timeline component`, `fix(auth): handle token expiration gracefully`).
- **Pull Request Convention (Task-ID based)**:
  - Format: `<type>(<TASK-ID>): <short description>` (e.g., `feat(TASK-204): integrate patient health booklet view`).
  - PRs must target `staging`.

### 5. Verification Commands
Before completing any task, agents must run and verify:
```bash
# Verify code formatting and lint rules
pnpm lint

# Verify TypeScript types and production build
pnpm build
```

---

## Progressive Disclosure

Read further documentation in `agent-docs/` only when relevant to your current subtask:
- `agent-docs/code_conventions.md`: Coding style, typing rules, naming patterns, and component structure.
- `agent-docs/testing.md`: Testing guidelines, runner configuration, and assertions for clinical components.
