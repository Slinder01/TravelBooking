"use client";

import { ErrorBoundaryView } from "@/components/ui/error-boundary-view";

export default function PlatformError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return <ErrorBoundaryView error={error} retry={retry} />;
}
