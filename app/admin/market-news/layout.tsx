import type { ReactNode } from "react";
import { newsFontClass } from "@/app/market-news/_components/fonts";
import { AdminNewsShell } from "./_components/AdminNewsShell";

export default function MarketNewsAdminLayout({ children }: { children: ReactNode }) {
  return <div className={newsFontClass}><AdminNewsShell>{children}</AdminNewsShell></div>;
}
