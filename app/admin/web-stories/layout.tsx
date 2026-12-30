import type { ReactNode } from "react";
import { StoriesShell } from "./_components/StoriesShell";

/** Admin → Web Stories (behind the /admin login gate in proxy.ts; every API call re-checks the session). */
export default function WebStoriesAdminLayout({ children }: { children: ReactNode }) {
  return <StoriesShell>{children}</StoriesShell>;
}
