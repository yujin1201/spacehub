import type { Metadata } from "next";
import localFont from "next/font/local";
import "@/styles/globals.css";

const pretendard = localFont({
  src: "../styles/fonts/PretendardVariable.woff2",
  variable: "--font-pretendard",
});

export async function generateMetadata(): Promise<Metadata> {
  const title = "APP";
  const description = "Addcon - Management Platform";
  return {
    title,
    description,
    openGraph: {
      // url,
      title,
      description,
      // images: [{ url: img_url, width, height, alt: title }],
      // siteName: "BFA",
    },
    // icons: {
    //   icon: `/ic_logo-icon.svg`,
    // },
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${pretendard.className}`}>{children}</body>
    </html>
  );
}
