import type { ReactNode } from "react";
import { DashboardFooter, DashboardHeader } from "@/app/components/DashboardChrome";
import { getPublicIPOs } from "@/lib/publicIPOs";
import { newsFontClass } from "./_components/fonts";

export default async function MarketNewsLayout({ children }: { children: ReactNode }) {
  const ipos = (await getPublicIPOs()).map(({ name, slug, type }) => ({ name, slug, type }));
  return (
    <div className={`min-h-screen bg-[#fff] text-neutral-900 ${newsFontClass}`}>
      <DashboardHeader ipos={ipos} />
      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">{children}</main>
      <DashboardFooter />
    </div>
  );
}
