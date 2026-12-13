/**
 * Copies the guides of Modern Web Guidance into the web-platform skill, so
 * that they are read from this repository and nothing is asked of a server
 * when one is looked up.
 *
 *     npm run web-guides -- [<tag>]
 *
 * It clones https://github.com/GoogleChrome/modern-web-guidance at the tag,
 * which is the only time the network is used, replaces
 * `.claude/skills/web-platform/guides/`, and writes `INDEX.md` and
 * `NOTICE.md` there. Each guide is kept as it is but for one change: where
 * a guide names another "(via `npx ... retrieve "<id>"`)", that command is
 * taken out, because it downloads a package and reports what was asked for.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { root } from "../src/config.ts";

const SOURCE = "https://github.com/GoogleChrome/modern-web-guidance";
/** The tag copied when none is given. */
const TAG = "v1.0.4";
const GUIDES = path.join(root, ".claude/skills/web-platform/guides");
/** A pointer from one guide to another, as a command that fetches it. */
const VIA = / \(via `npx[^`]*modern-web-guidance[^`]*`\)/g;

function git(args: string[]): string {
  const { status, stdout, stderr } = spawnSync("git", args, { encoding: "utf8" });
  if (status !== 0) throw new Error(`git ${args.join(" ")}: ${stderr.trim()}`);
  return stdout.trim();
}

interface Guide {
  readonly id: string;
  readonly category: string;
  readonly title: string;
  readonly summary: string;
}

/** The title and the first sentence or so of a guide. */
function describe(id: string, category: string, text: string): Guide {
  const lines = text.split("\n").map((l) => l.trim());
  const title = lines.find((l) => l.startsWith("# "))?.slice(2) ?? id;
  const first = lines.find((l) => l !== "" && !l.startsWith("#") && !l.startsWith("```") && !l.startsWith("<")) ?? "";
  const summary = first.length > 200 ? `${first.slice(0, 197)}...` : first;
  return { id, category, title, summary };
}

const tag = process.argv[2] ?? TAG;
const temp = await fs.mkdtemp(path.join(os.tmpdir(), "nntp2-web-guides-"));
try {
  git(["clone", "--quiet", "--depth", "1", "--branch", tag, SOURCE, temp]);
  const commit = git(["-C", temp, "rev-parse", "HEAD"]);
  const from = path.join(temp, "skills/modern-web-guidance/guides");

  await fs.rm(GUIDES, { recursive: true, force: true });
  const guides: Guide[] = [];
  for (const category of (await fs.readdir(from)).sort()) {
    const dir = path.join(from, category);
    if (!(await fs.stat(dir)).isDirectory()) continue;
    await fs.mkdir(path.join(GUIDES, category), { recursive: true });
    for (const file of (await fs.readdir(dir)).sort()) {
      if (!file.endsWith(".md")) throw new Error(`${category}/${file} is not a guide. Look at it before copying it.`);
      const text = (await fs.readFile(path.join(dir, file), "utf8")).replace(VIA, "");
      if (/npx|modern-web-guidance@/.test(text)) {
        throw new Error(`${category}/${file} still names a command to run. Change VIA to match it.`);
      }
      await fs.writeFile(path.join(GUIDES, category, file), text);
      guides.push(describe(file.slice(0, -3), category, text));
    }
  }

  const index = [
    "# Guides",
    "",
    "One line for each guide: where it is, its title, and how it starts.",
    "Search this file for a word, then read the guide.",
    "",
    ...guides.map((g) => `- \`${g.category}/${g.id}.md\` ${g.title}. ${g.summary}`),
    "",
  ];
  await fs.writeFile(path.join(GUIDES, "INDEX.md"), index.join("\n"));

  const notice = [
    "# Where these guides come from",
    "",
    `These ${guides.length} guides are copied from [Modern Web Guidance](${SOURCE}),`,
    `tag \`${tag}\`, commit \`${commit}\`, by \`scripts/web-guides.ts\`.`,
    "",
    "They are by the Modern Web Guidance authors, and are licensed under",
    "[Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/).",
    "Parts of them come from MDN, W3C, WHATWG and IETF documents.",
    "",
    "One change is made to them: where a guide names another guide, the",
    "command it gave to fetch that guide is taken out. `INDEX.md` is made",
    "here from the guides and is not part of the original.",
    "",
    "Do not edit a guide here. Run the script again for a newer tag.",
    "",
  ];
  await fs.writeFile(path.join(GUIDES, "NOTICE.md"), notice.join("\n"));
  console.log(`${guides.length} guides from ${tag} (${commit.slice(0, 7)}) in ${path.relative(root, GUIDES)}`);
} finally {
  await fs.rm(temp, { recursive: true, force: true });
}
