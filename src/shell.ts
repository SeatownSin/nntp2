/**
 * Commands for someone to run in a terminal, written for the shell of the
 * computer that runs nntp2: PowerShell on Windows, and a POSIX shell
 * elsewhere. Imports nothing, so that the page can use it too. Code that runs
 * in Node takes the shell from `SHELL` in `src/files.ts`, and the page from
 * `Status`.
 */
import type { Shell } from "./views.ts";

/**
 * Where to paste the commands. They are PowerShell's on Windows, and the
 * command prompt there reads them otherwise.
 */
export function terminal(shell: Shell): string {
  return shell === "powershell" ? "PowerShell" : "a terminal";
}

/** `word` as the shell reads it back: as it is when nothing in it means anything to the shell, else in quotes. */
export function quote(shell: Shell, word: string): string {
  if (shell === "powershell") {
    // PowerShell ends a quoted word at a curly quote too, and reads any of them twice as one.
    return /^[\w\\/.:-]+$/.test(word) ? word : `'${word.replaceAll(/['‘’‚‛]/g, "$&$&")}'`;
  }
  return /^[\w/.:@%+=,-]+$/.test(word) ? word : `'${word.replaceAll("'", `'\\''`)}'`;
}

/**
 * `commands`, each run only when the one before it worked, on one line or,
 * with `onLines`, one to a line. Windows PowerShell 5.1, the one that comes
 * with Windows, has no `&&`, so there each waits on `$?` in braces.
 */
export function inOrder(shell: Shell, commands: readonly string[], onLines = false): string {
  const gap = onLines ? "\n" : " ";
  if (shell === "sh") return commands.join(` &&${gap}`);
  const [last = "", ...before] = [...commands].reverse();
  return before.reduce((rest, command) => `${command}; if ($?) {${gap}${rest} }`, last);
}

/** The script that installs what nntp2 needs, run in the folder of the code. */
export function installer(shell: Shell): string {
  return shell === "powershell" ? "install\\install.cmd" : "install/install.sh";
}

/** What starts the app, run in the folder of the code. */
export function starter(shell: Shell): string {
  return shell === "powershell" ? "cmd /c start.cmd" : "npm start";
}
