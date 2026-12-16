// Pure, bounded data mapping. No eval, network, host callbacks or ambient authority.
function check(ok, path, hint) {
  if (!ok) throw new Error(path + " · " + hint);
}
function object(value, path, required, optional = []) {
  check(
    value && typeof value === "object" && !Array.isArray(value),
    path,
    "expected object",
  );
  for (const name of required)
    check(Object.hasOwn(value, name), path + "." + name, "missing field");
  for (const name of Object.keys(value))
    check(
      required.includes(name) || optional.includes(name),
      path + "." + name,
      "unknown capability or field",
    );
}
function label(v, path, len = 80) {
  check(
    typeof v === "string" &&
      v.trim() === v &&
      v &&
      v.length <= len &&
      !/[\p{Cc}\p{Cf}]/u.test(v),
    path,
    "expected plain text, 1–" + len,
  );
}
function selector(v, path) {
  label(v, path, 128);
  check(
    /^[A-Za-z_][\w-]*(\.[A-Za-z_][\w-]*){0,5}$/.test(v) &&
      !v
        .split(".")
        .some((x) => ["__proto__", "constructor", "prototype"].includes(x)),
    path,
    "use a field like data.title",
  );
}
function pick(root, path) {
  return path
    .split(".")
    .reduce(
      (r, k) =>
        r && typeof r === "object" && !Array.isArray(r) && Object.hasOwn(r, k)
          ? r[k]
          : undefined,
      root,
    );
}
export function matches(url, scope) {
  if (
    typeof url !== "string" ||
    url.length > 1500 ||
    !url.startsWith(scope) ||
    !/^https:\/\/[a-z0-9.-]+\/[a-zA-Z0-9_\-./~@]*(?:\?[\w&=.,~-]{1,512})?$/.test(
      url,
    )
  )
    return false;
  try {
    const u = new URL(url);
    return (
      u.href === url &&
      !u.pathname.includes("//") &&
      u.hostname.length < 254 &&
      u.hostname
        .split(".")
        .every((k) => /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(k)) &&
      /\.[a-z]{2,63}$/.test(u.hostname) &&
      !/\.(local|internal|localhost|home|lan|onion)$/.test(u.hostname)
    );
  } catch {
    return false;
  }
}
export function parsePlugin(p) {
  object(p, "plugin", [
    "schema",
    "apiVersion",
    "id",
    "version",
    "name",
    "publisher",
    "description",
    "contributes",
  ]);
  check(
    p.schema === "yodx-plugin-v1" && p.apiVersion === "1",
    "apiVersion",
    "requires YoDX plugin API 1",
  );
  label(p.id, "id", 100);
  check(
    /^(?!(?:compat|yodx)\.)[a-z][a-z0-9-]{0,31}(?:\.[a-z][a-z0-9-]{0,31}){1,4}$/.test(
      p.id,
    ),
    "id",
    "use author.my-plugin",
  );
  label(p.version, "version", 20);
  check(
    /^(0|[1-9]\d{0,5})(\.(0|[1-9]\d{0,5})){2}$/.test(p.version),
    "version",
    "use 1.0.0",
  );
  for (const k of ["publisher", "name", "description"])
    label(p[k], k, k === "description" ? 256 : 56);
  check(!/^yo!?\s*dx$/i.test(p.publisher), "publisher", "use your own name");
  const c = p.contributes,
    ids = new Set();
  object(c, "contributes", [], ["actions", "views", "source", "connector"]);
  if (Object.hasOwn(c, "connector")) {
    check(c.connector === "obsidian-v1" && Object.keys(c).length === 1, "connector", "use only the supported host connector");
  }
  for (const type of ["actions", "views"]) {
    if (!Object.hasOwn(c, type)) continue;
    check(
      Array.isArray(c[type]) && c[type].length > 0 && c[type].length <= 6,
      type,
      "use 1–6 entries",
    );
    for (const [i, t] of c[type].entries()) {
      const at = type + "[" + i + "]";
      object(t, at, ["id", "label", "input", "output", "placement"]);
      label(t.label, at + ".label", 48);
      label(t.id, at + ".id", 40);
      check(
        /^[a-z][a-z0-9-]*$/.test(t.id) && !ids.has(t.id),
        at + ".id",
        "use a unique action id",
      );
      ids.add(t.id);
      check(
        t.placement === (type === "actions" ? "item.detail" : "item.results"),
        at + ".placement",
        "use " + (type === "actions" ? "item.detail" : "item.results"),
      );
      check(
        ["selection.chapters", "selection.summary", "selection.tags"].includes(
          t.input,
        ),
        at + ".input",
        "choose selection.chapters, selection.summary or selection.tags",
      );
      check(
        ["list", "table"].includes(t.output) ||
          (t.output === "timeline" && t.input === "selection.chapters"),
        at + ".output",
        "timeline requires chapters, or choose list or table",
      );
    }
  }
  if (Object.hasOwn(c, "source")) {
    const s = c.source;
    object(
      s,
      "source",
      ["scope", "start", "fields", "items"],
      ["next", "mediaScope"],
    );
    for (const k of ["scope", "mediaScope"])
      if (Object.hasOwn(s, k))
        check(
          matches(s[k], "https://") &&
            s[k].endsWith("/") &&
            !s[k].includes("?"),
          "source." + k,
          "use https://example.org/path/",
        );
    check(
      matches(s.start, s.scope),
      "source.start",
      "must be within source.scope",
    );
    if (s.items !== "$") selector(s.items, "source.items");
    if (Object.hasOwn(s, "next")) selector(s.next, "source.next");
    object(
      s.fields,
      "source.fields",
      ["id", "title", "url"],
      ["text", "media", "sha256"],
    );
    for (const [k, v] of Object.entries(s.fields))
      selector(v, "source.fields." + k);
    check(
      Boolean(s.fields.media) === Boolean(s.mediaScope) &&
        (!s.fields.sha256 || s.fields.media),
      "source.mediaScope",
      "declare a media path and a media field together",
    );
  }
  check(
    ids.size || c.source || c.connector,
    "contributes",
    "provide actions, views, source or connector",
  );
  return p;
}
export const definePlugin = parsePlugin;
export function permissions(plugin) {
  const {
    source: s,
    connector,
    actions = [],
    views = [],
  } = parsePlugin(plugin).contributes;
  const out = [...actions, ...views].map((t) => t.input);
  if (connector) out.push("obsidian.readSelected", "obsidian.writeManaged");
  if (s)
    out.push(
      "GET " + s.scope,
      "library.add",
      ...(s.mediaScope ? ["media.GET " + s.mediaScope] : []),
    );
  return [...new Set(out)].sort();
}
export function readPage(s, data, single = false) {
  const rows = single ? [data] : s.items === "$" ? data : pick(data, s.items);
  check(
    Array.isArray(rows) && rows.length <= 50,
    "items",
    "expected an array of up to 50 entries",
  );
  const next = !single && s.next ? (pick(data, s.next) ?? null) : null;
  check(
    next === null || matches(next, s.scope),
    "next",
    "outside allowed source",
  );
  const seen = new Map();
  for (const [i, row] of rows.entries()) {
    const get = (k) => (s.fields[k] ? pick(row, s.fields[k]) : undefined),
      at = "items[" + (i + 1) + "]";
    const raw = get("id"),
      id = Number.isSafeInteger(raw) ? String(raw) : raw,
      title = get("title"),
      url = get("url"),
      text = get("text") ?? "",
      media = get("media"),
      sha256 = get("sha256");
    label(id, at + ".id", 160);
    label(title, at + ".title", 120);
    check(matches(url, s.scope), at + ".url", "outside allowed source");
    check(
      typeof text === "string" && text.length <= 12000 && !text.includes("\0"),
      at + ".text",
      "expected text up to 12000 characters",
    );
    check(
      media == null || (s.mediaScope && matches(media, s.mediaScope)),
      at + ".media",
      "outside allowed media source",
    );
    check(
      !s.fields.sha256 ||
        !media ||
        (typeof sha256 === "string" && /^[a-f0-9]{64}$/.test(sha256)),
      at + ".sha256",
      "expected a SHA-256 digest",
    );
    const entry = {
      id,
      title,
      url,
      text,
      ...(media ? { media, ...(s.fields.sha256 ? { sha256 } : {}) } : {}),
    };
    check(
      !seen.has(id) || JSON.stringify(seen.get(id)) === JSON.stringify(entry),
      at + ".id",
      "conflicting stable ID",
    );
    seen.set(id, entry);
  }
  return { items: [...seen.values()], next };
}
