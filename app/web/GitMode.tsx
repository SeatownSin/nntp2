import { useId } from "react";
import type { GitMode } from "../types.ts";
import { useGitMode } from "./useGitMode.ts";

const MODES: readonly { readonly mode: GitMode; readonly name: string; readonly means: string }[] = [
  {
    mode: "https",
    name: "HTTPS",
    means: "Git reads GitHub over HTTPS. A public repository needs no sign-in.",
  },
  {
    mode: "cli",
    name: "CLI",
    means: "Git signs in to GitHub with its command-line tool, gh.",
  },
];

/**
 * The switch between the ways to reach GitHub. Every one on the page shows
 * the same choice. `explain` adds what the chosen one means.
 */
export function GitModeSwitch({ explain = false }: { explain?: boolean }) {
  const [mode, setMode] = useGitMode();
  const name = useId();
  return (
    <div className="git-mode small">
      <fieldset>
        <legend>Git mode</legend>
        {MODES.map((m) => (
          <label key={m.mode} title={m.means}>
            <input type="radio" name={name} checked={mode === m.mode} onChange={() => setMode(m.mode)} />
            {m.name}
          </label>
        ))}
      </fieldset>
      {explain && (
        <p className="muted">
          {MODES.find((m) => m.mode === mode)!.means} If that fails, the other ways are tried too.
        </p>
      )}
    </div>
  );
}
