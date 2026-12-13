#!/usr/bin/env node
import {
  readFileSync as read,
  writeFileSync as write,
  existsSync as exists,
  mkdirSync as mkdir,
  copyFileSync as copy,
  watch,
} from "node:fs";
import { join, resolve, dirname, relative, isAbsolute } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import {
  generateKeyPairSync,
  createPrivateKey,
  createPublicKey,
  sign,
  verify,
  createHash,
} from "node:crypto";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { parsePlugin, permissions, readPage, matches } from "./protocol.mjs";

const root = dirname(fileURLToPath(import.meta.url)),
  args = process.argv.slice(2),
  [cmd, dir] = args;
const get = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const readJSON = (f) => JSON.parse(read(f, "utf8").replace(/^\uFEFF/, ""));
const json = (o) => JSON.stringify(o, null, 2) + "\n";
const hash = (b) => createHash("sha256").update(b).digest("hex");
const out = "dist/yodx-source.json";
const def = () => parsePlugin(readJSON("plugin.json"));
const keyPath = (p) => join(homedir(), ".yodx-publish", p.id + ".pem");
function outside(file) {
  const rel = relative(process.cwd(), resolve(file));
  if (
    !isAbsolute(rel) &&
    rel !== ".." &&
    !rel.startsWith("..\\") &&
    !rel.startsWith("../")
  )
    throw Error("Keep signing keys outside this repository.");
  return file;
}
function preview(p, scenario = "default") {
  const fixture = readJSON(
    exists("fixture.json")
      ? "fixture.json"
      : join(root, "templates/fixture.json"),
  );
  const c = p.contributes;
  console.log(p.name + " · " + p.version + " · offline / 本地模拟 · 0 credits");
  console.log("Permissions / 权限", permissions(p));
  if (["cancel", "denied", "timeout", "quota"].includes(scenario)) {
    console.log(
      {
        cancel: "Cancelled. No writes.",
        denied: "Permission denied.",
        timeout: "Timeout. Keep cursor and retry.",
        quota: "No quota. No model call.",
      }[scenario],
    );
    return;
  }
  for (const t of [...(c.actions ?? []), ...(c.views ?? [])]) {
    console.log("资料详情 → 插件 → " + t.label + " · " + t.output);
    const values = fixture[t.input.split(".")[1]];
    let rows = Array.isArray(values) ? values : [values];
    if (scenario === "empty") rows = [];
    if (scenario === "long")
      rows = Array.from({ length: 60 }, (_, i) => ({
        time: i + ":00",
        text: "Chapter " + (i + 1),
      }));
    if (!rows.length)
      console.log(
        t.input === "selection.chapters" ? "这条资料暂无章节" : "暂无内容",
      );
    else if (t.output === "table") console.table(rows);
    else
      for (const row of rows)
        console.log(
          typeof row === "string"
            ? "• " + row
            : "◷ " + row.time + "  " + row.text,
        );
  }
  if (c.source) {
    const page = readPage(c.source, fixture.page);
    console.log("添加 → 网址 → 预览", scenario === "empty" ? [] : page.items);
    if (scenario === "duplicate")
      console.log(
        "Unique entries",
        new Set([...page.items, ...page.items].map((r) => r.id)).size,
      );
    console.log("Next", page.next);
  }
}
function test(p) {
  const before = json(p);
  assert.throws(() => parsePlugin({ ...p, apiVersion: "999" }));
  assert.throws(() => parsePlugin({ ...p, execute: "script" }));
  assert.deepEqual(permissions(p), permissions(JSON.parse(before)));
  const source = p.contributes.source;
  if (source) {
    const data = readJSON("fixture.json").page;
    const page = readPage(source, data);
    assert.deepEqual(readPage(source, data), page);
    assert(!matches("http://localhost/", source.scope));
    assert(!matches(source.scope + "../secret", source.scope));
    assert.throws(() => readPage({ ...source, items: "$" }, [{}]));
    assert.deepEqual(readPage({ ...source, items: "$" }, []).items, []);
  }
  assert.equal(json(p), before);
  console.log("OK · API 1 · " + permissions(p).join(", "));
}
function checkPackage(p, file, pin) {
  const doc = JSON.parse(file);
  const der = Buffer.from(doc.publicKey, "base64url"),
    payload = Buffer.from(doc.payload, "base64url");
  const pub = createPublicKey({ key: der, format: "der", type: "spki" });
  assert.equal(pub.asymmetricKeyType, "ed25519");
  if (pin) assert.equal(pin, hash(der), "fingerprint mismatch");
  assert(
    verify(null, payload, pub, Buffer.from(doc.signature, "base64url")),
    "invalid signature",
  );
  assert.equal(
    payload.toString(),
    JSON.stringify(p),
    "plugin.json changed. Pack again.",
  );
  assert(
    payload.length <= 12000 && file.length <= 24576,
    "plugin exceeds package limits",
  );
  return hash(der);
}
function main() {
  if (cmd === "init") {
    const type = get("--template", "action");
    if (
      !dir ||
      dir.startsWith("-") ||
      exists(dir) ||
      !["action", "view", "source"].includes(type)
    )
      throw Error("Use a new directory and --template action, view or source");
    mkdir(dir, { recursive: true });
    copy(join(root, "templates", type + ".json"), join(dir, "plugin.json"));
    copy(join(root, "templates/fixture.json"), join(dir, "fixture.json"));
    copy(join(root, "schema.json"), join(dir, "schema.json"));
    mkdir(join(dir, ".vscode"));
    write(
      join(dir, ".vscode/settings.json"),
      json({
        "json.schemas": [{ fileMatch: ["/plugin.json"], url: "./schema.json" }],
      }),
    );
    write(
      join(dir, ".gitignore"),
      "dist/\nnode_modules/\n*.pem\n*.key\n.env*\n",
    );
    write(
      join(dir, "package.json"),
      json({
        name: "my-yodx-plugin",
        private: true,
        devDependencies: {
          "yodx-plugin-sdk": "github:Song367/yodx-plugin-sdk#v1.0.0",
        },
        scripts: { dev: "yodx dev", test: "yodx test" },
      }),
    );
    console.log("cd " + dir + "  →  yodx dev");
  } else if (cmd === "dev") {
    const run = () => {
      try {
        preview(def(), get("--scenario", "default"));
      } catch (error) {
        console.error(error.message);
        if (args.includes("--once")) process.exitCode = 1;
      }
    };
    run();
    if (!args.includes("--once")) {
      let timer;
      watch(".", (_, name) => {
        if (["plugin.json", "fixture.json"].includes(name)) {
          clearTimeout(timer);
          timer = setTimeout(run, 150);
        }
      });
    }
  } else if (cmd === "test") test(def());
  else if (cmd === "keygen") {
    const p = def(),
      file = outside(get("--key", keyPath(p)));
    const pair = generateKeyPairSync("ed25519");
    mkdir(dirname(file), { recursive: true, mode: 0o700 });
    write(file, pair.privateKey.export({ type: "pkcs8", format: "pem" }), {
      flag: "wx",
      mode: 0o600,
    });
    console.log(
      "Back up your private key securely outside the repository. SHA-256:",
      hash(pair.publicKey.export({ type: "spki", format: "der" })),
    );
  } else if (cmd === "pack") {
    const p = def();
    test(p);
    if (!args.includes("--confirm-permissions"))
      throw Error(
        "Review the permissions above, then run yodx pack --confirm-permissions",
      );
    const key = get("--key", keyPath(p));
    const privateKey = createPrivateKey(read(key === "-" ? 0 : outside(key)));
    const pub = createPublicKey(privateKey).export({
      type: "spki",
      format: "der",
    });
    const payload = Buffer.from(JSON.stringify(p));
    const file = Buffer.from(
      json({
        payload: payload.toString("base64url"),
        publicKey: pub.toString("base64url"),
        signature: sign(null, payload, privateKey).toString("base64url"),
      }),
    );
    const pin = checkPackage(p, file);
    mkdir("dist", { recursive: true });
    write(out, file);
    console.log("SHA-256", hash(file), "\nPublisher", pin);
  } else if (cmd === "verify" || cmd === "publish") {
    const p = def(),
      file = read(out),
      pin = checkPackage(p, file, get("--pin"));
    console.log(
      out,
      file.length,
      "bytes · SHA-256",
      hash(file),
      "\nPublisher",
      pin,
    );
    if (cmd === "verify") return;
    const repo = get("--repo", "");
    if (!/^[\w-]+\/[\w-][\w.-]+$/.test(repo))
      throw Error("Provide --repo Owner/Repository");
    const tag = "v" + p.version;
    console.log(
      "GitHub Release",
      repo,
      tag,
      "Only asset:",
      out,
      permissions(p),
    );
    if (!args.includes("--dry-run")) {
      if (!args.includes("--confirm-release"))
        throw Error("Preview with --dry-run then add --confirm-release");
      execFileSync(
        "gh",
        [
          "release",
          "create",
          tag,
          out,
          "--repo",
          repo,
          "--title",
          p.name + " " + tag,
          "--notes",
          "Signed YoDX plugin. SHA-256 " + hash(file),
        ],
        { stdio: "inherit" },
      );
    }
  } else
    console.log(
      "yodx init <dir> --template action|view|source\nyodx dev [--once] [--scenario empty|long|duplicate|timeout|cancel|denied|quota]\nyodx test | keygen | pack --confirm-permissions | verify --pin <SHA256>\nyodx publish --repo Owner/Repo --dry-run | --confirm-release",
    );
}
try {
  main();
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
