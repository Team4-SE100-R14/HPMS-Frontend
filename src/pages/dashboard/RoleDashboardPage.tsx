import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { PATHS } from "@/router/paths";
import type { AuthUser, UserRole } from "@/types/account";
import { getLoginPathForRole } from "@/utils/session";
import Favicon from "@/components/ui/Favicon";

type WorkspaceItem = {
  label: string;
  description: string;
  metric: string;
  metricLabel: string;
};

type RoleWorkspace = {
  title: string;
  summary: string;
  items: WorkspaceItem[];
};

const ROLE_DATA: Record<UserRole, RoleWorkspace> = {
  admin: {
    title: "Không gian Quản trị viên",
    summary: "Theo dõi vận hành, tài khoản và phân quyền toàn bệnh viện.",
    items: [
      {
        label: "Tổng quan vận hành",
        description: "Theo dõi tình trạng hoạt động của hệ thống.",
        metric: "98%",
        metricLabel: "Sẵn sàng hệ thống",
      },
      {
        label: "Tài khoản & phân quyền",
        description: "Cấp tài khoản, phân quyền và quản lý trạng thái nhân sự.",
        metric: "42",
        metricLabel: "Tài khoản hoạt động",
      },
      {
        label: "Nhật ký & báo cáo",
        description: "Tra cứu hoạt động bảo mật và báo cáo vận hành.",
        metric: "128",
        metricLabel: "Sự kiện hôm nay",
      },
    ],
  },
  physician: {
    title: "Không gian Bác sĩ",
    summary: "Quản lý hàng đợi khám, hồ sơ bệnh án và kê đơn.",
    items: [
      {
        label: "Hàng đợi khám",
        description: "Tiếp nhận bệnh nhân và mở hồ sơ khám.",
        metric: "08",
        metricLabel: "Bệnh nhân chờ khám",
      },
      {
        label: "Khám & chẩn đoán",
        description: "Ghi nhận triệu chứng, chẩn đoán và chỉ định.",
        metric: "03",
        metricLabel: "Hồ sơ đang xử lý",
      },
      {
        label: "Kê đơn thuốc",
        description: "Kiểm tra tương tác và hoàn tất đơn thuốc.",
        metric: "05",
        metricLabel: "Đơn cần hoàn tất",
      },
    ],
  },
  nurse: {
    title: "Không gian Điều dưỡng",
    summary: "Theo dõi sinh hiệu, cảnh báo và điều phối chăm sóc nội trú.",
    items: [
      {
        label: "Bảng giường bệnh",
        description: "Theo dõi người bệnh và tình trạng giường.",
        metric: "24",
        metricLabel: "Giường đang sử dụng",
      },
      {
        label: "Cảnh báo sinh hiệu",
        description: "Xử lý các cảnh báo cần ưu tiên tại khoa.",
        metric: "02",
        metricLabel: "Cảnh báo chưa xác nhận",
      },
      {
        label: "Nội trú & xếp giường",
        description: "Điều phối người bệnh và cập nhật chăm sóc.",
        metric: "06",
        metricLabel: "Yêu cầu đang chờ",
      },
    ],
  },
  paraclinical_tech: {
    title: "Không gian KTV Cận lâm sàng",
    summary: "Tiếp nhận chỉ định, xử lý mẫu và trả kết quả cận lâm sàng.",
    items: [
      {
        label: "Hàng đợi chỉ định",
        description: "Tiếp nhận yêu cầu xét nghiệm và chẩn đoán hình ảnh.",
        metric: "12",
        metricLabel: "Chỉ định chờ xử lý",
      },
      {
        label: "Xử lý mẫu bệnh phẩm",
        description: "Cập nhật trạng thái mẫu và kết quả đo.",
        metric: "07",
        metricLabel: "Mẫu đang xử lý",
      },
      {
        label: "Trả kết quả",
        description: "Kiểm tra và phát hành kết quả cho khoa chỉ định.",
        metric: "04",
        metricLabel: "Kết quả chờ duyệt",
      },
    ],
  },
  receptionist: {
    title: "Không gian Tiếp đón",
    summary: "Tiếp nhận người bệnh và điều phối lịch khám.",
    items: [
      {
        label: "Tiếp nhận bệnh nhân",
        description: "Đăng ký người bệnh và phân luồng phòng khám.",
        metric: "11",
        metricLabel: "Lượt chờ tiếp nhận",
      },
      {
        label: "Đặt lịch khám",
        description: "Tra cứu lịch và sắp xếp lượt khám ngoại trú.",
        metric: "16",
        metricLabel: "Lịch hẹn hôm nay",
      },
      {
        label: "Tra cứu hồ sơ",
        description: "Tra cứu thông tin hành chính và lịch sử khám.",
        metric: "09",
        metricLabel: "Hồ sơ đã tra cứu",
      },
    ],
  },
  patient: {
    title: "Cổng Bệnh nhân",
    summary: "Theo dõi lịch khám, hồ sơ sức khỏe và kết quả điều trị.",
    items: [
      {
        label: "Lịch khám của tôi",
        description: "Xem lịch hẹn và hướng dẫn trước khi khám.",
        metric: "01",
        metricLabel: "Lịch hẹn sắp tới",
      },
      {
        label: "Hồ sơ sức khỏe",
        description: "Theo dõi lịch sử khám và thông tin điều trị.",
        metric: "03",
        metricLabel: "Lượt khám gần đây",
      },
      {
        label: "Kết quả cận lâm sàng",
        description: "Xem kết quả xét nghiệm và hình ảnh đã trả.",
        metric: "04",
        metricLabel: "Kết quả khả dụng",
      },
    ],
  },
};

