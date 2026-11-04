import type { ComponentProps } from "react";
import { Modal } from "@/components/ui/Modal";

// Keep security content spacing separate from the shared auth/admin modal API.
export function SecurityDialog({ children, footer, ...props }: ComponentProps<typeof Modal>) {
  return (
    <Modal
      {...props}
      footer={footer && (
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          {footer}
        </div>
      )}
    >
      <div className="space-y-5 p-6">{children}</div>
    </Modal>
  );
}
