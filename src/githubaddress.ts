/**
 * The addresses of repositories on GitHub, in the forms people copy them in,
 * and what someone may type to say whom they want to read. Runs in a browser.
 */

export interface GitHubRepository {
  /** The user or organisation it belongs to. */
  readonly account: string;
  readonly name: string;
}

const ACCOUNT = "[A-Za-z0-9][A-Za-z0-9_-]{0,38}";
const NAME = "[A-Za-z0-9._-]{1,100}";
/** An address in a browser, with or without its start, of the repository or of any page in it. */
const WEB = new RegExp(`^(?:https?://)?(?:www\\.)?github\\.com/(${ACCOUNT})/(${NAME})(?:[/?#].*)?$`, "i");
const SSH = new RegExp(`^(?:ssh://)?git@github\\.com[:/](${ACCOUNT})/(${NAME})/?$`, "i");
/** `@<account>`, the address of an account's page, or the name alone. */
const ACCOUNT_ONLY = new RegExp(`^(?:@|(?:https?://)?(?:www\\.)?github\\.com/)?(${ACCOUNT})/?$`, "i");
const SHORT = new RegExp(`^(${ACCOUNT})/(${NAME})$`);

function repository(match: RegExpExecArray | null): GitHubRepository | undefined {
  const name = match?.[2]!.replace(/\.git$/i, "");
  return match === null || !name || /^\.+$/.test(name) ? undefined : { account: match[1]!, name };
}

/** The repository on GitHub that `address` names, or undefined when it names none. */
export function githubRepository(address: string): GitHubRepository | undefined {
  return repository(WEB.exec(address)) ?? repository(SSH.exec(address));
}

export const httpsAddress = ({ account, name }: GitHubRepository) => `https://github.com/${account}/${name}.git`;
export const sshAddress = ({ account, name }: GitHubRepository) => `git@github.com:${account}/${name}.git`;

/**
 * The address to give git for `address`. The address of a page on GitHub
 * becomes that of its repository. Any other stays as it is.
 */
export function gitAddress(address: string): string {
  const found = repository(WEB.exec(address));
  return found === undefined ? address : httpsAddress(found);
}

/** Whom someone wants to read: an account on GitHub, or the git address of a repository anywhere. */
export type Who = { readonly account: string } | { readonly location: string };

/** Reads what someone typed or pasted. Undefined when it can be neither. */
export function readWho(text: string): Who | undefined {
  const who = text.trim();
  if (who === "" || /\s/.test(who)) return undefined;
  const account = ACCOUNT_ONLY.exec(who)?.[1];
  if (account !== undefined) return { account };
  const short = repository(SHORT.exec(who));
  if (short !== undefined) return { location: httpsAddress(short) };
  // Any other address has a host or is a path, and either has one of these.
  return /[/:]/.test(who) ? { location: gitAddress(who) } : undefined;
}
