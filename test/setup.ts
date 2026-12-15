/**
 * Runs before every test file, as `npm test` imports it. No test may act on
 * GitHub as the person who runs it. Each test that needs `gh` puts a stand-in
 * for it first on the path, but where that stand-in is not found, as on a
 * system the test did not expect, the real `gh` would run. So `gh` is given an
 * empty configuration here, which signs it out, and the tokens that would sign
 * it or git in are taken away.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env["GH_CONFIG_DIR"] = fs.mkdtempSync(path.join(os.tmpdir(), "nntp2-gh-"));
for (const name of [
  "GH_TOKEN",
  "GITHUB_TOKEN",
  "GH_ENTERPRISE_TOKEN",
  "GITHUB_ENTERPRISE_TOKEN",
  "NNTP2_GITHUB_TOKEN",
]) {
  delete process.env[name];
}
