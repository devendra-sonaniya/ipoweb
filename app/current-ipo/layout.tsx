import type { ReactNode } from "react";
import { SeoPageLayout, createPageMetadata } from "@/lib/seo";

const title = "Current IPO 2026 – IPOs Open Today in India | IPOWEB";
const description = "Check current IPOs and new IPOs open today in India, including price bands, bidding dates, subscription status and complete IPO details.";

export const metadata = createPageMetadata({
  title,
  description,
  path: "/current-ipo",
  keywords: ["current IPO", "open IPO", "current IPO in India"],
});

export default function CurrentIPOLayout({ children }: { children: ReactNode }) {
  return <SeoPageLayout name={title} description={description} path="/current-ipo" breadcrumbLabel="Current IPO">{children}</SeoPageLayout>;
}
