import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["pdf-parse", "amphtml-validator"],
  // The Web Story publish route renders posters and checks text fit with the bundled Noto fonts.
  outputFileTracingIncludes: {
    "/api/admin/web-stories/[id]/actions": ["./scripts/web-stories/fonts/**/*"],
  },
  images: {
    // Market News featured images uploaded to Cloudinary (restricted to this account when configured).
    remotePatterns: [{
      protocol: "https",
      hostname: "res.cloudinary.com",
      pathname: process.env.CLOUDINARY_CLOUD_NAME ? `/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload/**` : "/**",
    }],
  },
  async redirects() {
    return [
      {
        source: "/gmp",
        destination: "/ipo-gmp",
        permanent: true,
      },
      {
        source: "/allotment-status",
        destination: "/ipo-allotment-status",
        permanent: true,
      },
      {
        // Was a 307 from redirect() in app/faqs/page.tsx; a permanent redirect consolidates it into /ipo-faq.
        source: "/faqs",
        destination: "/ipo-faq",
        permanent: true,
      },
      {
        source: "/listed-ipo-performance",
        destination: "/ipo-listing",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
