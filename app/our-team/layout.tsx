import type { ReactNode } from "react";
import { SeoPageLayout, createPageMetadata } from "@/lib/seo";

const title = "Our Team | IPOWEB Market Intelligence";
const description =
  "Meet the team behind IPOWEB — leadership, IPO research, technology, data intelligence and financial communications.";

export const metadata = createPageMetadata({
  title,
  description,
  path: "/our-team",
  keywords: ["IPOWEB team", "IPOWEB founders", "IPO market intelligence"],
});

export default function OurTeamLayout({ children }: { children: ReactNode }) {
  return (
    <SeoPageLayout name={title} description={description} path="/our-team" breadcrumbLabel="Our Team">
      {children}
    </SeoPageLayout>
  );
}