export default function RoleDashboardPage({ user }: { user: AuthUser }) {
  const navigate = useNavigate();
  const { logout: signOut } = useAuth();
  const data = ROLE_DATA[user.role];
  const [activeIndex, setActiveIndex] = useState(0);
  const active = data.items[activeIndex];

  const logout = async () => {
    try {
      await signOut();
      navigate(getLoginPathForRole(user.role), { replace: true });
    } catch {
      // AuthProvider displays the error toast when server logout confirmation fails.
    }
  };

  return (
    <main className="min-h-screen bg-canvas text-text-primary">
      <header className="border-b border-border-subtle bg-surface px-6 py-4">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <Favicon size={40} />
              <p className="text-xs font-semibold uppercase tracking-widest text-brand-deep">
                HPMS
              </p>
            </div>
            <h1 className="mt-1 text-xl font-bold">{data.title}</h1>
            <p className="mt-1 text-sm text-text-muted">
              {user.name} · {user.department || "Tài khoản bệnh nhân"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to={PATHS.ACCOUNT.SECURITY}
              className="rounded-lg border border-border-strong px-4 py-2 text-sm font-semibold text-text-secondary hover:bg-subsurface"
            >
              Bảo mật tài khoản
            </Link>
            <button
              type="button"
              onClick={logout}
              className="rounded-lg border border-border-strong px-4 py-2 text-sm font-semibold text-text-secondary hover:bg-subsurface"
            >
              Đăng xuất
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl">
        <aside className="hidden min-h-[calc(100vh-85px)] w-64 shrink-0 border-r border-border-subtle bg-surface p-4 md:block">
          <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-text-muted">
            Chức năng của tôi
          </p>
          <nav aria-label={`Điều hướng ${data.title}`} className="space-y-1">
            {data.items.map((item, index) => (
              <button
                key={item.label}
                type="button"
                aria-current={activeIndex === index ? "page" : undefined}
                onClick={() => setActiveIndex(index)}
                className={`w-full rounded-lg px-3 py-3 text-left text-sm font-semibold transition-colors ${
                  activeIndex === index
                    ? "bg-brand-surface text-brand-deep"
                    : "text-text-secondary hover:bg-subsurface"
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
          <div className="mt-8 border-t border-border-subtle pt-4">
            {user.role === "admin" && (
              <div className="mb-4">
                <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-text-muted">
                  Quản trị
                </p>
                <Link
                  to={PATHS.ADMIN.ACCOUNTS}
                  className="block rounded-lg px-3 py-2 text-sm font-semibold text-text-secondary hover:bg-subsurface"
                >
                  Quản lý tài khoản &amp; phân quyền
                </Link>
              </div>
            )}
            <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-text-muted">
              Bảo mật
            </p>
            <Link
              to={PATHS.ACCOUNT.SECURITY}
              className="block rounded-lg px-3 py-2 text-sm font-semibold text-text-secondary hover:bg-subsurface"
            >
              MFA &amp; mã khôi phục
            </Link>
            {user.role !== "physician" && (
              <Link
                to={PATHS.AUTH.AUTHENTICATOR_SETUP}
                className="block rounded-lg px-3 py-2 text-sm font-semibold text-text-secondary hover:bg-subsurface"
              >
                Thiết lập Authenticator
              </Link>
            )}
          </div>
        </aside>

        <section className="min-w-0 flex-1 p-5 sm:p-8">
          <div className="mb-6">
            <p className="text-sm text-text-muted">{data.summary}</p>
            <h2 className="mt-2 text-2xl font-bold">{active.label}</h2>
            <p className="mt-2 text-sm text-text-muted">{active.description}</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            {data.items.map((item, index) => (
              <button
                key={item.label}
                type="button"
                onClick={() => setActiveIndex(index)}
                className={`rounded-xl border bg-surface p-5 text-left shadow-clinical-xs transition-colors ${
                  activeIndex === index
                    ? "border-brand-primary ring-2 ring-brand-primary/10"
                    : "border-border-subtle hover:border-brand-primary/50"
                }`}
              >
                <p className="text-xs font-semibold text-brand-deep">
                  0{index + 1}
                </p>
                <h3 className="mt-3 font-semibold">{item.label}</h3>
                <p className="mt-2 text-2xl font-bold text-text-primary">
                  {item.metric}
                </p>
                <p className="mt-1 text-xs text-text-muted">
                  {item.metricLabel}
                </p>
              </button>
            ))}
          </div>

          <div className="mt-6 rounded-xl border border-border-subtle bg-surface p-5 shadow-clinical-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
              <div>
                <h3 className="font-semibold">{active.label}</h3>
                <p className="mt-1 text-xs text-text-muted">
                  Dữ liệu minh họa theo tài khoản và phạm vi được phân quyền.
                </p>
              </div>
              <span className="rounded-full bg-normal-bg px-3 py-1 text-xs font-semibold text-normal">
                Đang hoạt động
              </span>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {["Mới cập nhật", "Đang xử lý", "Hoàn tất hôm nay"].map(
                (status, index) => (
                  <div
                    key={status}
                    className="rounded-lg border border-border-subtle bg-canvas p-4"
                  >
                    <p className="text-xs text-text-muted">{status}</p>
                    <p className="mt-2 text-xl font-bold">
                      {[active.metric, "03", "12"][index]}
                    </p>
                  </div>
                ),
              )}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
