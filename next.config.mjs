/** @type {import('next').NextConfig} */
const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
  : "zhdvfvrqgunjickiaoqi.supabase.co";

const nextConfig = {
  reactStrictMode: true,
  images: {
    // Сжатие картинок из Supabase Storage на нашем сервере (см. lib/img.ts)
    remotePatterns: [{ protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/object/public/**" }],
    formats: ["image/webp"],
    minimumCacheTTL: 60 * 60 * 24 * 30,
  },
};

export default nextConfig;
