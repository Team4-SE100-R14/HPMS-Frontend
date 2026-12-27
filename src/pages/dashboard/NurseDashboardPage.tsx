import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import UnifiedInpatientWorkspace, {
  type UnifiedWorkspaceTab,
} from "@/components/inpatient/UnifiedInpatientWorkspace";
import type { WardWorkspaceStatus } from "@/components/inpatient/inpatientVitals";
import EmergencyArrivalBanner from "@/components/intake/EmergencyArrivalBanner";
import IntakeQueueBoard from "@/components/intake/IntakeQueueBoard";
import { TopNav } from "@/components/layout/TopNav";
import Button from "@/components/ui/Button";
import { Bed, Bell, ClipboardList, Volume2 } from "@/components/ui/Icon";
import { useAuth } from "@/hooks/useAuth";
import useIntakeQueue from "@/hooks/useIntakeQueue";
import { playAlertTone } from "@/hooks/useWardMonitoring";
import type { AuthUser } from "@/types/account";
import { getLoginPathForRole } from "@/utils/session";

export type NurseWorkspace = "inpatient" | "intake";

export interface NurseDashboardPageProps {
  user?: AuthUser;
  onLogout?: () => void;
  initialWorkspace?: NurseWorkspace;
  initialInpatientTab?: UnifiedWorkspaceTab;
}

const NURSE_NAV_ITEMS: {
  id: NurseWorkspace;
  label: string;
  icon: typeof Bed;
}[] = [
  { id: "inpatient", label: "Điều trị & giường bệnh", icon: Bed },
  { id: "intake", label: "Hàng đợi tiếp nhận", icon: ClipboardList },
];

