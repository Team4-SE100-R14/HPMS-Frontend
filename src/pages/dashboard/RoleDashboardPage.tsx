import { useNavigate } from "react-router-dom";
import { PATHS } from "@/router/paths";
import type { AuthUser, UserRole } from "@/types/account";
import { clearAuthSession } from "@/utils/authSession";

const ROLE_DATA: Record<UserRole, { title: string; summary: string; items: string[] }> = {
  admin: {
    title: "Không gian Quản trị viên",
    summary: "Theo dõi vận hành, tài khoản và phân quyền toàn bệnh viện.",
    items: ["Quản lý tài khoản và phân quyền", "Nhật ký hoạt động hệ thống", "Báo cáo vận hành"],
  },
  physician: {
    title: "Không gian Bác sĩ",
    summary: "Quản lý hàng đợi khám, hồ sơ bệnh án và kê đơn.",
    items: ["Hàng đợi bệnh nhân", "Khám và chẩn đoán", "Kê đơn thuốc"],
  },
  nurse: {
    title: "Không gian Điều dưỡng",
    summary: "Theo dõi sinh hiệu, cảnh báo và điều phối chăm sóc nội trú.",
    items: ["Bảng giường bệnh", "Cảnh báo sinh hiệu", "Xếp giường nội trú"],
  },
  paraclinical_tech: {
    title: "Không gian KTV Cận lâm sàng",
    summary: "Tiếp nhận chỉ định và trả kết quả cận lâm sàng.",
    items: ["Hàng đợi chỉ định", "Xử lý mẫu xét nghiệm", "Trả kết quả"],
  },
  receptionist: {
    title: "Không gian Tiếp đón",
    summary: "Tiếp nhận người bệnh và điều phối lịch khám.",
    items: ["Tiếp nhận bệnh nhân", "Đặt lịch khám", "Tra cứu hồ sơ"],
  },
  patient: {
    title: "Cổng Bệnh nhân",
    summary: "Theo dõi lịch khám, hồ sơ sức khỏe và kết quả điều trị.",
    items: ["Lịch khám của tôi", "Hồ sơ sức khỏe", "Kết quả cận lâm sàng"],
  },
};

export default function RoleDashboardPage({ user }: { user: AuthUser }) {
  const navigate = useNavigate();
  const data = ROLE_DATA[user.role];
  const logout = () => {
    clearAuthSession();
    navigate(PATHS.AUTH.LOGIN, { replace: true });
  };

  return (
    <main className="min-h-screen bg-canvas text-text-primary">
      <header className="border-b border-border-subtle bg-surface px-6 py-4">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-brand-deep">HPMS</p>
            <h1 className="mt-1 text-xl font-bold">{data.title}</h1>
            <p className="mt-1 text-sm text-text-muted">{user.name} · {user.department || "Tài khoản bệnh nhân"}</p>
          </div>
          <button type="button" onClick={logout} className="rounded-lg border border-border-strong px-4 py-2 text-sm font-semibold text-text-secondary hover:bg-subsurface">
            Đăng xuất
          </button>
        </div>
      </header>
      <section className="mx-auto max-w-6xl px-6 py-8">
        <p className="max-w-2xl text-sm text-text-muted">{data.summary}</p>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {data.items.map((item, index) => (
            <article key={item} className="rounded-xl border border-border-subtle bg-surface p-5 shadow-clinical-xs">
              <p className="text-xs font-semibold text-brand-deep">0{index + 1}</p>
              <h2 className="mt-3 font-semibold">{item}</h2>
              <p className="mt-2 text-sm text-text-muted">Dữ liệu minh họa theo vai trò đăng nhập.</p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
