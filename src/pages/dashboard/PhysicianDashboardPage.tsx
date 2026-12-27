import { useCallback, useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import type { AuthUser } from "@/components/layout/TopNav"
import { useAuth } from "@/hooks/useAuth"
import { playAlertTone } from "@/hooks/useWardMonitoring"
import { PATHS } from "@/router/paths"
import ClinicalExamPage from "@/components/doctor/ClinicalExamPage"
import PatientQueue from "@/components/doctor/PatientQueue"
import UnifiedInpatientWorkspace, {
  type UnifiedWorkspaceTab,
} from "@/components/inpatient/UnifiedInpatientWorkspace"
import type { WardWorkspaceStatus } from "@/components/inpatient/inpatientVitals"
import EmergencyArrivalBanner from "@/components/intake/EmergencyArrivalBanner"
import PrescriptionWorkspace from "@/components/prescription/PrescriptionWorkspace"
import ReportsPage from "@/components/reports/ReportsPage"
import { TopNav } from "@/components/layout/TopNav"
import Button from "@/components/ui/Button"
import {
  Activity,
  Bed,
  Bell,
  FileText,
  Stethoscope,
  Volume2,
} from "@/components/ui/Icon"
import Modal from "@/components/ui/Modal"

type Workspace = "clinical" | "prescription" | "inpatient" | "reports"
type NavigationIntent = {
  workspace: Workspace
  examOpen?: boolean
  inpatientTab?: UnifiedWorkspaceTab
}

const NAV_ITEMS = [
  {
    id: "clinical" as const,
    label: "Khám và chẩn đoán",
    icon: Stethoscope,
  },
  {
    id: "prescription" as const,
    label: "Kê đơn thuốc",
    icon: FileText,
  },
  {
    id: "inpatient" as const,
    label: "Điều trị & giường bệnh",
    icon: Bed,
  },
  {
    id: "reports" as const,
    label: "Báo cáo lâm sàng",
    icon: Activity,
  },
]

export default function PhysicianDashboardPage({
  user: userProp,
}: {
  user?: AuthUser
} = {}) {
  const navigate = useNavigate()
  const { user: sessionUser, logout } = useAuth()
  const user: AuthUser | null =
    userProp ??
    (sessionUser && sessionUser.role === "physician" ? sessionUser : null)

  const onLogout = async () => {
    try {
      await logout()
      navigate(PATHS.AUTH.INTERNAL_LOGIN, { replace: true })
    } catch {
      // AuthProvider displays the error toast when server logout confirmation fails.
    }
  }

  const [activeEncounterId, setActiveEncounterId] = useState<string | null>(
    null,
  )
  const [workspace, setWorkspace] = useState<Workspace>("clinical")
  const [examOpen, setExamOpen] = useState(false)
  const [inpatientTab, setInpatientTab] = useState<UnifiedWorkspaceTab>("vitals")
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [clinicalDirty, setClinicalDirty] = useState(false)
  const [prescriptionDirty, setPrescriptionDirty] = useState(false)
  const [queueRefreshTrigger, setQueueRefreshTrigger] = useState(0)
  const [prescriptionRefreshTrigger, setPrescriptionRefreshTrigger] = useState(0)
  const [savingBeforeNavigation, setSavingBeforeNavigation] = useState(false)
  const clinicalSaveHandlerRef = useRef<(() => Promise<boolean>) | null>(null)
  const prescriptionSaveHandlerRef = useRef<(() => Promise<boolean>) | null>(
    null,
  )
  const [clinicalDiscardRequest, setClinicalDiscardRequest] = useState(0)
  const [prescriptionDiscardRequest, setPrescriptionDiscardRequest] =
    useState(0)
  const [pendingNavigation, setPendingNavigation] =
    useState<NavigationIntent | null>(null)
  const [wardStatus, setWardStatus] = useState<WardWorkspaceStatus>({
    connectionLabel: "Đang kết nối...",
    connectionProblem: false,
    unread: 0,
    bellShake: false,
  })

  const updateWardStatus = useCallback((status: WardWorkspaceStatus) => {
    setWardStatus(status)
  }, [])

  const registerClinicalSaveDraft = useCallback(
    (handler: (() => Promise<boolean>) | null) => {
      clinicalSaveHandlerRef.current = handler
    },
    [],
  )

  const registerPrescriptionSaveDraft = useCallback(
    (handler: (() => Promise<boolean>) | null) => {
      prescriptionSaveHandlerRef.current = handler
    },
    [],
  )

  const applyNavigation = (intent: NavigationIntent) => {
    const nextExamOpen =
      typeof intent.examOpen === "boolean" ? intent.examOpen : examOpen
    if (
      intent.workspace === "clinical" &&
      !nextExamOpen &&
      (workspace !== "clinical" || examOpen)
    ) {
      setQueueRefreshTrigger((n) => n + 1)
    }
    if (intent.workspace === "prescription" && workspace !== "prescription") {
      setPrescriptionRefreshTrigger((n) => n + 1)
    }
    setWorkspace(intent.workspace)
    if (typeof intent.examOpen === "boolean") setExamOpen(intent.examOpen)
    if (intent.inpatientTab) setInpatientTab(intent.inpatientTab)
  }

  const requestNavigation = (intent: NavigationIntent) => {
    const leavingClinicalDraft =
      workspace === "clinical" &&
      examOpen &&
      clinicalDirty &&
      (intent.workspace !== "clinical" || intent.examOpen === false)
    const leavingPrescriptionDraft =
      workspace === "prescription" &&
      prescriptionDirty &&
      intent.workspace !== "prescription"
    if (leavingClinicalDraft || leavingPrescriptionDraft) {
      setPendingNavigation(intent)
      return
    }
    applyNavigation(intent)
  }

  const openWorkspace = (
    next: Workspace,
    nextInpatientTab?: UnifiedWorkspaceTab,
  ) => {
    requestNavigation({
      workspace: next,
      inpatientTab: nextInpatientTab,
    })
  }

  const continuePendingNavigation = async (save: boolean) => {
    if (!pendingNavigation || savingBeforeNavigation) return
    const target = pendingNavigation

    if (workspace === "clinical" && examOpen && clinicalDirty) {
      if (save) {
        const saveHandler = clinicalSaveHandlerRef.current
        if (saveHandler) {
          setSavingBeforeNavigation(true)
          let savedOk = false
          try {
            savedOk = await saveHandler()
          } finally {
            setSavingBeforeNavigation(false)
          }
          if (!savedOk) {
            setPendingNavigation(null)
            return
          }
        }
      } else {
        setClinicalDiscardRequest((request) => request + 1)
      }
    }
    if (workspace === "prescription" && prescriptionDirty) {
      if (save) {
        const saveHandler = prescriptionSaveHandlerRef.current
        if (saveHandler) {
          setSavingBeforeNavigation(true)
          let savedOk = false
          try {
            savedOk = await saveHandler()
          } finally {
            setSavingBeforeNavigation(false)
          }
          if (!savedOk) {
            setPendingNavigation(null)
            return
          }
        }
      } else {
        setPrescriptionDiscardRequest((request) => request + 1)
      }
    }
    applyNavigation(target)
    setPendingNavigation(null)
  }

  const navigation = (
    <nav className="space-y-1" aria-label="Chức năng Bác sĩ">
      {NAV_ITEMS.map((item) => {
        const active = workspace === item.id
        return (
          <Button
            key={item.id}
            variant="ghost"
            onClick={() => openWorkspace(item.id)}
            className={`flex w-full items-center justify-start gap-3 text-left ${
              active ? "bg-brand-surface text-brand-deep" : ""
            }`}
            aria-current={active ? "page" : undefined}
          >
            <item.icon aria-hidden="true" className="h-5 w-5 shrink-0" />
            <span className="min-w-0 flex-1">{item.label}</span>
            {item.id === "inpatient" && wardStatus.unread > 0 && (
              <span className="rounded-full bg-critical px-2 py-0.5 text-xs text-surface">
                {wardStatus.unread}
              </span>
            )}
          </Button>
        )
      })}
    </nav>
  )

  if (!user) return null

  return (
    <div className="min-h-screen bg-canvas text-text-primary">
      <TopNav
        user={user}
        onLogout={onLogout}
        title="Bác sĩ"
        actions={
          <div className="ml-auto hidden items-center gap-2 xl:flex">
            <span
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${
                wardStatus.connectionProblem
                  ? "border-warning/30 bg-warning-bg text-warning"
                  : "border-normal/20 bg-normal-bg text-normal"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  wardStatus.connectionProblem
                    ? "bg-warning"
                    : "animate-pulse bg-normal"
                }`}
              />
              {wardStatus.connectionLabel}
            </span>
            <Button
              variant="ghost"
              className="flex items-center gap-2 border border-border-subtle px-3 py-1.5"
              onClick={() => {
                const next = !soundEnabled
                setSoundEnabled(next)
                if (next) {
                  playAlertTone("preview")
                }
              }}
            >
              <span className={wardStatus.bellShake ? "animate-bell" : ""}>
                {soundEnabled ? (
                  <Volume2 aria-hidden="true" className="h-4 w-4" />
                ) : (
                  <Bell aria-hidden="true" className="h-4 w-4" />
                )}
              </span>
              Âm báo: {soundEnabled ? "Bật" : "Tắt"}
            </Button>
            <button
              type="button"
              onClick={() => openWorkspace("inpatient", "alerts")}
              className="cursor-pointer rounded-full border border-border-subtle bg-subsurface px-3 py-1.5 text-xs font-semibold text-text-secondary transition-colors hover:border-brand-primary hover:bg-brand-surface hover:text-brand-deep"
            >
              Cảnh báo chưa xác nhận: {wardStatus.unread}
            </button>
          </div>
        }
      />

      <EmergencyArrivalBanner user={user} soundEnabled={soundEnabled} />

      <div className="flex min-h-[calc(100vh-3.5rem)] print:block print:min-h-0">
        <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-60 shrink-0 self-start overflow-y-auto border-r border-border-subtle bg-surface p-4 lg:block print:hidden">
          <div className="mb-5 rounded-lg bg-brand-surface p-3">
            <div className="text-xs font-semibold text-brand-deep">
              Khoa phụ trách
            </div>
            <div className="mt-1 text-sm font-semibold text-text-primary">
              {user.department || "Phòng khám Ngoại trú"}
            </div>
          </div>
          {navigation}
        </aside>

        <div className="min-w-0 flex-1">
          <div className="border-b border-border-subtle bg-surface p-3 lg:hidden print:hidden">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {NAV_ITEMS.map((item) => {
                const active = workspace === item.id
                return (
                  <Button
                    key={item.id}
                    variant="ghost"
                    className={`flex items-center justify-center gap-2 px-2 text-xs ${
                      active ? "bg-brand-surface text-brand-deep" : ""
                    }`}
                    onClick={() => openWorkspace(item.id)}
                  >
                    <item.icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                    {item.id === "inpatient" && wardStatus.unread > 0 && (
                      <span className="rounded-full bg-critical px-1.5 py-0.5 text-xs text-surface">
                        {wardStatus.unread}
                      </span>
                    )}
                  </Button>
                )
              })}
            </div>
          </div>

          <div className={workspace === "clinical" ? "block" : "hidden"}>
            <div className={examOpen ? "hidden" : "block"}>
              <PatientQueue
                user={user}
                onLogout={onLogout}
                embedded
                refreshTrigger={queueRefreshTrigger}
                onOpenExam={(nextEncounterId) => {
                  setActiveEncounterId(nextEncounterId)
                  setExamOpen(true)
                }}
                onOpenPrescription={() =>
                  requestNavigation({ workspace: "prescription" })
                }
              />
            </div>
            <div className={examOpen ? "block" : "hidden"}>
              <ClinicalExamPage
                key={`${activeEncounterId ?? "no-encounter"}-${clinicalDiscardRequest}`}
                user={user}
                onLogout={onLogout}
                embedded
                encounterId={activeEncounterId}
                onDirtyChange={setClinicalDirty}
                onRegisterSaveDraft={registerClinicalSaveDraft}
                onBackToQueue={() =>
                  requestNavigation({
                    workspace: "clinical",
                    examOpen: false,
                  })
                }
                onSignedOff={() => {
                  setClinicalDirty(false)
                  applyNavigation({
                    workspace: "clinical",
                    examOpen: false,
                  })
                }}
                onOpenPrescription={() =>
                  requestNavigation({ workspace: "prescription" })
                }
              />
            </div>
          </div>

          <div className={workspace === "prescription" ? "block" : "hidden"}>
            <PrescriptionWorkspace
              key={`${activeEncounterId ?? "no-encounter"}-${prescriptionDiscardRequest}`}
              user={user}
              onLogout={onLogout}
              embedded
              encounterId={activeEncounterId}
              refreshTrigger={prescriptionRefreshTrigger}
              onDirtyChange={setPrescriptionDirty}
              onRegisterSaveDraft={registerPrescriptionSaveDraft}
              onSelectEncounter={(nextEncounterId) => {
                setActiveEncounterId(nextEncounterId)
              }}
              onOpenExam={() => {
                requestNavigation({
                  workspace: "clinical",
                  examOpen: true,
                })
              }}
              onBackToQueue={() => {
                requestNavigation({
                  workspace: "clinical",
                  examOpen: false,
                })
              }}
            />
          </div>

          <div className={workspace === "inpatient" ? "block" : "hidden"}>
            <UnifiedInpatientWorkspace
              user={user}
              activeTab={inpatientTab}
              onTabChange={setInpatientTab}
              onRevealWorkspace={() => openWorkspace("inpatient", "vitals")}
              soundEnabled={soundEnabled}
              onStatusChange={updateWardStatus}
            />
          </div>

          {workspace === "reports" && (
            <div className="p-4 sm:p-6">
              <ReportsPage user={user} />
            </div>
          )}
        </div>
      </div>

      {pendingNavigation && (
        <Modal
          titleId="doctor-draft-navigation-title"
          descriptionId="doctor-draft-navigation-description"
          dismissible={false}
          onClose={() => setPendingNavigation(null)}
        >
          <div className="border-b border-border-subtle px-6 py-5">
            <div
              id="doctor-draft-navigation-title"
              className="font-display text-xl font-semibold text-text-primary"
            >
              Lưu bản nháp trước khi rời trang?
            </div>
            <div
              id="doctor-draft-navigation-description"
              className="mt-2 text-sm leading-relaxed text-text-muted"
            >
              Bạn đang có thông tin chưa được lưu. Hãy lưu bản nháp để tiếp tục
              làm việc sau hoặc bỏ các thay đổi vừa nhập.
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 bg-canvas px-6 py-4">
            <Button
              variant="ghost"
              disabled={savingBeforeNavigation}
              onClick={() => setPendingNavigation(null)}
            >
              Ở lại trang
            </Button>
            <div className="flex gap-2">
              <Button
                variant="danger"
                disabled={savingBeforeNavigation}
                onClick={() => void continuePendingNavigation(false)}
              >
                Không lưu
              </Button>
              <Button
                disabled={savingBeforeNavigation}
                onClick={() => void continuePendingNavigation(true)}
              >
                {savingBeforeNavigation ? "Đang lưu..." : "Lưu nháp và tiếp tục"}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
