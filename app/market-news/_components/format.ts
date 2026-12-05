const formatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true,
});

export function formatNewsDate(iso: string | null | undefined) {
  if (!iso) return "";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : `${formatter.format(date)} IST`;
}

export const newsPath = (slug: string) => `/market-news/${slug}`;
export const newsCategoryPath = (slug: string) => `/market-news/category/${slug}`;
