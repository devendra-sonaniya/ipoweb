import type { Metadata } from "next";
import { safeAdminNext } from "@/lib/adminSessionToken";
import LoginForm from "./LoginForm";

export const metadata: Metadata = { title: "Admin Login | IPOWEB", robots: { index: false, follow: false } };

type Props = { searchParams: Promise<{ next?: string | string[]; expired?: string | string[] }> };

export default async function AdminLoginPage({ searchParams }: Props) {
  const params = await searchParams;
  const next = safeAdminNext(Array.isArray(params.next) ? params.next[0] : params.next);
  return <LoginForm next={next} expired={Boolean(params.expired)} />;
}
