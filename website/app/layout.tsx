import type { Metadata, Viewport } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Mark } from "@/components/Mark";
import { REPO_URL, SITE_NAME, SITE_URL, SOCIAL_IMAGE } from "@/lib/site";
import "../../packages/design-tokens/fonts.css";
import "../../packages/design-tokens/tokens.css";
import "./globals.css";

const description =
  "Short, practical lessons for software engineers building reliable AI systems in TypeScript, Python and Go.";

export const metadata: Metadata = {
  metadataBase: new URL(`${SITE_URL}/`),
  title: { default: `${SITE_NAME}: courses for software engineers`, template: `%s | ${SITE_NAME}` },
  description,
  openGraph: { type: "website", siteName: SITE_NAME, images: [SOCIAL_IMAGE] },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip" href="#main">Skip to content</a>
        <header className="site-header">
          <div className="wrap">
            <Link className="brand" href="/">
              <Mark />
              {SITE_NAME}
            </Link>
            <nav aria-label="Main">
              <Link href="/#courses">Courses</Link>
              <a href={REPO_URL}>GitHub</a>
            </nav>
          </div>
        </header>
        <main id="main">{children}</main>
        <footer className="site-footer">
          <div className="wrap">
            <p>Solid lines are code you control. Dashed lines are the model.</p>
            <a href={REPO_URL}>Source on GitHub</a>
          </div>
        </footer>
      </body>
    </html>
  );
}
