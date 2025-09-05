import { NextConfig } from "next";

const nextConfig = (
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _phase: string,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _defaultConfig: Record<string, unknown>
): NextConfig => {
  const APP_ENV = process.env.APP_ENV;

  const env = {
    NEXT_PUBLIC_API_URL: "http://localhost:3000/api",
    SECRET_API_KEY: "",
  };

  switch (APP_ENV) {
    case "production":
      env.NEXT_PUBLIC_API_URL = "";
      env.SECRET_API_KEY = "";
      break;
    case "stage":
      env.NEXT_PUBLIC_API_URL = "";
      env.SECRET_API_KEY = "";
      break;
    default:
      env.NEXT_PUBLIC_API_URL = "";
      env.SECRET_API_KEY = "";
  }

  return {
    output: "standalone",
    reactStrictMode: true,
    eslint: {
      ignoreDuringBuilds: false,
    },
    env,
    images: {
      //   remotePatterns: [
      //     {
      //       protocol: "https",
      //       hostname: "s3.ap-northeast-2.amazonaws.com",
      //     },
      //   ],
    },
  };
};

export default nextConfig;
