import type { Metadata } from "next";
import { socialImages } from "@/lib/social-images";
import localFont from "next/font/local";
import { DeferredThirdParties } from "@/components/analytics/deferred-third-parties";
import { IndustryMarketingTracker } from "@/components/analytics/industry-marketing-tracker";
import { WebMcpProvider } from "@/components/ai/webmcp-provider";
import { LanguageProvider } from "@/components/i18n/language-provider";
import { AnimationVisibilityProvider } from "@/components/ui/animation-visibility-provider";
import { SmoothScrollProvider } from "@/components/ui/smooth-scroll-provider";
import "lenis/dist/lenis.css";
import "./globals.css";

const PRIVACY_TOOLS_AUTOBLOCK_SRC =
  "https://cdn-demo.privacytools.com.br/public_api/banner/autoblock/v3/9a2p712151.js?t=1";
const PRIVACY_TOOLS_BANNER_STYLE_HREF =
  "https://cdn-demo.privacytools.com.br/public_api/banner/style/wv4g712151.css?t=1";
const PRIVACY_TOOLS_BANNER_SCRIPT_SRC =
  "https://cdn-demo.privacytools.com.br/public_api/banner/script/bottom/wv4g712151.js?t=1";

// O cdn-demo entrega o CSS como text/plain, e o navegador recusa folha de estilo de outro
// domínio com esse tipo. O script abaixo baixa o mesmo arquivo (o CDN libera CORS) e o aplica
// num <style>. A tag <link> continua no body para funcionar sozinha quando o tipo for corrigido.
const PRIVACY_TOOLS_STYLE_FALLBACK = `(function(){var h=${JSON.stringify(PRIVACY_TOOLS_BANNER_STYLE_HREF)};if(!window.fetch||document.getElementById("privacytools-banner-style"))return;fetch(h).then(function(r){return r.ok?r.text():""}).then(function(c){if(!c)return;var s=document.createElement("style");s.id="privacytools-banner-style";s.textContent=c;document.head.appendChild(s)}).catch(function(){})})();`;

const siteDescription =
  "Privacidade, LGPD e DPO as a Service para empresas que precisam de governança, tecnologia e segurança operacional.";

const jakarta = localFont({
  src: "./fonts/plus-jakarta-sans-latin-variable.woff2",
  variable: "--font-jakarta",
  weight: "200 800",
  style: "normal",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://togetherprivacy.tech"),
  title: {
    default: "TOGETHER Privacy & Tech",
    template: "%s | TOGETHER Privacy & Tech",
  },
  description: siteDescription,
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
    shortcut: ["/favicon.svg"],
  },
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    url: "/",
    siteName: "TOGETHER Privacy & Tech",
    title: "TOGETHER Privacy & Tech",
    description: siteDescription,
    images: [socialImages.home],
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        {/* Banner de cookies PrivacyTools: o autoblock precisa ser o primeiro script do head
            e síncrono, para bloquear os cookies de terceiros antes que eles carreguem. */}
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        <script src={PRIVACY_TOOLS_AUTOBLOCK_SRC} />
      </head>
      <body
        className={`${jakarta.variable} antialiased`}
      >
        <noscript>
          <iframe
            src="https://www.googletagmanager.com/ns.html?id=GTM-NRXBFNQN"
            height="0"
            width="0"
            style={{ display: "none", visibility: "hidden" }}
            title="Google Tag Manager"
          />
        </noscript>
        <DeferredThirdParties />
        <IndustryMarketingTracker />
        <WebMcpProvider />
        <AnimationVisibilityProvider />
        <SmoothScrollProvider>
          <LanguageProvider>{children}</LanguageProvider>
        </SmoothScrollProvider>
        {/* Banner de cookies PrivacyTools: estilo e script no final do body. */}
        <link rel="stylesheet" href={PRIVACY_TOOLS_BANNER_STYLE_HREF} />
        <script dangerouslySetInnerHTML={{ __html: PRIVACY_TOOLS_STYLE_FALLBACK }} />
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        <script type="text/javascript" src={PRIVACY_TOOLS_BANNER_SCRIPT_SRC} />
      </body>
    </html>
  );
}
