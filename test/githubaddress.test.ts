import assert from "node:assert/strict";
import { test } from "node:test";
import { gitAddress, githubRepository, readWho } from "../src/githubaddress.ts";

const HTTPS = "https://github.com/philLapsley/philLapsley-nntp2.git";
const SSH = "git@github.com:philLapsley/philLapsley-nntp2.git";
const WEB = "https://github.com/philLapsley/philLapsley-nntp2";

test("every form of a repository's address names it, and only a web address is changed", () => {
  const web = [
    HTTPS,
    WEB,
    `${WEB}/`,
    `${WEB}/tree/main`,
    `${WEB}?tab=readme`,
    `${WEB}#top`,
    WEB.replace("https://", ""),
  ];
  for (const address of [...web, WEB.replace("https", "http"), WEB.replace("github", "www.github")]) {
    assert.deepEqual(githubRepository(address), { account: "philLapsley", name: "philLapsley-nntp2" }, address);
    assert.equal(gitAddress(address), HTTPS, address);
  }
  for (const address of [SSH, "ssh://git@github.com/philLapsley/philLapsley-nntp2.git"]) {
    assert.deepEqual(githubRepository(address), { account: "philLapsley", name: "philLapsley-nntp2" }, address);
    assert.equal(gitAddress(address), address);
  }
});

test("an address that is not a repository on GitHub names none, and stays as it is", () => {
  for (const address of [
    "https://gitlab.com/a/b.git",
    "https://github.com.example.com/a/b",
    "https://example.com/github.com/a/b",
    "https://github.com/philLapsley",
    "https://github.com/a/..",
    "https://github.com/a/.git",
    "git@github.com-work:a/b.git",
    "/srv/git/phil",
    "../phil",
    "",
  ]) {
    assert.equal(githubRepository(address), undefined, address);
    assert.equal(gitAddress(address), address);
  }
});

test("what someone types is an account, an address or neither", () => {
  for (const text of ["philLapsley", "@philLapsley", " philLapsley ", "https://github.com/philLapsley/"]) {
    assert.deepEqual(readWho(text), { account: "philLapsley" }, text);
  }
  for (const text of [WEB, "philLapsley/philLapsley-nntp2"]) assert.deepEqual(readWho(text), { location: HTTPS }, text);
  for (const text of [SSH, "/srv/git/phil", "https://gitlab.com/a/b.git"]) {
    assert.deepEqual(readWho(text), { location: text }, text);
  }
  for (const text of ["", " ", "phil lapsley", "phil.example", "-x", "x?y=z"])
    assert.equal(readWho(text), undefined, text);
});
