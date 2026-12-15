import type { Metadata, Viewport } from "next";
import { Hanken_Grotesk } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/components/providers/auth-provider";
import { CurrencyProvider } from "@/components/providers/currency-provider";
import { SmoothScrollProvider } from "@/components/providers/smooth-scroll-provider";
import { VoyaToaster } from "@/components/ui/voya-toaster";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
};

const hankenGrotesk = Hanken_Grotesk({
  variable: "--font-hanken-grotesk",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800", "900"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Voya — Travel Planning & Booking",
  description: "Direct intercontinental flights, curated stays, multi-currency itineraries, and travel stories.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${hankenGrotesk.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(sessionStorage.getItem('voya_hero_seen')==='1'){document.documentElement.setAttribute('data-hero-seen','1')}}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col">
        <SmoothScrollProvider>
          <AuthProvider>
            <CurrencyProvider>
              {children}
              <VoyaToaster />
            </CurrencyProvider>
          </AuthProvider>
        </SmoothScrollProvider>
      </body>
    </html>
  );
}
