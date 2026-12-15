/**
 * The commands the page shows for someone to copy into a terminal. Each is
 * written for the shell of the computer the server runs on, which `Status`
 * gives, and each path in it is quoted for that shell: a folder such as
 * `C:\Users\Brian Kantor`, or `/Users/Brian Kantor`, has a space in it.
 */
import type { Shell } from "../types.ts";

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
    return /^[\w\\/.:-]+$/.test(word) ? word : `'${word.replaceAll(/['\u2018\u2019\u201A\u201B]/g, "$&$&")}'`;
  }
  return /^[\w/.:@%+=,-]+$/.test(word) ? word : `'${word.replaceAll("'", `'\\''`)}'`;
}

/** Where the last name in a path starts. Windows takes "\" and "/" alike. */
function lastSeparator(shell: Shell, p: string): number {
  return shell === "powershell" ? Math.max(p.lastIndexOf("/"), p.lastIndexOf("\\")) : p.lastIndexOf("/");
}

/** The directory a path is in. */
export function parent(shell: Shell, p: string): string {
  const dir = p.slice(0, lastSeparator(shell, p));
  if (shell === "powershell") return /^[A-Za-z]:$/.test(dir) ? `${dir}\\` : dir || "\\";
  return dir || "/";
}

/** The last name in a path. */
export function base(shell: Shell, p: string): string {
  return p.slice(lastSeparator(shell, p) + 1);
}

/** Clones a content repository into `meDir` by hand. */
export function cloneCommands(shell: Shell, meDir: string): string {
  return `cd ${quote(shell, parent(shell, meDir))}\ngit clone <git URL> ${quote(shell, base(shell, meDir))}`;
}

/**
 * Copies a backed-up key file into place, readable by its owner alone from
 * the moment it exists, as `createKeyFile` makes one: another account that
 * opened it before then could read the key after. With `sh`, the `umask`
 * gives the copy the mode `0600` as it is made. Windows has no modes, and a
 * new file there takes the permissions of its folder, so the copy is made in
 * a new folder that `icacls` has first made the user's alone, then moved
 * into place and given a list of its own.
 */
export function keyCommands(shell: Shell, keyFile: string): string {
  const cd = `cd ${quote(shell, parent(shell, keyFile))}`;
  const name = quote(shell, base(shell, keyFile));
  if (shell !== "powershell") return `${cd}\n(umask 077 && cp <your backup> ${name})`;
  const me = '"${env:USERDOMAIN}\\${env:USERNAME}';
  return [
    cd,
    "mkdir nntp2-new-key",
    `icacls nntp2-new-key /inheritance:r /grant:r ${me}:(OI)(CI)F"`,
    `Copy-Item <your backup> nntp2-new-key\\${name}`,
    `Move-Item nntp2-new-key\\${name} ${name}`,
    "rmdir nntp2-new-key",
    `icacls ${name} /inheritance:r /grant:r ${me}:F"`,
  ].join("\n");
}

/**
 * Removes the profiles of `others` from the content repository at `meDir`,
 * and commits as a publish does, with `name` and the address of `publicKey`,
 * so that git's own name and email are not published.
 */
export function removeProfilesCommands(
  shell: Shell,
  meDir: string,
  others: readonly string[],
  name: string,
  publicKey: string,
): string {
  const author = `-c user.name=${quote(shell, name)} -c user.email=${publicKey}@nntp2.invalid`;
  return `cd ${quote(shell, meDir)}\ngit rm -r ${others.join(" ")}\ngit ${author} commit -m "Remove other profiles"\ngit push`;
}
