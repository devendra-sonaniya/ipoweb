import type { ReactNode } from "react";
import { SeoPageLayout, createPageMetadata } from "@/lib/seo";

const title = "IPO Subscription Status Today – Live QIB, NII & Retail | IPOWEB";
const description = "Check IPO subscription status today with the latest QIB, NII, retail, employee, shareholder and total subscription ratios.";

export const metadata = createPageMetadata({ title, description, path: "/ipo-subscription", keywords: ["IPO subscription status", "IPO subscription", "QIB subscription", "retail IPO subscription"] });

export default function IPOSubscriptionLayout({ children }: { children: ReactNode }) {
  return <SeoPageLayout name={title} description={description} path="/ipo-subscription" breadcrumbLabel="IPO Subscription Status">{children}</SeoPageLayout>;
}
