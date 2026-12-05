import type { ReactNode } from "react";
import { SeoPageLayout, createPageMetadata } from "@/lib/seo";

const title = "Mainboard IPO 2026 – GMP, Subscription & IPO List | IPOWEB";
const description =
  "Track the Mainboard IPO list for 2026 with upcoming and current IPO GMP, subscription, allotment, price bands, dates and listing information.";

export const metadata = createPageMetadata({
  title,
  description,
  path: "/mainboard-ipo",
  keywords: ["Mainboard IPO", "NSE IPO", "BSE IPO"],
});

export default function MainboardLayout({ children }: { children: ReactNode }) {
  return (
    <SeoPageLayout
      name={title}
      description={description}
      path="/mainboard-ipo"
      breadcrumbLabel="Mainboard IPO"
    >
      {children}
    </SeoPageLayout>
  );
}
