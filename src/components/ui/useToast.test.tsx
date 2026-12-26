import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Toast, ToastStack } from "./Toast";
import { ToastProvider } from "./ToastProvider";
import {
  DEFAULT_TOAST_DURATION_MS,
  INITIAL_TOAST_QUEUE_STATE,
  MAX_VISIBLE_TOASTS,
  TOAST_FADE_OUT_MS,
  toastQueueReducer,
  type ToastEntry,
} from "./toastContext";

function makeEntry(
  id: number,
  ownerId = "owner-a",
  tone: ToastEntry["tone"] = "success",
): ToastEntry {
  return {
    id,
    ownerId,
    message: `Toast #${id}`,
    tone,
    durationMs: DEFAULT_TOAST_DURATION_MS,
    closing: false,
  };
}

describe("Toast, ToastStack & useToast defaults", () => {
  it("uses a 5-7s auto-dismiss duration (6000ms), 500ms fade-out, and max 3 stacked toasts", () => {
    expect(DEFAULT_TOAST_DURATION_MS).toBeGreaterThanOrEqual(5000);
    expect(DEFAULT_TOAST_DURATION_MS).toBeLessThanOrEqual(7000);
    expect(DEFAULT_TOAST_DURATION_MS).toBe(6000);
    expect(TOAST_FADE_OUT_MS).toBe(500);
    expect(MAX_VISIBLE_TOASTS).toBe(3);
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

  it("renders a vertical ToastStack container and mounts children cleanly inside ToastProvider", () => {
    const stackHtml = renderToStaticMarkup(
      <ToastStack
        items={[
          { id: 1, message: "Thông báo 1", tone: "success", closing: false },
          { id: 2, message: "Thông báo 2", tone: "info", closing: true },
        ]}
        onDismiss={() => {}}
      />,
    );
    expect(stackHtml).toContain('aria-label="Thông báo hệ thống"');
    expect(stackHtml).toContain("Thông báo 1");
    expect(stackHtml).toContain("Thông báo 2");
    expect(stackHtml).toContain("animate-toast-in");
    expect(stackHtml).toContain("animate-toast-out");

    const providerHtml = renderToStaticMarkup(
      <ToastProvider>
        <div>App Root</div>
      </ToastProvider>,
    );
    expect(providerHtml).toContain("App Root");
  });
});

describe("toastQueueReducer (stacking + FIFO overflow queue)", () => {
  it("stacks up to 3 visible toasts and holds overflow toasts in a FIFO queue", () => {
    let state = INITIAL_TOAST_QUEUE_STATE;
    for (let id = 1; id <= 5; id += 1) {
      state = toastQueueReducer(state, {
        type: "ENQUEUE",
        item: makeEntry(id),
      });
    }

    expect(state.visible.map((t) => t.id)).toEqual([1, 2, 3]);
    expect(state.queue.map((t) => t.id)).toEqual([4, 5]);

    // Marking toast #1 as closing starts fade-out without evicting or promoting early
    state = toastQueueReducer(state, { type: "BEGIN_CLOSE", id: 1 });
    expect(state.visible.map((t) => [t.id, t.closing])).toEqual([
      [1, true],
      [2, false],
      [3, false],
    ]);
    expect(state.queue.map((t) => t.id)).toEqual([4, 5]);

    // Removing toast #1 after fade-out promotes toast #4 from the head of the FIFO queue
    state = toastQueueReducer(state, { type: "REMOVE", id: 1 });
    expect(state.visible.map((t) => t.id)).toEqual([2, 3, 4]);
    expect(state.queue.map((t) => t.id)).toEqual([5]);

    // Removing toast #2 promotes toast #5
    state = toastQueueReducer(state, { type: "REMOVE", id: 2 });
    expect(state.visible.map((t) => t.id)).toEqual([3, 4, 5]);
    expect(state.queue).toEqual([]);
  });

  it("scopes dismissLatest and clearOwner to the calling hook owner and promotes queued items", () => {
    let state = INITIAL_TOAST_QUEUE_STATE;
    state = toastQueueReducer(state, {
      type: "ENQUEUE",
      item: makeEntry(1, "auth", "error"),
    });
    state = toastQueueReducer(state, {
      type: "ENQUEUE",
      item: makeEntry(2, "page", "success"),
    });
    state = toastQueueReducer(state, {
      type: "ENQUEUE",
      item: makeEntry(3, "auth", "info"),
    });
    state = toastQueueReducer(state, {
      type: "ENQUEUE",
      item: makeEntry(4, "page", "success"),
    });

    // dismissLatest for "auth" only marks the newest auth toast (#3) as closing
    state = toastQueueReducer(state, {
      type: "BEGIN_CLOSE_LATEST",
      ownerId: "auth",
    });
    expect(state.visible.map((t) => [t.id, t.closing])).toEqual([
      [1, false],
      [2, false],
      [3, true],
    ]);

    // clearOwner("auth") clears all auth toasts, leaves "page" intact, and promotes queued page toast #4
    state = toastQueueReducer(state, {
      type: "CLEAR_OWNER",
      ownerId: "auth",
    });
    expect(state.visible.map((t) => t.id)).toEqual([2, 4]);
    expect(state.queue).toEqual([]);
  });
});
