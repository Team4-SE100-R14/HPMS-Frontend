import { Link } from "react-router-dom";
import portalHeroImage from "@/assets/portal-hero.jpg";
import Favicon from "@/components/ui/Favicon";
import { useAuth } from "@/hooks/useAuth";
import { PATHS } from "@/router/paths";
import { getDashboardPathForRole } from "@/utils/session";

const SYSTEM_CAPABILITIES = [
  {
    title: "Hồ sơ sức khỏe liên tục",
    description:
      "Mọi lượt khám ngoại trú, đợt điều trị nội trú, kết quả xét nghiệm và ghi nhận dị ứng được liên kết thống nhất trên cùng một hồ sơ người bệnh.",
  },
  {
    title: "An toàn trong kê đơn và theo dõi",
    description:
      "Kiểm tra tương tác thuốc trước khi khóa đơn và cảnh báo sớm ngay khi chỉ số sinh hiệu nội trú vượt ngưỡng an toàn.",
  },
  {
    title: "Bảo vệ dữ liệu y tế nhạy cảm",
    description:
      "Xác thực hai lớp cho toàn bộ tài khoản, che thông tin định danh mặc định và lưu vết kiểm toán mỗi lần mở xem dữ liệu gốc.",
  },
] as const;

export function LandingPortalPage() {
  const { isAuthenticated, user } = useAuth();
  const dashboardPath = user ? getDashboardPathForRole(user.role) : null;

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-text-primary">
      {/* Top navigation bar — the only place with login buttons */}
      <header className="sticky top-0 z-[var(--z-nav)] border-b border-border-subtle bg-surface/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2.5 px-4 py-3 sm:h-16 sm:flex-nowrap sm:px-8 sm:py-0">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <Favicon size={34} className="shadow-clinical-xs" />
            <div className="leading-tight">
              <span className="font-heading text-base font-bold tracking-tight text-text-primary">
                HPMS
              </span>
              <span className="hidden text-xs text-text-muted sm:block">
                Nền tảng Quản lý Bệnh viện
              </span>
            </div>
          </div>

          <nav
            aria-label="Đăng nhập hệ thống"
            className="flex flex-wrap items-center gap-2 sm:flex-nowrap sm:gap-3"
          >
            {isAuthenticated && dashboardPath ? (
              <Link
                to={dashboardPath}
                className="inline-flex min-h-10 items-center justify-center whitespace-nowrap rounded-lg bg-brand-deep px-4 py-2 text-sm font-semibold text-surface shadow-clinical-xs transition-colors hover:bg-brand-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/40"
              >
                Vào không gian làm việc
              </Link>
            ) : (
              <>
                <Link
                  to={PATHS.AUTH.INTERNAL_LOGIN}
                  className="inline-flex min-h-9 items-center justify-center whitespace-nowrap rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-text-primary transition-colors hover:border-brand-primary hover:text-brand-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/40 sm:min-h-10 sm:px-4 sm:py-2 sm:text-sm"
                >
                  Đăng nhập nhân viên
                </Link>
                <Link
                  to={PATHS.AUTH.LOGIN}
                  className="inline-flex min-h-9 items-center justify-center whitespace-nowrap rounded-lg bg-brand-deep px-3 py-1.5 text-xs font-semibold text-surface shadow-clinical-xs transition-colors hover:bg-brand-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/40 sm:min-h-10 sm:px-4 sm:py-2 sm:text-sm"
                >
                  Đăng nhập bệnh nhân
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1">
        {/* Editorial hero: balanced text + one serene architectural clinic photograph */}
        <section
          aria-labelledby="portal-hero-heading"
          className="mx-auto max-w-6xl px-4 py-10 sm:px-8 sm:py-16 lg:py-20"
        >
          <div className="grid items-center gap-8 sm:gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-5">
              <h1
                id="portal-hero-heading"
                className="font-heading max-w-[16ch] text-3xl font-bold leading-[1.18] tracking-tight text-text-primary sm:text-4xl lg:text-[2.625rem]"
              >
                Hồ sơ sức khỏe rõ ràng, quy trình điều trị liền mạch.
              </h1>

              <p className="mt-5 max-w-[46ch] text-base leading-relaxed text-text-secondary">
                HPMS là nền tảng số kết nối người bệnh và đội ngũ y tế trong
                suốt hành trình khám chữa bệnh, từ tiếp đón ban đầu, xét nghiệm
                cận lâm sàng đến chăm sóc nội trú.
              </p>

              <dl className="mt-8 space-y-4 border-t border-border-subtle pt-6 text-sm">
                <div>
                  <dt className="font-heading font-semibold text-text-primary">
                    Dành cho người bệnh
                  </dt>
                  <dd className="mt-0.5 leading-relaxed text-text-muted">
                    Tra cứu lịch sử khám, đơn thuốc, kết quả cận lâm sàng và cập
                    nhật thông tin liên hệ cá nhân.
                  </dd>
                </div>
                <div>
                  <dt className="font-heading font-semibold text-text-primary">
                    Dành cho đội ngũ y tế và quản trị
                  </dt>
                  <dd className="mt-0.5 leading-relaxed text-text-muted">
                    Điều phối tiếp đón, khám ngoại trú, giường nội trú, theo dõi
                    sinh hiệu và báo cáo vận hành.
                  </dd>
                </div>
              </dl>
            </div>

            <figure className="lg:col-span-7">
              <div className="aspect-[4/3] w-full overflow-hidden rounded-2xl border border-border-subtle bg-subsurface shadow-clinical-md">
                <img
                  src={portalHeroImage}
                  alt="Phòng khám hiện đại với ống nghe, máy tính bảng hồ sơ và giường khám trong ánh sáng tự nhiên"
                  loading="eager"
                  decoding="async"
                  className="h-full w-full object-cover"
                />
              </div>
            </figure>
          </div>
        </section>

        {/* Quiet hairline-divided editorial capability section (no icon-card clutter) */}
        <section
          aria-labelledby="portal-capabilities-heading"
          className="border-t border-border-subtle bg-surface"
        >
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-8 sm:py-16 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-4">
              <h2
                id="portal-capabilities-heading"
                className="font-heading text-xl font-semibold tracking-tight text-text-primary sm:text-2xl"
              >
                Thiết kế cho thực tế khám chữa bệnh
              </h2>
              <p className="mt-3 max-w-[36ch] text-sm leading-relaxed text-text-muted">
                Tập trung vào độ chính xác của thông tin y khoa, tốc độ thao tác
                tại khoa phòng và sự minh bạch với người bệnh.
              </p>
            </div>

            <div className="divide-y divide-border-subtle lg:col-span-8">
              {SYSTEM_CAPABILITIES.map((item) => (
                <div
                  key={item.title}
                  className="grid gap-2 py-6 first:pt-0 last:pb-0 sm:grid-cols-12 sm:gap-6"
                >
                  <h3 className="font-heading text-sm font-semibold text-text-primary sm:col-span-4 sm:text-base">
                    {item.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-text-muted sm:col-span-8">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet minimal footer — zero duplicate login links */}
      <footer className="border-t border-border-subtle bg-canvas">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-6 text-xs text-text-muted sm:px-8">
          <span>HPMS — Nền tảng Quản lý Bệnh viện và Hồ sơ Bệnh nhân</span>
        </div>
      </footer>
    </div>
  );
}

export default LandingPortalPage;
