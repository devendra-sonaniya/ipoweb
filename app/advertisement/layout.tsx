import type { ReactNode } from "react";
import { SeoPageLayout, createPageMetadata } from "@/lib/seo";

const title = "Advertise with IPOWEB | Advertising & Brand Partnerships";
const description =
  "Advertise with IPOWEB and connect your brand with India's IPO and stock market audience through display banners, sponsored content and brand partnerships.";

export const metadata = createPageMetadata({
  title,
  description,
  path: "/advertisement",
  keywords: ["advertise with IPOWEB", "IPOWEB advertising", "financial advertising India"],
});

export default function AdvertisementLayout({ children }: { children: ReactNode }) {
  return (
    <SeoPageLayout name={title} description={description} path="/advertisement" breadcrumbLabel="Advertisement">
      {children}
    </SeoPageLayout>
  );
}
