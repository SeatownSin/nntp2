import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { PAGES, readPlans } from "../scripts/site.ts";
import { CONTEXTS } from "../site/contexts.ts";
import { filesOf, newMix, write } from "../site/mix.ts";
import { parsePlan, plain, planUrl, THEME_ORDER, THEMES } from "../site/roadmap.ts";
import * as sim from "../site/sim.ts";
import { HANDLES, play, STEPS } from "../site/steps.ts";
import { judge } from "../site/trust.ts";
import { VERBS } from "../site/verbs.ts";
import { writeItem } from "../src/item.ts";
import { newIdentity } from "../src/keys.ts";
import { readProfile, writeProfile } from "../src/profile.ts";
import type { ThreadView } from "../src/views.ts";

const [ME, BRIAN, PHIL] = HANDLES;
const START = Date.parse("2026-12-09T12:00:00Z");
const siteDir = path.resolve(import.meta.dirname, "../site");

/** The step with this title, as a count of steps to play. */
function after(title: string): number {
  const at = STEPS.findIndex((step) => step.title === title);
  assert.notEqual(at, -1, `no step called ${title}`);
  return at + 1;
}

/** One line for each thread and reply, indented, to compare a whole feed at once. */
function outline(threads: readonly ThreadView[], depth = 0): string[] {
  return threads.flatMap((t) => {
    const who = t.item?.name ?? t.missing?.name ?? "?";
    const what = t.item === undefined ? "(not here)" : `${t.item.text}${t.item.edited ? " (edited)" : ""}`;
    const version = t.toVersion === undefined ? "" : ` (to version ${t.toVersion})`;
    const reactions = t.reactions.map((r) => ` ${r.emoji}${r.count}`).join("");
    return [`${"  ".repeat(depth)}${who}: ${what}${version}${reactions}`, ...outline(t.replies, depth + 1)];
  });
}

test("the guide plays the walkthrough, and each person sees what it says", async () => {
  const identities = await sim.newIdentities(HANDLES);
  const feed = async (title: string, handle: string) =>
    outline((await sim.viewOf(await play(identities, after(title), START), handle)).feed.threads);
  const first = "Is anyone out there? This is my first post.";

  assert.deepEqual(await feed("Three people, three key pairs", PHIL), []);

  assert.deepEqual(await feed("Phil writes a post", PHIL), [`philLapsley: ${first}`]);
  let world = await play(identities, after("Phil writes a post"), START);
  assert.equal((await sim.viewOf(world, PHIL)).unpublished, 1);
  assert.match(world.last!.text, /^sig: [0-9a-f]{128}\nnntp2: 1\nauthor: /);

  world = await play(identities, after("Phil publishes"), START);
  assert.equal((await sim.viewOf(world, PHIL)).unpublished, 0);
  assert.deepEqual((await sim.viewOf(world, BRIAN)).feed.threads, [], "nobody pulls from Phil yet");

  assert.deepEqual(await feed("Brian adds Phil as a connection", BRIAN), [`philLapsley: ${first}`]);

  assert.deepEqual(await feed("Brian replies and reacts", BRIAN), [`philLapsley: ${first} 👍1`, "  brianKantor: I am. Welcome!"]);
  assert.deepEqual(await feed("Brian replies and reacts", PHIL), [`philLapsley: ${first}`], "Phil does not pull from Brian");

  assert.deepEqual(await feed("Phil adds Brian", PHIL), [`philLapsley: ${first} 👍1`, "  brianKantor: I am. Welcome!"]);

  assert.deepEqual(await feed("facetcounter adds Brian, and not Phil", ME), ["?: (not here) 👍1", "  brian: I am. Welcome!"]);

  assert.deepEqual(await feed("facetcounter adds Phil", ME), [`phil: ${first} 👍1`, "  brian: I am. Welcome!"]);

  const edited = await feed("Phil edits the post", BRIAN);
  assert.match(edited[0]!, /^philLapsley: .*now I know that someone is\. \(edited\) 👍1$/);
  assert.equal(edited[1], "  brianKantor: I am. Welcome! (to version 1)");

  for (const handle of HANDLES) {
    const removed = await feed("Phil removes the post", handle);
    assert.match(removed[0]!, /^(phil|philLapsley): \(not here\) 👍1$/, handle);
    assert.match(removed[1]!, /^ {2}(brian|brianKantor): I am\. Welcome!$/, handle);
  }
});

