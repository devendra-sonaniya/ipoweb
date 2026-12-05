import type { ReactNode } from "react";
import { SeoPageLayout, createPageMetadata } from "@/lib/seo";

const title = "SME IPO 2026 – GMP, Subscription & SME IPO List | IPOWEB";
const description =
  "Track the SME IPO list for 2026 with upcoming and current SME IPO GMP, subscription, allotment, price bands, dates and listing information.";

export const metadata = createPageMetadata({
  title,
  description,
  path: "/sme-ipo",
  keywords: ["SME IPO", "BSE SME IPO", "NSE Emerge IPO"],
});

export default function SMELayout({ children }: { children: ReactNode }) {
  return (
    <SeoPageLayout
      name={title}
      description={description}
      path="/sme-ipo"
      breadcrumbLabel="SME IPO"
    >
      {children}
    </SeoPageLayout>
  );
}
