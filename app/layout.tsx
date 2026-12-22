import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { cn } from "@/lib/utils";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PrintPreviewHost } from "@/components/print-preview-host";

// Self-hosted so Dokploy/Nixpacks builds do not depend on Google Fonts.
// next/font/google on Next 16.3.2 fails when Google returns extensionless /l/font URLs.
const heading = localFont({
  src: "./fonts/outfit-latin-wght-normal.woff2",
  variable: "--font-heading",
  weight: "100 900",
  display: "swap",
});

const sans = localFont({
  src: "./fonts/work-sans-latin-wght-normal.woff2",
  variable: "--font-sans",
  weight: "100 900",
  display: "swap",
});

const geistMono = localFont({
  src: "./fonts/geist-mono-latin-wght-normal.woff2",
  variable: "--font-geist-mono",
  weight: "100 900",
  display: "swap",
});

export const metadata: Metadata = {
  title: "MediFlow",
  description:
    "MediFlow is a platform for managing clinic visits, payments, and care teams.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn(
        "h-full antialiased font-sans",
        heading.variable,
        sans.variable,
        geistMono.variable,
      )}
    >
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          forcedTheme="light"
          enableSystem={false}
          storageKey="mediflow-theme"
        >
          <TooltipProvider>{children}</TooltipProvider>
          <PrintPreviewHost />
          <Toaster position="top-right" richColors />
        </ThemeProvider>
      </body>
      <script defer src="https://mediflow-analytics.apxcore.io/script.js" data-website-id="37337e0c-a77a-4c62-8e78-afee944be763"></script>
    </html>
  );
}