test("the same identities play the same people each time", async () => {
  const identities = await sim.newIdentities(HANDLES);
  const a = await play(identities, 1, START);
  const b = await play(identities, STEPS.length, START);
  assert.deepEqual(a.people.map((p) => p.identity.publicKey), b.people.map((p) => p.identity.publicKey));
  const view = await sim.viewOf(b, ME);
  assert.deepEqual(view.connections, ["brian", "phil"]);
  assert.equal(view.unpublished, 0);
});

test("a file changed after it was signed is left out of the feed", async () => {
  const identities = await sim.newIdentities(HANDLES);
  const world = await play(identities, after("Brian adds Phil as a connection"), START);
  const brian = sim.person(world, BRIAN);
  const copy = brian.copies.get(sim.person(world, PHIL).identity.publicKey)!;
  for (const [file, raw] of copy) {
    if (file.endsWith("/profile.txt")) continue;
    const text = new TextDecoder().decode(raw).replace("first post", "last post");
    copy.set(file, new TextEncoder().encode(text));
  }
  assert.deepEqual((await sim.viewOf(world, BRIAN)).feed.threads, []);
});

test("every step explains itself with a context that the cryptography page has", () => {
  const ids = new Set(CONTEXTS.map((c) => c.id));
  assert.equal(ids.size, CONTEXTS.length, "each context has its own id");
  for (const step of STEPS) assert.ok(ids.has(step.context), `${step.title}: no context ${step.context}`);
  for (const verb of VERBS) {
    if (verb.context !== undefined) assert.ok(ids.has(verb.context), `${verb.name}: no context ${verb.context}`);
  }
});

test("the entry page's reader interleaves the repositories it pulls, and only those", async () => {
  const world = await newMix(await sim.newIdentities(HANDLES), START);
  const feed = async (pulling: string[]) => outline((await sim.feedFrom(world, ME, pulling)).threads);

  assert.deepEqual(await feed([BRIAN, PHIL]), [
    "facetcounter: This file is in my own repository.",
    "  philLapsley: And this reply is in mine.",
    "brianKantor: Every post here is a file its author hosts.",
    "philLapsley: Is anyone out there? 👍1",
    "  brianKantor: I am. Welcome!",
  ]);
  assert.deepEqual(await feed([BRIAN]), [
    "facetcounter: This file is in my own repository.",
    "brianKantor: Every post here is a file its author hosts.",
    "?: (not here) 👍1",
    "  brianKantor: I am. Welcome!",
  ]);
  assert.deepEqual(await feed([]), ["facetcounter: This file is in my own repository."]);

  assert.deepEqual(
    (await filesOf(world, BRIAN)).map((f) => `${f.kind} ${f.label} ${f.about?.handle ?? ""}`.trim()),
    ["reply I am. Welcome! philLapsley", "reaction 👍 philLapsley", "post No server"],
  );
});

test("a reply written on the entry page is a file in the writer's repository alone", async () => {
  const world = await newMix(await sim.newIdentities(HANDLES), START);
  const before = (await filesOf(world, BRIAN)).length;
  const brians = (await filesOf(world, BRIAN)).find((f) => f.kind === "post")!;
  await write(world, ME, "Agreed.", brians.content);
  await write(world, ME, "A post with no title.");

  assert.equal((await filesOf(world, BRIAN)).length, before);
  const mine = await filesOf(world, ME);
  assert.deepEqual(mine.slice(1).map((f) => `${f.kind} ${f.label} ${f.about?.handle ?? ""}`.trim()), [
    "reply Agreed. brianKantor",
    "post A post with no title.",
  ]);
  const feed = outline((await sim.feedFrom(world, ME, [BRIAN])).threads);
  assert.deepEqual(feed.slice(0, 2), ["facetcounter: A post with no title.", "facetcounter: This file is in my own repository."]);
  assert.ok(feed.includes("  facetcounter: Agreed."));
});

test("a reader names a key only when it is a connection, whatever handle the key claims", async () => {
  const [me, phil, other] = await Promise.all([newIdentity(), newIdentity(), newIdentity()]);
  const body = new TextEncoder().encode("Hello");
  const real = (await writeItem(phil, { body })).raw;
  const fake = (await writeItem(other, { body })).raw;
  const line = { publicKey: phil.publicKey, type: "pull", location: sim.locationOf("philLapsley"), handle: "philLapsley", others: [] };
  const alone = await readProfile(await writeProfile(me, { handle: "me" }), me.publicKey);
  const connected = await readProfile(await writeProfile(me, { handle: "me", connections: [line] }), me.publicKey);

  assert.deepEqual(await judge(real, alone), { verified: true, author: phil.publicKey });
  assert.deepEqual(await judge(real, connected), { verified: true, author: phil.publicKey, name: "philLapsley" });
  assert.deepEqual(await judge(fake, connected), { verified: true, author: other.publicKey });
  const changed = new TextEncoder().encode(new TextDecoder().decode(real).replace("Hello", "Jello"));
  assert.deepEqual(await judge(changed, connected), { verified: false });
});

