"use client";

import { use, useEffect, useState } from "react";
import { IpoStoryEditor, type AdminIpoStory } from "../_components/IpoStoryEditor";
import { ManualStoryEditor, type AdminContentStory } from "../_components/ManualStoryEditor";
import { NewsStoryEditor } from "../_components/NewsStoryEditor";
import { useStoriesApi } from "../_components/StoriesShell";

/** Story editor: the editor of the story's type (IPO Auto, Manual Image or News). */
export default function StoryEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const api = useStoriesApi();
  const [story, setStory] = useState<AdminIpoStory | AdminContentStory | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api<{ story: AdminIpoStory | AdminContentStory }>(`/api/admin/web-stories/${id}`).then((r) => {
      if (!active) return;
      if (r.ok) setStory(r.data.story); else setError(r.message);
    });
    return () => { active = false; };
  }, [api, id]);

  if (!story) return <p className="p-8 text-center text-neutral-500">{error || "Loading story…"}</p>;
  if (story.storyType === "MANUAL_IMAGE") return <ManualStoryEditor key={id} id={id} initial={story as AdminContentStory} />;
  if (story.storyType === "NEWS") return <NewsStoryEditor key={id} id={id} initial={story as AdminContentStory} />;
  return <IpoStoryEditor key={id} id={id} initial={story as AdminIpoStory} />;
}
