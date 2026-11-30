// Read-only inventory of the build inputs, runtime references and editor catalog.
import {createHash} from "node:crypto";
import {readdirSync, readFileSync, statSync} from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {unzipSync} from "fflate";
import {catalog} from "./catalog.mjs";
import loadGame from "../game-test-context.cjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const read = name => readFileSync(path.join(root, name));
const size = name => statSync(path.join(root, name)).size;
function files(folder, recursive = false) {
  return readdirSync(path.join(root, folder), {withFileTypes: true}).flatMap(entry => {
    const name = path.posix.join(folder, entry.name);
    if (recursive && entry.isDirectory()) return files(name, true);
    return entry.isFile() ? [name] : [];
  }).sort();
}
const options = new Set(process.argv.slice(2));
if ([...options].some(option => !["--all", "--json"].includes(option))) {
  throw new Error("Usage: node tools/content-editor/audit-assets.mjs [--all | --json]");
}

const current = files("current");
const manifest = JSON.parse(read("current/shared-assets.json"));
const published = new Map();
const archives = [];
const errors = [];
const loose = files("current/assets", true);
const archiveFiles = [...files(""), ...current].filter(name => name.endsWith(".zip"));
for (const name of archiveFiles) {
  const buildInput = /^game-part-[^/]*\.zip$/.test(name);
  const members = [];
  const contents = unzipSync(read(name), {filter(info) {
    if (info.name.endsWith("/")) return false;
    members.push({path: info.name, bytes: info.originalSize, packedBytes: info.size});
    return buildInput && Object.hasOwn(manifest, info.name);
  }});
  for (const member of members) {
    const key = member.path;
    const data = contents[key];
    if (!data || createHash("sha256").update(data).digest("hex") !== manifest[key]) {
      member.role = "not-selected";
    } else if (published.has(key)) {
      member.role = "duplicate-input";
    } else {
      member.role = "build-input";
      published.set(key, {source: name, bytes: data.length, member});
    }
  }
  archives.push({path: name, bytes: size(name), buildInput, members});
}
for (const key of Object.keys(manifest)) {
  if (!published.has(key)) errors.push("Missing shared asset or incorrect SHA-256: " + key);
}
for (const name of loose) {
  const key = name.slice("current/".length);
  const base = published.get(key);
  if (base) base.member.role = "required-before-override";
  published.set(key, {source: name, bytes: size(name)});
}

const refs = new Map();
function reference(key, kind, evidence) {
  if (!refs.has(key)) refs.set(key, new Map());
  const kinds = refs.get(key);
  if (!kinds.has(kind)) kinds.set(kind, new Set());
  kinds.get(kind).add(evidence);
}
const editor = "tools/content-editor/";
const gameSources = current.filter(name => /\.(js|css|html)$/.test(name));
const editorSources = [...files(editor), ...files(editor + "public", true), ...files(editor + "web", true)]
  .filter(name => /\.(?:m?js|html|css)$/.test(name) && !/(?:audit-assets|-check)\.m?js$/.test(name));
