import type { Metadata, Viewport } from "next";
import { Baloo_2, Inter, Mukta, Noto_Sans_Devanagari, Noto_Serif_Devanagari } from "next/font/google";
import "./globals.css";
import { I18nProvider } from "@/lib/i18n";
import { AppShell } from "@/components/AppShell";
import { AnalyticsScripts } from "@/components/AnalyticsScripts";
import { buildOrganizationSchema, buildWebSiteSchema, SITE_URL } from "@/lib/seo/schema";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const notoDevanagari = Noto_Sans_Devanagari({
  variable: "--font-noto-devanagari",
  subsets: ["devanagari"],
  weight: ["400", "600", "700"],
  display: "swap",
});

// Heading fonts for the public page templates (not preloaded: only the chosen template loads one).
const baloo = Baloo_2({
  variable: "--nf-baloo",
  subsets: ["devanagari", "latin"],
  weight: ["600", "700", "800"],
  display: "swap",
  preload: false,
});

const serifDevanagari = Noto_Serif_Devanagari({
  variable: "--nf-serif",
  subsets: ["devanagari", "latin"],
  weight: ["600", "700"],
  display: "swap",
  preload: false,
});

const mukta = Mukta({
  variable: "--nf-mukta",
  subsets: ["devanagari", "latin"],
  weight: ["400", "600", "800"],
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "मेडिलिस्ट | MediList (medilist.in)",
    template: "%s | MediList",
  },
  description:
    "मेडिलिस्ट (medilist.in): पास के मेडिकल स्टोर, डॉक्टर, क्लिनिक, अस्पताल और एम्बुलेंस की लिस्टिंग। दवा की उपलब्धता, समय और लाइसेंस देखें, सीधे संपर्क करें। स्टोर के लिए बिलिंग, स्टॉक, एक्सपायरी और Schedule H1 रजिस्टर।",
  applicationName: "MediList",
  manifest: "/manifest.json",
  alternates: {
    canonical: "/",
    languages: {
      "hi-IN": "/",
      "en-IN": "/",
    },
  },
  openGraph: {
    type: "website",
    siteName: "MediList (मेडिलिस्ट)",
    title: "मेडिलिस्ट | MediList — Nearby Medical Stores, Doctors, Hospitals & Ambulance",
    description:
      "पास के मेडिकल स्टोर, डॉक्टर, क्लिनिक, अस्पताल और एम्बुलेंस खोजें। दवा की उपलब्धता और समय देखें, सीधे संपर्क करें।",
    url: SITE_URL,
    locale: "hi_IN",
    alternateLocale: "en_IN",
  },
  twitter: {
    card: "summary_large_image",
    title: "MediList (मेडिलिस्ट) — Nearby Medical Stores, Doctors & Hospitals",
    description:
      "Find nearby medical stores, doctors, clinics, hospitals and 24x7 ambulance services across India.",
  },
  verification: {
    google: process.env.NEXT_PUBLIC_GSC_VERIFICATION || undefined,
  },
};

export const viewport: Viewport = {
  themeColor: "#0A5A72",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="hi"
      className={`${inter.variable} ${notoDevanagari.variable} ${baloo.variable} ${serifDevanagari.variable} ${mukta.variable} h-full`}
    >
      <body className="min-h-full flex flex-col bg-[var(--background)] text-[var(--foreground)]">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(buildOrganizationSchema()) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(buildWebSiteSchema()) }}
        />
        <I18nProvider>
          <AppShell>{children}</AppShell>
        </I18nProvider>
        <AnalyticsScripts />
      </body>
    </html>
  );
}
