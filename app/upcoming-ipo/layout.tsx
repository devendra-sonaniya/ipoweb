import type { ReactNode } from "react";
import { SeoPageLayout, createPageMetadata } from "@/lib/seo";

const title = "Upcoming IPO 2026 – Mainboard & SME IPOs in India | IPOWEB";
const description =
  "Discover upcoming IPOs in India for 2026, including the next Mainboard and SME IPO open dates, price bands, latest GMP and listing dates.";

export const metadata = createPageMetadata({
  title,
  description,
  path: "/upcoming-ipo",
  keywords: ["upcoming IPO", "upcoming Mainboard IPO", "upcoming SME IPO"],
});

export default function UpcomingLayout({ children }: { children: ReactNode }) {
  return (
    <SeoPageLayout
      name={title}
      description={description}
      path="/upcoming-ipo"
      breadcrumbLabel="Upcoming IPOs"
    >
      {children}
    </SeoPageLayout>
  );
}
