/**
 * Making the user's content repository on GitHub, through GitHub's own
 * command-line tool, `gh`, which holds their sign-in. This is the only file
 * that runs `gh`. Any other host works too: the user makes the repository
 * there and gives its URL.
 */
import { execFile } from "node:child_process";

/** GitHub could not be asked, or said no. The message says what to do. */
export class GitHubError extends Error {}

export interface Hosted {
  /** Its git URL, over SSH or HTTPS as the user chose for `gh`. */
  readonly location: string;
  readonly isPublic: boolean;
}

/** Runs `gh`, which never stops to ask. `missing` stands for GitHub's answer that there is no such repository. */
function gh(args: readonly string[], missing?: RegExp): Promise<string | undefined> {
  const env = { ...process.env, GH_PROMPT_DISABLED: "1", GH_NO_UPDATE_NOTIFIER: "1", NO_COLOR: "1" };
  return new Promise((resolve, reject) => {
    execFile("gh", args, { env, timeout: 60_000 }, (error, stdout, stderr) => {
      if (error === null) resolve(stdout.trim());
      else if (missing?.test(stderr)) resolve(undefined);
      else if (error.code === "ENOENT") {
        reject(
          new GitHubError(
            "GitHub's command-line tool, gh, is not installed. Run install/install.sh, or make the repository on github.com and give its URL.",
          ),
        );
      } else if (error.code === 4) {
        // What `gh` exits with when nobody is signed in.
        reject(
          new GitHubError(
            'this computer is not signed in to GitHub. In a terminal, run "gh auth login", choose HTTPS, then try again.',
          ),
        );
      } else reject(new GitHubError(`GitHub did not do it: ${stderr.trim() || error.message}`));
    });
  });
}

/** `<account>/<name>` in the account that `gh` is signed in to. */
export async function inYourAccount(name: string): Promise<string> {
  return `${await gh(["api", "user", "--jq", ".login"])}/${name}`;
}

/** The repository `<account>/<name>`, or undefined if GitHub has none. */
export async function findRepository(fullName: string): Promise<Hosted | undefined> {
  const found = await gh(
    ["repo", "view", fullName, "--json", "url,sshUrl,visibility"],
    /Could not resolve to a Repository/,
  );
  if (found === undefined) return undefined;
  const { url, sshUrl, visibility } = JSON.parse(found) as { url: string; sshUrl: string; visibility: string };
  const protocol = await gh(["config", "get", "git_protocol", "--host", "github.com"]);
  return { location: protocol === "ssh" ? sshUrl : `${url}.git`, isPublic: visibility === "PUBLIC" };
}

/** Makes `<account>/<name>` on GitHub, public and with nothing in it. */
export async function createRepository(fullName: string): Promise<void> {
  await gh(["repo", "create", fullName, "--public", "--description", "Signed posts, written with nntp2"]);
}
