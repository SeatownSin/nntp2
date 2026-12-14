/** Written by scripts/themes.ts from https://github.com/mbadolato/iTerm2-Color-Schemes, commit 5783badbcf8c662f26d30673d27831003d1db51f. Do not edit it. See NOTICE.md. */
export interface Theme {
  readonly id: string;
  readonly name: string;
  readonly scheme: "light" | "dark";
}

/** The first of each scheme is the default. */
export const THEMES: readonly Theme[] = [
  { id: "github-light-default", name: "GitHub Light Default", scheme: "light" },
  { id: "github-light-high-contrast", name: "GitHub Light High Contrast", scheme: "light" },
  { id: "xcode-light-hc", name: "Xcode Light hc", scheme: "light" },
  { id: "nvim-light", name: "Nvim Light", scheme: "light" },
  { id: "zenbones", name: "Zenbones", scheme: "light" },
  { id: "vimbones", name: "Vimbones", scheme: "light" },
  { id: "neobones-light", name: "Neobones Light", scheme: "light" },
  { id: "breadog", name: "Breadog", scheme: "light" },
  { id: "clear-paper", name: "Clear Paper", scheme: "light" },
  { id: "shuimo-day", name: "Shuimo Day", scheme: "light" },
  { id: "zacess-warm-light", name: "Zacess Warm Light", scheme: "light" },
  { id: "lumina-dusk-light", name: "Lumina Dusk Light", scheme: "light" },
  { id: "catppuccin-mocha", name: "Catppuccin Mocha", scheme: "dark" },
  { id: "tokyonight-night", name: "TokyoNight Night", scheme: "dark" },
  { id: "github-dark-default", name: "GitHub Dark Default", scheme: "dark" },
  { id: "github-dark-high-contrast", name: "GitHub Dark High Contrast", scheme: "dark" },
  { id: "everforest-dark-hard", name: "Everforest Dark Hard", scheme: "dark" },
  { id: "kanagawa-dragon", name: "Kanagawa Dragon", scheme: "dark" },
  { id: "ayu-mirage", name: "Ayu Mirage", scheme: "dark" },
  { id: "iceberg-dark", name: "Iceberg Dark", scheme: "dark" },
  { id: "aura", name: "Aura", scheme: "dark" },
  { id: "nvim-dark", name: "Nvim Dark", scheme: "dark" },
  { id: "synthwave-everything", name: "Synthwave Everything", scheme: "dark" },
  { id: "vesper", name: "Vesper", scheme: "dark" },
];
