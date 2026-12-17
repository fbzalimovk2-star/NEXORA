import "@fontsource-variable/geist/index.css";
import "./globals.css";
export const metadata = { title: "NEXORA — Business analytics" };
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
