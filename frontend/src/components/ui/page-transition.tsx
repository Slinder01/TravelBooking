import { Suspense, ViewTransition } from "react";

interface PageTransitionProps {
  children: React.ReactNode;
}

/**
 * Page-level native React 19 ViewTransition wrapper.
 * Place directly at the top of each page component (never wrapping {children} in a layout)
 * so hierarchical navigations glide directionally and lateral/browser navigations crossfade.
 */
export function PageTransition({ children }: PageTransitionProps) {
  return (
    <ViewTransition
      enter={{
        "nav-forward": "vt-nav-forward",
        "nav-back": "vt-nav-back",
        default: "vt-page-crossfade",
      }}
      exit={{
        "nav-forward": "vt-nav-forward",
        "nav-back": "vt-nav-back",
        default: "vt-page-crossfade",
      }}
      default="none"
    >
      {children}
    </ViewTransition>
  );
}

interface SuspenseRevealProps {
  fallback: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/**
 * Animates async Suspense skeleton -> content handoffs without double-animating warm
 * prefetched navigations (host element sits outside Suspense per React ViewTransition rules).
 */
export function SuspenseReveal({
  fallback,
  children,
  className = "flex-1 flex flex-col",
}: SuspenseRevealProps) {
  return (
    <div className={className}>
      <Suspense
        fallback={
          <ViewTransition exit="vt-skeleton-out" default="none">
            {fallback}
          </ViewTransition>
        }
      >
        <ViewTransition enter="vt-content-in" default="none">
          {children}
        </ViewTransition>
      </Suspense>
    </div>
  );
}
