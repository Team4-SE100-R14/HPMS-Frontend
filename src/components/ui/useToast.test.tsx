import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Toast } from "./Toast";
import { DEFAULT_TOAST_DURATION_MS, TOAST_FADE_OUT_MS } from "./useToast";

describe("Toast & useToast defaults", () => {
  it("uses a 5-7s auto-dismiss duration (6000ms) with a smooth 500ms fade-out", () => {
    expect(DEFAULT_TOAST_DURATION_MS).toBeGreaterThanOrEqual(5000);
    expect(DEFAULT_TOAST_DURATION_MS).toBeLessThanOrEqual(7000);
    expect(DEFAULT_TOAST_DURATION_MS).toBe(6000);
    expect(TOAST_FADE_OUT_MS).toBe(500);
  });

  it("renders success, error, and info tones with fade-in and fade-out classes", () => {
    const successHtml = renderToStaticMarkup(
      <Toast message="Đã lưu thành công." tone="success" onClose={() => {}} />,
    );
    expect(successHtml).toContain("animate-toast-in");
    expect(successHtml).toContain("Thành công");
    expect(successHtml).toContain("Đã lưu thành công.");
    expect(successHtml).toContain('role="status"');

    const fadingHtml = renderToStaticMarkup(
      <Toast
        message="Đang đóng..."
        tone="info"
        closing
        onClose={() => {}}
      />,
    );
    expect(fadingHtml).toContain("animate-toast-out");
    expect(fadingHtml).toContain("pointer-events-none");
    expect(fadingHtml).toContain("Thông báo");

    const errorHtml = renderToStaticMarkup(
      <Toast message="Có lỗi xảy ra." tone="error" onClose={() => {}} />,
    );
    expect(errorHtml).toContain("Lỗi");
    expect(errorHtml).toContain('role="alert"');
  });
});
