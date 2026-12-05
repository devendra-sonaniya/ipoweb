import type { ReactNode } from "react";
import { SeoPageLayout, createPageMetadata } from "@/lib/seo";

const title = "IPO GMP Today – Live Grey Market Premium List | IPOWEB";
const description =
  "Check IPO GMP today in India with the latest grey market premium list, estimated listing gain, price bands, IPO dates and subscription details.";

export const metadata = createPageMetadata({
  title,
  description,
  path: "/ipo-gmp",
  keywords: [
    "IPO GMP Today",
    "Latest IPO GMP",
    "IPO Grey Market Premium",
    "Today IPO GMP",
    "Upcoming IPO GMP",
    "IPO GMP Live",
    "IPO Listing Gain",
  ],
});

export default function IPOGMPLayout({ children }: { children: ReactNode }) {
  return (
    <SeoPageLayout
      name={title}
      description={description}
      path="/ipo-gmp"
      breadcrumbLabel="IPO GMP Today"
    >
      {children}
    </SeoPageLayout>
  );
}
