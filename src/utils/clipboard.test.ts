import { afterEach, describe, expect, it, vi } from "vitest";
import { copyTextToClipboard } from "./clipboard";

describe("copyTextToClipboard", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("uses navigator.clipboard.writeText when in a secure context", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("window", { isSecureContext: true });
    vi.stubGlobal("navigator", { clipboard: { writeText } });

    const ok = await copyTextToClipboard("CODE1\nCODE2");

    expect(ok).toBe(true);
    expect(writeText).toHaveBeenCalledWith("CODE1\nCODE2");
  });

  it("falls back to document.execCommand('copy') when clipboard API is unavailable or non-HTTPS", async () => {
    const appended: unknown[] = [];
    const removed = vi.fn();
    const select = vi.fn();
    const setSelectionRange = vi.fn();
    const focus = vi.fn();
    const execCommand = vi.fn().mockReturnValue(true);

    vi.stubGlobal("window", { isSecureContext: false });
    vi.stubGlobal("navigator", {});
    vi.stubGlobal("document", {
      activeElement: null,
      body: {
        appendChild: (node: unknown) => appended.push(node),
      },
      createElement: () => ({
        value: "",
        style: {},
        setAttribute: vi.fn(),
        focus,
        select,
        setSelectionRange,
        remove: removed,
      }),
      execCommand,
    });

    const ok = await copyTextToClipboard("A1\nB2\nC3");

    expect(ok).toBe(true);
    expect(appended).toHaveLength(1);
    expect(select).toHaveBeenCalled();
    expect(execCommand).toHaveBeenCalledWith("copy");
    expect(removed).toHaveBeenCalled();
  });
});
