import "./globals.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AuthSyncGate } from "./components/auth-sync-gate";
import { GlobalMenu } from "./components/global-menu";
import { MatchNotice } from "./components/match-notice";

export const metadata: Metadata = {
  title: "deau",
  description: "Blind matching app prototype",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ja">
      <body>
        <AuthSyncGate />
        <GlobalMenu />
        <MatchNotice />
        {children}
      </body>
    </html>
  );
}
