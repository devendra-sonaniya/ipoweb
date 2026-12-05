import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { getIPOBySlug } from "@/lib/ipoRepository";
import {
  SeoPageLayout,
  createPageMetadata,
} from "@/lib/seo";

type Props = {
  children: ReactNode;
  params: Promise<{ slug: string }>;
};

type IPOSEORecord = {
  name: string;
  type?: unknown;
  priceBand?: unknown;
  gmp?: unknown;
  gmpHistory?: unknown;
  openDate?: unknown;
  closeDate?: unknown;
  allotmentDate?: unknown;
  registrar?: unknown;
  subscription?: unknown;
  listingDate?: unknown;
  listingPrice?: unknown;
  companyOverview?: unknown;
  overview?: unknown;
  strengths?: unknown;
  risks?: unknown;
};

function text(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : "";
}

function getIPOSEO(ipo: IPOSEORecord, slug: string) {
  const name = ipo.name;
  const shortName = name.length > 36 ? `${name.slice(0, 33).trimEnd()}…` : name;
  const titleParts = [`${shortName} IPO`];
  const hasGMP = Boolean(text(ipo.gmp) || (Array.isArray(ipo.gmpHistory) && ipo.gmpHistory.length));
  const supportedTerms = [
    hasGMP ? "GMP Today" : "",
    text(ipo.priceBand) ? "Price" : "",
    text(ipo.allotmentDate) || text(ipo.registrar) ? "Allotment" : "",
    text(ipo.subscription) ? "Subscription" : "",
    text(ipo.listingDate) || text(ipo.listingPrice) ? "Listing" : "",
    text(ipo.companyOverview) || text(ipo.overview) || text(ipo.strengths) || text(ipo.risks) ? "Review" : "",
  ].filter(Boolean);
  for (const term of supportedTerms) {
    if (`${[...titleParts, term].join(", ")} | IPOWEB`.length > 68) break;
    titleParts.push(term);
  }
  if (titleParts.length === 1) titleParts.push("Details");

  const details = [`Check ${name} IPO details`];
  if (text(ipo.type)) details.push(`${text(ipo.type)} issue`);
  if (text(ipo.priceBand)) details.push(`price band ${text(ipo.priceBand)}`);
  if (hasGMP) details.push("latest IPO GMP");
  if (text(ipo.openDate) || text(ipo.closeDate)) details.push("open and close dates");
  if (text(ipo.subscription)) details.push(`subscription status ${text(ipo.subscription)}`);
  if (text(ipo.allotmentDate) || text(ipo.registrar)) details.push("allotment information");
  if (text(ipo.listingDate) || text(ipo.listingPrice)) details.push("listing details");

  const fullDescription = `${details.join(", ")}. View available company and issue information on IPOWEB.in.`;
  const description = fullDescription.length > 165
    ? `${fullDescription.slice(0, 161).replace(/\s+\S*$/, "")}…`
    : fullDescription;

  return {
    title: `${titleParts.join(", ")} | IPOWEB`,
    description,
    path: `/ipo/${slug}`,
  };
}

export async function generateMetadata({
  params,
}: Omit<Props, "children">): Promise<Metadata> {
  const { slug } = await params;
  const lookup = await getIPOBySlug(slug);

  if (!lookup) notFound();

  const seo = getIPOSEO(lookup.ipo as IPOSEORecord, lookup.canonicalSlug);

  return createPageMetadata({
    ...seo,
    keywords: [
      `${lookup.ipo.name} IPO`,
      `${lookup.ipo.name} IPO GMP`,
      `${lookup.ipo.name} IPO review`,
      `${lookup.ipo.name} IPO subscription`,
      `${lookup.ipo.name} IPO allotment`,
      `${lookup.ipo.name} IPO listing`,
      `${lookup.ipo.name} listing date`,
    ],
  });
}

export default async function IPODetailLayout({ children, params }: Props) {
  const { slug } = await params;
  const lookup = await getIPOBySlug(slug);

  if (!lookup) notFound();

  const seo = getIPOSEO(lookup.ipo as IPOSEORecord, lookup.canonicalSlug);

  return (
    <SeoPageLayout
      name={seo.title}
      description={seo.description}
      path={seo.path}
      breadcrumbLabel={`${lookup.ipo.name} IPO`}
    >
      {children}
    </SeoPageLayout>
  );
}
