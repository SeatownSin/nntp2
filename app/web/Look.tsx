import { useId } from "react";
import { THEMES } from "./themes/list.ts";
import { type Look as Choice, type Scheme, useTheme } from "./useTheme.ts";

const LOOKS: readonly { readonly look: Choice; readonly name: string }[] = [
  { look: "system", name: "Match the system" },
  { look: "light", name: "Light" },
  { look: "dark", name: "Dark" },
];

const PICKERS: readonly { readonly scheme: Scheme; readonly name: string }[] = [
  { scheme: "light", name: "Light theme" },
  { scheme: "dark", name: "Dark theme" },
];

/** Chooses between a light and a dark look, and the theme for each. */
export function Look() {
  const theme = useTheme();
  const name = useId();
  return (
    <>
      <fieldset className="look">
        <legend>
          <h3>Look</h3>
        </legend>
        {LOOKS.map((l) => (
          <label key={l.look} className="check small">
            <input type="radio" name={name} checked={theme.look === l.look} onChange={() => theme.setLook(l.look)} />
            {l.name}
          </label>
        ))}
      </fieldset>
      <details className="more">
        <summary>More themes</summary>
        <div className="choices">
          {PICKERS.map(({ scheme, name }) => (
            <label key={scheme}>
              {name}
              <select value={theme[scheme].id} onChange={(e) => theme.setTheme(scheme, e.target.value)}>
                {THEMES.filter((t) => t.scheme === scheme).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </details>
      {/* A theme picked for the look that is not on changes nothing to see. */}
      <p role="status" className="muted small">
        Showing now: {theme.showing.name}
      </p>
    </>
  );
}
