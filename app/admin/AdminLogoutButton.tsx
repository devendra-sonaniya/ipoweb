"use client";

import { useState } from "react";
import { adminLogout } from "@/lib/adminClient";

export default function AdminLogoutButton({ className }: { className?: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" disabled={busy} onClick={() => { setBusy(true); void adminLogout(); }} className={className}>
      {busy ? "Logging out…" : "Logout"}
    </button>
  );
}
