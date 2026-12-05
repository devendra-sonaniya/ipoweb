import type { ReactNode } from "react";
import { SeoPageLayout, createPageMetadata } from "@/lib/seo";

const title = "IPO Allotment Status Today – Check Registrar Links | IPOWEB";
const description =
  "Check IPO allotment status today, find IPO allotment dates and open official registrar links using your application details.";

export const metadata = createPageMetadata({
  title,
  description,
  path: "/ipo-allotment-status",
  keywords: ["IPO allotment", "IPO registrar links", "allotment date"],
});

export default function IPOAllotmentLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <SeoPageLayout
      name={title}
      description={description}
      path="/ipo-allotment-status"
      breadcrumbLabel="IPO Allotment Status"
    >
      {children}
    </SeoPageLayout>
  );
}
