// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import type { FocusEvent, MouseEvent } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { usePreserveInputFocus } from "./usePreserveInputFocus";

describe("usePreserveInputFocus", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("captures text inputs and textareas while ignoring non-text inputs", () => {
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      cb(0);
      return 1;
    });

    const textInput = document.createElement("input");
    textInput.type = "text";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    const textarea = document.createElement("textarea");
    document.body.append(textInput, checkbox, textarea);

    const focusTextSpy = vi.spyOn(textInput, "focus");
    const focusTextareaSpy = vi.spyOn(textarea, "focus");

    const { result } = renderHook(() => usePreserveInputFocus());

    // Restore before any capture is a no-op
    act(() => {
      result.current.restoreFocus();
    });
    expect(focusTextSpy).not.toHaveBeenCalled();

    // Capture text input
    act(() => {
      result.current.onFocusCapture({
        target: textInput,
      } as unknown as FocusEvent<HTMLElement>);
    });

    // Checkbox focus does not overwrite captured text input
    act(() => {
      result.current.onFocusCapture({
        target: checkbox,
      } as unknown as FocusEvent<HTMLElement>);
      result.current.restoreFocus();
    });
    expect(focusTextSpy).toHaveBeenCalledWith({ preventScroll: true });

    // Textarea capture updates target
    act(() => {
      result.current.onFocusCapture({
        target: textarea,
      } as unknown as FocusEvent<HTMLElement>);
      result.current.restoreFocus();
    });
    expect(focusTextareaSpy).toHaveBeenCalledWith({ preventScroll: true });

    // Disabled input is not focused
    textarea.disabled = true;
    focusTextareaSpy.mockClear();
    act(() => {
      result.current.restoreFocus();
    });
    expect(focusTextareaSpy).not.toHaveBeenCalled();
  });

  it("prevents default on mouseDown only when a text input is active", () => {
    const textInput = document.createElement("input");
    textInput.type = "search";
    document.body.append(textInput);

    const { result } = renderHook(() => usePreserveInputFocus());

    const preventNoFocus = vi.fn();
    act(() => {
      result.current.preserveOnMouseDown({
        preventDefault: preventNoFocus,
      } as unknown as MouseEvent<HTMLElement>);
    });
    expect(preventNoFocus).not.toHaveBeenCalled();

    textInput.focus();
    const preventActive = vi.fn();
    act(() => {
      result.current.preserveOnMouseDown({
        preventDefault: preventActive,
      } as unknown as MouseEvent<HTMLElement>);
    });
    expect(preventActive).toHaveBeenCalledTimes(1);
  });
});
