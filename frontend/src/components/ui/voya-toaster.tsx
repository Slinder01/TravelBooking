"use client";

import { useEffect, type CSSProperties } from "react";
import { Toaster, toast, useSonner } from "sonner";
import {
  CheckIcon,
  CloseIcon,
  DangerCircleIcon,
  DangerTriangleIcon,
  InfoCircleIcon,
  RestartIcon,
} from "@/components/ui/icons";

export function VoyaToaster() {
  const { toasts } = useSonner();

  // Globally prevent duplicate toasts when repeated clicks fire un-keyed toast() calls
  useEffect(() => {
    if (toasts.length <= 1) return;
    const seen = new Set<string>();
    for (const item of toasts) {
      if (item.delete) continue;
      const titleText = typeof item.title === "string" ? item.title : "";
      const descText = typeof item.description === "string" ? item.description : "";
      if (!titleText) continue;
      const signature = `${item.type ?? "default"}::${titleText}::${descText}`;
      if (seen.has(signature)) {
        toast.dismiss(item.id);
      } else {
        seen.add(signature);
      }
    }
  }, [toasts]);

  return (
    <Toaster
      position="bottom-right"
      expand
      gap={10}
      visibleToasts={3}
      closeButton
      duration={4200}
      offset={{ bottom: 24, right: 24 }}
      mobileOffset={{ bottom: 16, left: 16, right: 16 }}
      style={{ "--width": "368px" } as CSSProperties}
      icons={{
        success: (
          <span className="voya-toast-badge voya-toast-badge--success">
            <CheckIcon className="w-[17px] h-[17px]" />
          </span>
        ),
        error: (
          <span className="voya-toast-badge voya-toast-badge--error">
            <DangerCircleIcon className="w-[17px] h-[17px]" />
          </span>
        ),
        warning: (
          <span className="voya-toast-badge voya-toast-badge--warning">
            <DangerTriangleIcon className="w-[17px] h-[17px]" />
          </span>
        ),
        info: (
          <span className="voya-toast-badge voya-toast-badge--info">
            <InfoCircleIcon className="w-[17px] h-[17px]" />
          </span>
        ),
        loading: (
          <span className="voya-toast-badge voya-toast-badge--loading">
            <RestartIcon className="w-[16px] h-[16px] animate-spin" />
          </span>
        ),
        close: <CloseIcon className="w-3.5 h-3.5" />,
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast: "voya-toast",
          icon: "voya-toast-icon",
          content: "voya-toast-content",
          title: "voya-toast-title",
          description: "voya-toast-description",
          closeButton: "voya-toast-close",
          actionButton: "voya-toast-action",
          cancelButton: "voya-toast-cancel",
        },
      }}
    />
  );
}
