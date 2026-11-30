const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

// Load the game's data and render functions without a browser or a player's saves.
module.exports = function loadGame(directory) {
  const mem = new Map();
  const elements = new Map();
  function element() {
    return {
      isConnected: true, dataset: {}, style: {setProperty() {}},
      append() {}, replaceChildren() {}, addEventListener() {}, setAttribute() {}, focus() {},
      querySelector() { return this; }, querySelectorAll() { return []; },
      classList: {contains() { return false; }, toggle() {}}
    };
  }
  const document = {
    baseURI: "https://example.test/", hidden: false,
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, element());
      return elements.get(id);
    },
    querySelectorAll() { return []; }, addEventListener() {}
  };
  const ctx = vm.createContext({
    console, structuredClone, document, URL, URLSearchParams, setTimeout, clearTimeout, clearInterval,
    ResizeObserver: class {observe() {}}, MutationObserver: class {observe() {}},
    localStorage: {getItem: k => mem.get(k) || null, setItem: (k, v) => mem.set(k, v)},
    window: {getSelection() { return null; }, addEventListener() {}}
  });
  for (const name of ["edition-lines", "locale", "album-scripts", "cover", "content", "prince",
    "standing", "recruit", "story", "scenes", "audio", "reports", "prologue", "chapters",
    "staffing", "term-events", "visitors", "festivals", "almanac", "game"]) {
    const filename = name + ".js";
    let source = fs.readFileSync(path.join(directory, filename), "utf8");
    if (name === "game") {
      const startup = source.indexOf("\nrender();\n");
      if (startup === -1) throw new Error("Update the test loader for the new game startup");
      source = source.slice(0, startup);
    }
    vm.runInContext(source, ctx, {filename});
  }
  const run = source => vm.runInContext(source, ctx, {timeout: 1800});
  run("let tourSession=false; render=function(){};");
  return {ctx, run, mem};
};