const scripts = {};
const dynamicPrefixes = new Map();
const assetURL = /\bassets\/[\p{L}\p{N}_ .\/-]+?\.(?:webp|avif|png|jpe?g|svg|gif|mp3|ogg|wav|m4a|mp4|webm|woff2?|ttf|json|txt|zip)(?![\w.-])/gu;
for (const name of [...gameSources, ...editorSources]) {
  const source = read(name).toString("utf8");
  if (name.startsWith("current/") && name.endsWith(".js")) scripts[path.basename(name)] = source;
  for (const [index, line] of source.split("\n").entries()) {
    if (name.startsWith("current/")) {
      // A new filename family may have a loader before the audit knows its ID table.
      for (const match of line.matchAll(/\b(assets\/[\w./-]+)(?:["']\s*\+|\$\{)/g)) {
        dynamicPrefixes.set(match[1], name + ":" + (index + 1));
      }
    }
    for (const match of line.matchAll(assetURL)) {
      // A URL compared in an album exclusion is not an image request.
      const comparison = /(?:!==?|===?)\s*["']$/.test(line.slice(0, match.index));
      const kind = comparison ? "comparison" : name.startsWith(editor) ? "editor" : "literal";
      reference(match[0], kind, name + ":" + (index + 1));
    }
  }
}

// Ask the game for the current IDs, including editor-authored scenes and alternate endings.
const {run} = loadGame(path.join(root, "current"));
function dynamic(evidence, expression) {
  for (const key of run(expression)) reference(key, "dynamic", evidence);
}
dynamic("cover.js / cgAlbumEntries", "cgAlbumEntries([]).map(entry => entry.src)");
dynamic("prologue.js / openingImage", "openingPlayback.map(openingImage)");
dynamic("content.js / activityFrames", "Object.values(actors)");
dynamic("game.js / plannerIcon", '[...Object.keys(actions), ...Object.keys(visiting)].map(id => "assets/planner-icons/"+id+".png")');
dynamic("staffing.js / game.js / workerSprite", '[...Object.keys(servants), ...Object.keys(companyStaffFeet)].map(id => "assets/staff/"+id+".png")');
dynamic("game.js / marketGoods", 'Object.entries(marketGoods).map(([id,g]) => g.icon ? "assets/planner-icons/"+g.icon+".png" : "assets/goods-"+id+".webp")');
dynamic("almanac.js / product samples", 'Object.keys(products).map(id => "assets/map-cart-"+id+".png")');
// Replay every prologue beat in memory and capture actual image loads, including preloads.
dynamic("prologue.js / drawOpening", `(() => {
  const paths = new Set();
  globalThis.Image = class {
    set src(value) { paths.add(value); }
    addEventListener() {}
  };
  document.hidden = true;
  musicPlayer.sync = () => {};
  playNovelCue = () => {};
  tab = "recollection";
  for (recollectionLine = 0; recollectionLine < openingLines.length; recollectionLine++) drawOpening();
  return [...paths];
})()`);

const model = catalog(scripts, [...published.keys()]);
const picker = new Set();
for (const group of model.groups) {
  if (group.asset) reference(group.asset, "editor", "catalog / " + group.key);
  for (const field of group.fields) {
    if (field.hasHead) reference(field.head, "editor", "standing editor / " + field.actor);
    for (const key of field.paths ?? []) picker.add(key);
    if (field.media === "ending" && field.value) {
      reference("assets/endings/" + field.value + ".webp", "dynamic", group.key);
    }
    const lines = field.type === "lines" ? field.value :
      field.type === "choices" ? field.value.flatMap(row => row[4] ?? []) : [];
    for (const [,, art, cue] of lines) {
      const id = cue?.cg || (field.metadata === "illustration" && art);
      if (id) reference("assets/endings/" + id + ".webp", "dynamic", group.key);
      if (cue?.se) reference(cue.se, "dynamic", group.key);
    }
  }
}
for (const [key, kinds] of refs) {
  if (!published.has(key) && [...kinds.keys()].some(kind => kind !== "comparison")) {
    errors.push("Missing referenced asset: " + key + " (" + [...kinds.values()].flatMap(set => [...set]).join(", ") + ")");
  }
}
const assets = [...published].sort(([a], [b]) => a.localeCompare(b, "en")).map(([key, {source, bytes}]) => {
  const kinds = refs.get(key) ?? new Map();
  const evidence = Object.fromEntries([...kinds].map(([kind, found]) => [kind, [...found]]));
  let status;
  if (kinds.has("dynamic") || kinds.has("literal")) status = "game";
  else if (kinds.has("editor")) status = "editor";
  else if (key === "assets/FONT-LICENSE.txt") status = "license";
  else if ([...dynamicPrefixes.keys()].some(prefix => key.startsWith(prefix))) {
    status = "dynamic-family";
    evidence.prefix = [...dynamicPrefixes].filter(([prefix]) => key.startsWith(prefix)).map(([, location]) => location);
  } else if (picker.has(key)) status = "picker-only";
  else status = "review";
  return {path: key, source, bytes, status, evidence};
});
const counts = {};
for (const asset of assets) counts[asset.status] = (counts[asset.status] ?? 0) + 1;
if (options.has("--json")) {
  console.log(JSON.stringify({counts, assets, archives, errors}, null, 2));
} else {
  console.log("Published asset paths:", assets.length, counts);
  for (const item of assets) {
    if (options.has("--all") || ["review", "picker-only", "dynamic-family"].includes(item.status)) {
      console.log(item.status, item.bytes, item.path, "(" + item.source + ")", JSON.stringify(item.evidence));
    }
  }
  for (const archive of archives) {
    const selected = archive.members.filter(m => m.role === "build-input" || m.role === "required-before-override");
    console.log(selected.length ? "required archive" : "archive to review", archive.bytes, archive.path,
      "(" + selected.length + "/" + archive.members.length + " entries read by build)");
    if (options.has("--all")) for (const m of archive.members) console.log(" ", m.role, m.bytes, m.path);
  }
  for (const error of errors) console.error(error);
}
if (errors.length) process.exitCode = 1;
