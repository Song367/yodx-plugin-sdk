import test from "node:test";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { parsePlugin, readPage, matches } from "./protocol.mjs";
const cli = fileURLToPath(new URL("./cli.mjs", import.meta.url));
const run = (cwd, ...args) =>
  execFileSync(process.execPath, [cli, ...args], {
    cwd,
    encoding: "utf8",
    stdio: "pipe",
  });
for (const type of ["action", "source", "view"])
  test(type + " from empty folder through verified release preview", (t) => {
    const base = mkdtempSync(join(tmpdir(), "yodx-cli-"));
    t.after(() => rmSync(base, { recursive: true, force: true }));
    const cwd = join(base, "project");
    run(base, "init", "project", "--template", type);
    assert.match(run(cwd, "dev", "--once"), /offline/);
    assert.match(
      run(cwd, "dev", "--once", "--scenario", "cancel"),
      /No writes/,
    );
    assert.match(run(cwd, "test"), /OK/);
    const key = join(base, "test.pem");
    assert.throws(() => run(cwd, "keygen", "--key", "x.pem"));
    run(cwd, "keygen", "--key", key);
    assert.throws(() => run(cwd, "keygen", "--key", key));
    assert.throws(() => run(cwd, "pack", "--key", key));
    writeFileSync(join(cwd, ".env"), "ignored-by-pack");
    run(cwd, "pack", "--key", key, "--confirm-permissions");
    assert.match(
      run(cwd, "publish", "--dry-run", "--repo", "example/test"),
      /Only asset/,
    );
    assert.throws(() => run(cwd, "verify", "--pin", "b".repeat(64)));
    const file = join(cwd, "dist/yodx-source.json"),
      doc = JSON.parse(readFileSync(file));
    assert.deepEqual(
      JSON.parse(Buffer.from(doc.payload, "base64url")),
      JSON.parse(readFileSync(join(cwd, "plugin.json"))),
    );
    doc.payload = Buffer.from("{}").toString("base64url");
    writeFileSync(file, JSON.stringify(doc));
    assert.throws(() => run(cwd, "verify"));
  });
test("bounded parsing and namespace safety", () => {
  const p = JSON.parse(
    readFileSync(new URL("./templates/source.json", import.meta.url)),
  );
  const s = parsePlugin(p).contributes.source,
    item = { uid: 1, title: "Topic", link: s.scope + "topic" };
  assert.equal(readPage(s, { items: [item, item] }).items.length, 1);
  for (const val of [
    "http://127.0.0.1/",
    s.scope + "../",
    s.scope + "%2F",
    s.scope + "x#y",
  ])
    assert(!matches(val, s.scope));
  assert.throws(() =>
    readPage(s, { items: [item], next: "https://elsewhere.org/" }),
  );
  assert.throws(() => readPage(s, { items: Array(51).fill(item) }));
  assert.throws(() => parsePlugin({ ...p, script: "unapproved" }));
  s.fields.id = "prototype.x";
  assert.throws(() => parsePlugin(p));
});
