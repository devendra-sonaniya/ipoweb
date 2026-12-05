"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { useAdminNews } from "../../_components/AdminNewsShell";
import { NewsEditor, type EditableArticle } from "../../_components/NewsEditor";

export default function EditMarketNewsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { api } = useAdminNews();
  const [article, setArticle] = useState<EditableArticle | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api<{ article: EditableArticle }>(`/api/admin/market-news/${encodeURIComponent(id)}`).then((result) => {
      if (!active) return;
      if (result.ok) setArticle(result.data.article); else setError(result.message);
    });
    return () => { active = false; };
  }, [api, id]);

  if (error) return <p className="rounded-xl bg-rose-50 p-6 text-center font-semibold text-rose-800">{error} <Link href="/admin/market-news" className="underline">Back to news</Link></p>;
  if (!article) return <p className="p-8 text-center text-neutral-500">Loading article…</p>;
  return <NewsEditor key={article.id} article={article} />;
}
