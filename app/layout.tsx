import "@fontsource-variable/geist/index.css";
import "./globals.css";
const title = "NEXORA — Business analytics";
const description =
  "Explore revenue, subscriptions, retention and customer activity across fictional businesses in an interactive analytics dashboard.";
export const metadata = {
  title,
  description,
  applicationName: "NEXORA",
  openGraph: { title, description, type: "website" },
  twitter: { card: "summary", title, description },
  robots:
    process.env.NEXT_PUBLIC_NEXORA_MODE === "supabase"
      ? { index: false, follow: false }
      : undefined,
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{document.documentElement.dataset.theme=localStorage.getItem('nexora-theme')||'dark'}catch{}",
          }}
        />
        {children}
      </body>
    </html>
  );
}
