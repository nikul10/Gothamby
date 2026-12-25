import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import RubyPlugin from "vite-plugin-ruby";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [
    RubyPlugin(),
    react(),
    {
      name: "atlas-local-ocr",
      generateBundle() {
        // Tesseract resolves language files by their exact language code.
        this.emitFile({
          type: "asset",
          fileName: "ocr/eng.traineddata.gz",
          source: readFileSync(
            "node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
          ),
        });
      },
    },
  ],
});
