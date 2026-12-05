import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["pdf-parse"],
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
        source: "/listed-ipo-performance",
        destination: "/ipo-listing",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
