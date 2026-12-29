const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { loadCalculator, root, scriptPath } = require("./helpers/load-script");

function checkAll(cases, actual) {
  for (const [input, expected] of cases) {
    assert.equal(actual(input), expected, `input: ${input}`);
  }
}

test("evaluates arithmetic", () => {
  const { evaluate } = loadCalculator();
  checkAll(
    [
      ["5+3", "8"],
      ["2+3*4", "14"],
      ["(2+3)*4", "20"],
      ["2.5*3", "7.5"],
      ["2**3", "8"],
      ["2^3", "8"],
      ["2(3)", "6"],
      ["sqrt(16)", "4"],
      ["log(100)", "2"],
      ["1/0", "Error"],
      ["2+", "Error"],
    ],
    evaluate,
  );
});

test("evaluates permutations and combinations", () => {
  const { evaluate } = loadCalculator();
  checkAll([["5P2", "20"], ["5C2", "10"], ["2C5", "Error"]], evaluate);
});

test("calculator trig uses degrees", () => {
  const { evaluate } = loadCalculator();
  checkAll(
    [
      ["sin(90)", "1"],
      ["sin(30)", "0.5"],
      ["sin(180)", "0"],
      ["cos(60)", "0.5"],
      ["cos(90)", "0"],
      ["tan(45)", "1"],
      ["tan(90)", "Error"],
      ["asin(1)", "90"],
      ["acos(0)", "90"],
      ["atan(1)", "45"],
      ["sinh(0)", "0"],
      ["asinh(0)", "0"],
    ],
    evaluate,
  );
});

test("graph trig uses radians", () => {
  const { app } = loadCalculator();
  assert.equal(app.evaluateFunction("sin(x)", Math.PI / 2), 1);
  assert.equal(app.evaluateFunction("asin(x)", 1), Math.PI / 2);
  assert.equal(app.evaluateFunction("2x^2+1", 3), 19);
});

test("ans uses the last valid result", () => {
  const { evaluate } = loadCalculator();
  evaluate("2-10");
  assert.equal(evaluate("5-ans"), "13");
  evaluate("1/0");
  assert.equal(evaluate("ans+1"), "14");
});

test("percent key", () => {
  const { app, evaluate } = loadCalculator();
  const percent = (expression) => {
    app.currentExpression = expression;
    app.percentToResult();
    return app.currentExpression;
  };
  checkAll(
    [
      ["50", "0.5"],
      ["-50", "-0.5"],
      ["200+10", "200+20"],
      ["200-10", "200-20"],
      ["200*10", "200*0.1"],
      ["200/10", "200/0.1"],
      ["2*3+10", "2*3+0.6"],
      ["2*(50+10", "2*(50+5"],
      ["(20+30)+10", "(20+30)+5"],
      ["5*-10", "5*-0.1"],
      ["-200-10", "-200-(-20)"],
      ["200+", "200+"],
      ["", ""],
      ["Error", "Error"],
    ],
    percent,
  );
  assert.equal(evaluate(percent("200+10")), "220");
  evaluate("100");
  assert.equal(percent("ans+10"), "ans+10");
});

test("ids in index.html are unique", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  const repeated = ids.filter((id, index) => ids.indexOf(id) !== index);
  assert.deepEqual(repeated, []);
});

test("equals shows the result in English, ready to be spoken", () => {
  const { evaluate, element } = loadCalculator();
  evaluate("5+3");
  assert.match(element("word-result").innerHTML, /<strong>Eight<\/strong>/);
  assert.equal(element("word-result").textContent, "");
});

test("numberToWords", () => {
  const { app } = loadCalculator();
  checkAll(
    [
      [0, "Zero"],
      ["0", "Zero"],
      ["", ""],
      [-5, "Negative Five"],
      [1.05, "One Point Zero Five"],
      [42, "Forty-Two"],
      [1500, "One Thousand, Five Hundred"],
      [1e15, "One Quadrillion"],
      [1e21, "One Times Ten To The Power Of Twenty-One"],
      [-1.5e-7, "Negative One Point Five Times Ten To The Power Of Negative Seven"],
    ],
    app.numberToWords,
  );
});

test("square and cube buttons", () => {
  const { app } = loadCalculator();
  const run = (fn, expression) => {
    app.currentExpression = expression;
    app[fn]();
    return app.currentExpression;
  };
  assert.equal(run("calculateSquare", "-4"), "16");
  assert.equal(run("calculateCube", "3"), "27");
  assert.equal(run("calculateSquare", "2+3"), "25");
  assert.equal(run("calculateSquare", "2+"), "Error");
});

test("simultaneous equation solver", () => {
  const { app, element } = loadCalculator();
  const solve = ([eq1, eq2]) => {
    element("eq1").value = eq1;
    element("eq2").value = eq2;
    app.solveSimultaneous();
    return element("simultaneous-result").textContent;
  };
  assert.equal(solve(["2x + 3y = 6", "x - y = 1"]), "x = 1.8, y = 0.8");
  assert.equal(solve(["-x + y = 1", "x + y = 3"]), "x = 1, y = 2");
  assert.match(solve(["x + y = 1", "2x + 2y = 2"]), /no unique solution/);
  assert.match(solve(["", "x + y = 1"]), /Enter two equations/);
  assert.match(solve(["x^2 + y = 1", "x + y = 1"]), /Enter two equations/);
});

test("bitwise operations keep history and have no side effects", () => {
  const { app, element, evaluate, history, listeners, fetchCount } =
    loadCalculator();
  evaluate("5+3");
  const before = [listeners.keydown.length, fetchCount()];
  element("bitwise-num1").value = "5";
  element("bitwise-num2").value = "3";
  app.bitwiseAND();
  assert.equal(element("bitwise-decimal").textContent, 1);
  assert.deepEqual(
    history().map((item) => item.expression),
    ["5+3", "5 & 3 = 1"],
  );
  assert.deepEqual([listeners.keydown.length, fetchCount()], before);
});

test("keyboard input ignores shortcuts and other fields", () => {
  const { app, press } = loadCalculator();
  press("7");
  press("c", { ctrlKey: true });
  press("8", { target: { closest: () => ({}) } });
  press("9", { target: { closest: () => null } });
  assert.equal(app.currentExpression, "79");
});

test("currency rates load without a popup", async () => {
  const { app, alerts } = loadCalculator();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(app.currencyRates.EUR, 0.5);
  assert.deepEqual(alerts, []);
});

test("roman numerals", () => {
  const { app } = loadCalculator();
  assert.equal(app.arabicToRoman(1994).roman, "MCMXCIV");
  assert.equal(app.romanToArabic("mcmxciv"), 1994);
  assert.throws(() => app.romanToArabic("IIII"), /Did you mean "IV"/);
});

test("every inline handler in index.html calls a function that exists", () => {
  const { app } = loadCalculator();
  const html = fs
    .readFileSync(path.join(root, "index.html"), "utf8")
    .replace(/<!--[\s\S]*?-->/g, "");
  const missing = new Set();
  for (const [, code] of html.matchAll(/\son[a-z]+="([^"]*)"/g)) {
    // Quoted arguments such as loadPreset('sin(x)') are not calls
    const calls = code.replace(/'[^']*'/g, "''");
    for (const [, name] of calls.matchAll(/(?<![\w.])([A-Za-z_]\w*)\(/g)) {
      if (typeof app[name] !== "function") missing.add(name);
    }
  }
  assert.deepEqual([...missing], []);
});

test("normalizeExpression is defined only once", () => {
  const source = fs.readFileSync(scriptPath, "utf8");
  assert.equal(source.match(/function normalizeExpression\(/g).length, 1);
});
