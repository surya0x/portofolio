// @ts-check
import { defineConfig } from "astro/config";

// Change this to the real deploy origin — it feeds canonical + og:url.
const SITE = "https://surya0x.vercel.app";

export default defineConfig({
  site: SITE,
  build: {
    // Small stylesheets get inlined so the page has no render-blocking CSS request.
    inlineStylesheets: "auto",
  },
  vite: {
    build: {
      cssMinify: "lightningcss",
    },
  },
});
