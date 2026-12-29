// Loads the real assets/js/script.js into a sandbox with a minimal fake page,
// so the browser code can be tested without a browser or any dependencies.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..", "..");
// SCRIPT_PATH lets the same tests run against another version of the script
const scriptPath =
  process.env.SCRIPT_PATH || path.join(root, "assets", "js", "script.js");

function createElement() {
  return {
    value: "",
    textContent: "",
    innerHTML: "",
    style: {},
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    addEventListener() {},
  };
}

function loadCalculator() {
  const elements = {};
  const listeners = {};
  const storage = {};
  const alerts = [];
  let fetchCount = 0;

  const document = {
    body: createElement(),
    getElementById(id) {
      // These are skipped by the script when missing, and need a real DOM
      if (id === "history-list" || id === "graph-canvas") return null;
      return (elements[id] ??= createElement());
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener(type, handler) {
      (listeners[type] ??= []).push(handler);
    },
  };

  const context = {
    document,
    console: { log() {}, warn() {}, error() {} },
    localStorage: {
      getItem: (key) => storage[key] ?? null,
      setItem: (key, value) => (storage[key] = String(value)),
      removeItem: (key) => delete storage[key],
    },
    alert: (message) => alerts.push(message),
    fetch: async () => {
      fetchCount++;
      return { json: async () => ({ rates: { EUR: 0.5 } }) };
    },
    addEventListener() {},
    setTimeout,
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(scriptPath, "utf8"), context);

  return {
    app: context,
    element: (id) => document.getElementById(id),
    alerts,
    listeners,
    history: () => JSON.parse(storage.calcHistory ?? "[]"),
    fetchCount: () => fetchCount,
    evaluate(expression) {
      context.currentExpression = expression;
      context.calculateResult();
      return context.currentExpression;
    },
    press(key, options = {}) {
      for (const handler of listeners.keydown) handler({ key, ...options });
    },
  };
}

module.exports = { loadCalculator, root, scriptPath };
