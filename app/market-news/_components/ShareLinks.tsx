import { FaFacebookF, FaLinkedinIn, FaTelegramPlane, FaWhatsapp } from "react-icons/fa";
import { FaXTwitter } from "react-icons/fa6";

export function ShareLinks({ url, title }: { url: string; title: string }) {
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(title);
  const links = [
    { label: "WhatsApp", href: `https://wa.me/?text=${t}%20${u}`, Icon: FaWhatsapp },
    { label: "X", href: `https://x.com/intent/post?url=${u}&text=${t}`, Icon: FaXTwitter },
    { label: "Telegram", href: `https://t.me/share/url?url=${u}&text=${t}`, Icon: FaTelegramPlane },
    { label: "LinkedIn", href: `https://www.linkedin.com/sharing/share-offsite/?url=${u}`, Icon: FaLinkedinIn },
    { label: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${u}`, Icon: FaFacebookF },
  ];
  return (
    <section aria-label="Share this article" className="mt-8 flex flex-wrap items-center gap-2 border-t border-neutral-200 pt-6">
      <span className="mr-1 text-sm font-bold text-neutral-700">Share:</span>
      {links.map(({ label, href, Icon }) => (
        <a key={label} href={href} target="_blank" rel="noopener noreferrer" aria-label={`Share on ${label}`} className="inline-flex size-10 items-center justify-center rounded-full border border-neutral-200 text-neutral-700 transition hover:border-emerald-700 hover:bg-emerald-50 hover:text-emerald-800">
          <Icon aria-hidden="true" />
        </a>
      ))}
    </section>
  );
}
