import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "Twiggy Genie", description: "Order food by chatting" };
const themeInit = `(function(){try{var t=localStorage.getItem("twiggy-theme");document.documentElement.dataset.theme=t==="dark"?"dark":"light"}catch(e){document.documentElement.dataset.theme="light"}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body>{children}</body>
    </html>
  );
}