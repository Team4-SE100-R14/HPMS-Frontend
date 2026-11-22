import { useCallback, useEffect, useState } from "react"
import { Toast, type ToastTone } from "./Toast"

export function useToast(timeoutMs = 8000) {
  const [toast, setToast] = useState<{
    message: string
    tone: ToastTone
  } | null>(null)

  const show = useCallback(
    (message: string, tone: ToastTone = "success") =>
      setToast({ message, tone }),
    [],
  )

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), timeoutMs)
    return () => window.clearTimeout(timer)
  }, [toast, timeoutMs])

  const node = toast ? (
    <Toast
      message={toast.message}
      tone={toast.tone}
      onClose={() => setToast(null)}
    />
  ) : null

  return { show, node }
}
