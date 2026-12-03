import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "넘버 클럽 | 등번호 하나로, 진짜 팬을 증명해",
  description: "내 팀의 등번호, 10초의 승부. 연습게임부터 친구들과의 5인 대전까지 즐기는 KBO 팬 퀴즈.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body className="antialiased">{children}</body>
    </html>
  );
}
