export interface FactCheckStatusMeta {
  label: string;
  description: string;
  badgeClass: string;
  bannerClass: string;
  tone: "pending" | "verified" | "failed" | "unavailable";
}

export function getFactCheckStatusMeta(
  status: string | null | undefined,
): FactCheckStatusMeta {
  switch ((status ?? "").toUpperCase()) {
    case "VERIFIED":
      return {
        label: "Fact-check đạt · Đã xác minh",
        description:
          "Số liệu trích dẫn trong báo cáo AI đã vượt qua bước đối chiếu tự động và sẵn sàng sử dụng tham khảo.",
        badgeClass:
          "border-sptt-stable-border/50 bg-sptt-stable-bg text-sptt-stable",
        bannerClass:
          "border-sptt-stable-border/40 bg-sptt-stable-bg/60 text-sptt-stable",
        tone: "verified",
      };
    case "FAILED":
      return {
        label: "Fact-check không đạt",
        description:
          "Bản nháp AI không vượt qua bước kiểm chứng độ chính xác số liệu. Vui lòng đối chiếu bảng số liệu chuẩn bên dưới hoặc chạy lại sau thời gian hồi.",
        badgeClass: "border-sptt-red-border/50 bg-sptt-red-bg text-sptt-red",
        bannerClass:
          "border-sptt-red-border/40 bg-sptt-red-bg/70 text-sptt-red",
        tone: "failed",
      };
    case "AI_UNAVAILABLE":
      return {
        label: "AI tạm không khả dụng",
        description:
          "Không thể kết nối dịch vụ tổng hợp AI ở thời điểm kích hoạt. Hệ thống vẫn giữ đầy đủ số liệu thống kê chuẩn của tháng.",
        badgeClass:
          "border-sptt-yellow-border/50 bg-sptt-yellow-bg text-sptt-yellow",
        bannerClass:
          "border-sptt-yellow-border/45 bg-sptt-yellow-bg/70 text-sptt-yellow",
        tone: "unavailable",
      };
    case "PENDING":
    default:
      return {
        label: "Đang chạy & kiểm tra số liệu",
        description:
          "Đường ống AI (trích xuất dữ liệu, tổng hợp Bedrock, kiểm chứng số liệu & gửi thông báo) đang xử lý. Trạng thái sẽ tự động cập nhật.",
        badgeClass:
          "border-brand-primary/40 bg-brand-surface text-brand-deep",
        bannerClass:
          "border-brand-primary/35 bg-brand-surface/70 text-brand-deep",
        tone: "pending",
      };
  }
}
