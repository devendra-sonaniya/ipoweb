import type { ReactNode } from "react";
import { SeoPageLayout, createPageMetadata } from "@/lib/seo";

const title = "IPO Listing Today – Price, Gain & Listed IPOs | IPOWEB";
const description = "Track IPOs listed today with listing dates, issue prices, listing prices and actual listing gain calculations for Mainboard and SME IPOs.";

export const metadata = createPageMetadata({ title, description, path: "/ipo-listing", keywords: ["IPO listing today", "IPO listing", "IPO listing price", "IPO listing gain"] });

export default function IPOListingLayout({ children }: { children: ReactNode }) {
  return <SeoPageLayout name={title} description={description} path="/ipo-listing" breadcrumbLabel="IPO Listing">{children}</SeoPageLayout>;
}
