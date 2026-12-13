import { Suspense } from "react";
import { SiteHeader } from "@/components/navigation/site-header";
import { EmailVerificationBanner } from "@/components/auth/email-verification-banner";
import { EditorialFooter } from "@/components/landing/editorial-footer";
import { VoyaWordmark } from "@/components/ui/voya-logo";

function SiteHeaderShell() {
  return (
    <header
      style={{ viewTransitionName: "voya-site-header" }}
      className="sticky top-0 z-50 w-full border-b border-[var(--rule)] bg-white/95 backdrop-blur-md"
    >
      <div className="max-w-[1440px] mx-auto px-6 sm:px-12 lg:px-[60px] h-20 flex items-center justify-between">
        <VoyaWordmark size="header" className="text-[var(--ink)] block" />
        <div className="w-11 h-11 rounded-full bg-[var(--panel-gray)]" aria-hidden="true" />
      </div>
    </header>
  );
}

export default function PlatformLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-white flex flex-col antialiased selection:bg-[var(--terracotta)] selection:text-white">
      <div className="print:hidden">
        <Suspense fallback={<SiteHeaderShell />}>
          <SiteHeader />
        </Suspense>
        <EmailVerificationBanner />
      </div>
      <div className="flex-1 flex flex-col">{children}</div>
      <div className="print:hidden">
        <EditorialFooter />
      </div>
    </div>
  );
}