export default function NurseDashboardPage({
  user,
  onLogout,
  initialWorkspace = "inpatient",
  initialInpatientTab = "vitals",
}: NurseDashboardPageProps) {
  const navigate = useNavigate();
  const { user: sessionUser, logout } = useAuth();
  const effectiveUser: AuthUser | null =
    user ??
    (sessionUser && sessionUser.role === "nurse" ? sessionUser : null);

  const [workspace, setWorkspace] = useState<NurseWorkspace>(initialWorkspace);
  const [inpatientTab, setInpatientTab] =
    useState<UnifiedWorkspaceTab>(initialInpatientTab);
  const [prevInitialWorkspace, setPrevInitialWorkspace] =
    useState<NurseWorkspace>(initialWorkspace);
  const [prevInitialInpatientTab, setPrevInitialInpatientTab] =
    useState<UnifiedWorkspaceTab>(initialInpatientTab);
  const [detailResetNonce, setDetailResetNonce] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const soundEnabledRef = useRef(soundEnabled);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);
  const [wardStatus, setWardStatus] = useState<WardWorkspaceStatus>({
    connectionLabel: "Đang kết nối...",
    connectionProblem: false,
    unread: 0,
    bellShake: false,
  });
  const handleEmergencyArrival = useCallback(() => {
    if (soundEnabledRef.current) {
      playAlertTone("emergency");
    }
  }, []);
  const intakeQueue = useIntakeQueue({
    enabled: Boolean(effectiveUser),
    onEmergencyArrival: handleEmergencyArrival,
  });

  if (
    prevInitialWorkspace !== initialWorkspace ||
    prevInitialInpatientTab !== initialInpatientTab
  ) {
    setPrevInitialWorkspace(initialWorkspace);
    setPrevInitialInpatientTab(initialInpatientTab);
    setWorkspace(initialWorkspace);
    setInpatientTab(initialInpatientTab);
    setDetailResetNonce((n) => n + 1);
  }

  const updateWardStatus = useCallback((status: WardWorkspaceStatus) => {
    setWardStatus(status);
  }, []);

  const openInpatientTab = (tab: UnifiedWorkspaceTab) => {
    setWorkspace("inpatient");
    setInpatientTab(tab);
    setDetailResetNonce((n) => n + 1);
  };

  const handleSelectNav = (id: NurseWorkspace) => {
    if (id === "inpatient" && workspace === "inpatient") {
      setDetailResetNonce((n) => n + 1);
    }
    setWorkspace(id);
  };

  const handleLogout =
    onLogout ??
    (async () => {
      try {
        await logout();
        navigate(getLoginPathForRole(effectiveUser?.role ?? "nurse"), { replace: true });
      } catch {
        // AuthProvider displays the error toast when server logout confirmation fails.
      }
    });

  if (!effectiveUser) return null;

  return (
    <div className="min-h-screen bg-canvas text-text-primary">
      <TopNav
        user={effectiveUser}
        onLogout={handleLogout}
        title="Điều dưỡng"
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
                const next = !soundEnabled;
                setSoundEnabled(next);
                if (next) {
                  playAlertTone("preview");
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
              onClick={() => openInpatientTab("alerts")}
              className="cursor-pointer rounded-full border border-border-subtle bg-subsurface px-3 py-1.5 text-xs font-semibold text-text-secondary transition-colors hover:border-brand-primary hover:bg-brand-surface hover:text-brand-deep"
            >
              Cảnh báo chưa xác nhận: {wardStatus.unread}
            </button>
          </div>
        }
      />

      <EmergencyArrivalBanner
        user={effectiveUser}
        arrivals={intakeQueue.recentEmergencyArrivals}
        onDismiss={intakeQueue.dismissEmergencyArrival}
      />

      <div className="flex min-h-[calc(100vh-3.5rem)]">
        <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-60 shrink-0 self-start overflow-y-auto border-r border-border-subtle bg-surface p-4 lg:block">
          <div className="mb-5 rounded-lg bg-brand-surface p-3">
            <div className="text-xs font-semibold text-brand-deep">
              Khoa phụ trách
            </div>
            <div className="mt-1 text-sm font-semibold text-text-primary">
              {effectiveUser.department || "Khoa Nội trú"}
            </div>
          </div>

          <nav className="space-y-1" aria-label="Điều hướng Điều dưỡng">
            {NURSE_NAV_ITEMS.map((item) => {
              const active = workspace === item.id;
              return (
                <Button
                  key={item.id}
                  variant="ghost"
                  onClick={() => handleSelectNav(item.id)}
                  aria-current={active ? "page" : undefined}
                  className={`flex w-full items-center justify-start gap-3 text-left ${
                    active ? "bg-brand-surface text-brand-deep" : ""
                  }`}
                >
                  <item.icon aria-hidden="true" className="h-5 w-5 shrink-0" />
                  <span className="min-w-0 flex-1">{item.label}</span>
                  {item.id === "inpatient" && wardStatus.unread > 0 && (
                    <span className="rounded-full bg-critical px-2 py-0.5 text-xs text-surface">
                      {wardStatus.unread}
                    </span>
                  )}
                </Button>
              );
            })}
          </nav>
        </aside>

        <div className="min-w-0 flex-1">
          <div className="border-b border-border-subtle bg-surface p-3 lg:hidden">
            <div className="grid grid-cols-2 gap-2">
              {NURSE_NAV_ITEMS.map((item) => {
                const active = workspace === item.id;
                return (
                  <Button
                    key={item.id}
                    variant="ghost"
                    className={`flex items-center justify-center gap-2 px-2 text-xs ${
                      active ? "bg-brand-surface text-brand-deep" : ""
                    }`}
                    onClick={() => handleSelectNav(item.id)}
                  >
                    <item.icon
                      aria-hidden="true"
                      className="h-4 w-4 shrink-0"
                    />
                    <span className="truncate">{item.label}</span>
                    {item.id === "inpatient" && wardStatus.unread > 0 && (
                      <span className="rounded-full bg-critical px-1.5 py-0.5 text-xs text-surface">
                        {wardStatus.unread}
                      </span>
                    )}
                  </Button>
                );
              })}
            </div>
          </div>

          <div className={workspace === "inpatient" ? "block" : "hidden"}>
            <UnifiedInpatientWorkspace
              user={effectiveUser}
              activeTab={inpatientTab}
              onTabChange={setInpatientTab}
              onRevealWorkspace={() => setWorkspace("inpatient")}
              resetDetailNonce={detailResetNonce}
              soundEnabled={soundEnabled}
              onStatusChange={updateWardStatus}
            />
          </div>

          {workspace === "intake" && (
            <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
              <IntakeQueueBoard user={effectiveUser} queueState={intakeQueue} />
            </main>
          )}
        </div>
      </div>
    </div>
  );
}