test("the verbs page names the verbs of the verbs plan, with the commands they have now", () => {
  const dir = path.resolve(import.meta.dirname, "../plans");
  const file = ["ready", "done"].map((state) => path.join(dir, state, "verbs.md")).find((f) => fs.existsSync(f))!;
  const rows = [...fs.readFileSync(file, "utf8").matchAll(/^\| `([a-z]+ [a-z]+)` \| (reads|changes) \|[^|]*\|[^|]*\| ([^|]*) \|/gm)];
  const planned = rows.map(([, name, kind, command]) => {
    const now = command!.trim().replaceAll("`", "");
    return `${name} ${kind} ${now === "none" ? "" : now}`.trim();
  });
  assert.ok(planned.length > 10, "the table in the verbs plan was not found");
  assert.deepEqual(VERBS.map((v) => `${v.name} ${v.changes ? "changes" : "reads"} ${v.command ?? ""}`.trim()), planned);
});

test("a plan becomes an entry of the roadmap", () => {
  const text = [
    "# Ranked choice",
    "",
    "After: group-votes, private-posts",
    "",
    "Priority: low.",
    "",
    "In a [group vote](group-votes.md), a member can **rank** the options with",
    "`--rank`, and the result is worked out in rounds.",
    "",
    "## Open questions",
    "",
    "1. Which counting rule.",
  ].join("\n");
  assert.deepEqual(parsePlan("ranked-choice", "todo", text), {
    name: "ranked-choice",
    state: "todo",
    title: "Ranked choice",
    summary: "In a group vote, a member can rank the options with `--rank`, and the result is worked out in rounds.",
    after: ["group-votes", "private-posts"],
    low: true,
    theme: "Groups and community",
  });
});

test("a ready plan's summary is the paragraph under Goal, and an unlisted plan goes under the hood", () => {
  const plan = parsePlan("something-new", "ready", "# Something new\n\n## Goal\n\nA user can do it.\n\n## Design\n\nHow.\n");
  assert.equal(plan.summary, "A user can do it.");
  assert.deepEqual(plan.after, []);
  assert.equal(plan.low, false);
  assert.equal(plan.theme, "Under the hood");
  assert.equal(planUrl("https://example.com/r", plan), "https://example.com/r/blob/main/plans/ready/something-new.md");
  assert.equal(plain("See [the\nformat](../docs/format.md)  now"), "See the format now");
});

test("every plan in plans/ has a title and a summary, and the site names only plans that exist", () => {
  const plans = readPlans();
  const names = new Set(plans.map((p) => p.name));
  assert.equal(names.size, plans.length, "a plan's name is in one folder only");
  for (const plan of plans) {
    assert.notEqual(plan.title, plan.name, `${plan.name} has no title`);
    assert.ok(plan.summary.length > 20, `${plan.name} has no first paragraph`);
    assert.ok(THEME_ORDER.includes(plan.theme), `${plan.name}: no heading ${plan.theme}`);
    for (const other of plan.after) assert.ok(names.has(other), `${plan.name} waits for ${other}, which is not a plan`);
  }
  for (const name of Object.keys(THEMES)) assert.ok(names.has(name), `THEMES lists ${name}, which is not a plan`);
  for (const context of CONTEXTS) {
    if (context.plan !== undefined) assert.ok(names.has(context.plan), `no plan ${context.plan}`);
  }
  for (const page of PAGES) {
    const html = fs.readFileSync(path.join(siteDir, page), "utf8");
    for (const [, name] of html.matchAll(/data-plan="([^"]*)"/g)) {
      assert.ok(names.has(name!), `${page} names ${name}, which is not a plan`);
    }
  }
});

test("the pages link to each other and load nothing from another site", () => {
  for (const page of PAGES) {
    const html = fs.readFileSync(path.join(siteDir, page), "utf8");
    for (const other of PAGES) assert.ok(html.includes(`href="./${other}`), `${page} does not link to ${other}`);
    for (const [, address] of html.matchAll(/(?:src|<link[^>]*href)="([^"]*)"/g)) {
      assert.ok(address!.startsWith("./"), `${page} loads ${address}`);
    }
  }
});
