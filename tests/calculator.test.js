const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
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

test("evaluates signs before powers and implicit multiplication", () => {
  const { evaluate } = loadCalculator();
  checkAll(
    [
      ["-2^2", "-4"],
      ["(-2)^2", "4"],
      ["2^-2", "0.25"],
      ["3-2^2", "-1"],
      ["3--2^2", "7"],
      ["3*-2^2", "-12"],
      ["8/-2^2", "-2"],
      ["8/--2", "4"],
      ["-sin(30)^2", "-0.25"],
      ["1e-7*2", "2e-7"],
      ["(2)(3)", "6"],
      ["(2)3", "6"],
      ["2ln(1)", "0"],
      ["2sqrt(9)", "6"],
      ["2sinh(0)", "0"],
      ["(2)sin(90)", "2"],
      ["2e3", "2000"],
    ],
    evaluate,
  );
});

test("typing after an error starts again", () => {
  const { app, evaluate } = loadCalculator();
  const after = (failed, fn, ...args) => {
    app.currentExpression = failed;
    app[fn](...args);
    return app.currentExpression;
  };
  assert.equal(evaluate("1/0"), "Error");
  app.appendToResult(5);
  assert.equal(app.currentExpression, "5");
  assert.equal(after("Error: Negative", "appendToResult", 5), "5");
  assert.equal(after("Undefined", "appendToResult", 5), "5");
  assert.equal(after("Infinity", "appendToResult", 5), "5");
  assert.equal(after("Error", "bracketToResult", "("), "(");
  assert.equal(after("Error", "operatorToResult", "-"), "-");
  assert.equal(after("Error", "trigButtonPressed", "sin"), "sin(");
  assert.equal(after("Error", "backspace"), "");
  assert.equal(after("12", "appendToResult", 5), "125");
});

test("voice input", () => {
  const { app } = loadCalculator();
  const speak = (text) => {
    app.currentExpression = "";
    app.handleSpokenMath(text);
    return app.currentExpression;
  };
  checkAll(
    [
      ["six plus two", "6+2"],
      ["Six times seven", "6*7"],
      ["6 x 2", "6*2"],
      ["6x2", "6*2"],
      ["ten minus four", "10-4"],
      ["two point five", "2.5"],
      ["sixteen divided by eight", "16/8"],
      ["twenty-five multiplied by sixty", "25*60"],
      ["thirty one add 3.5", "31+3.5"],
    ],
    speak,
  );
});

test("analyze point", () => {
  const { app, element, alerts } = loadCalculator();
  // graphFunctions is declared with let, so it is not a property of app
  vm.runInContext('graphFunctions.push({ expression: "x^2" })', app);
  element("analysis-x").value = "2";
  app.analyzePoint();
  assert.equal(element("point-coords").textContent, "(2.0000, 4.0000)");
  assert.equal(element("point-value").textContent, "4.000000");
  assert.equal(element("point-analysis").textContent, "Increasing at this point");
  assert.equal(element("analysis-result").style.display, "block");
  assert.deepEqual(alerts, []);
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

test("graph signs before powers and implicit multiplication", () => {
  const { app } = loadCalculator();
  checkAll(
    [
      ["-x^2", -4],
      ["(-x)^2", 4],
      ["3 - x^2", -1],
      ["8/-x^2", -2],
      ["x^-2", 0.25],
      ["(x)(x)", 4],
      ["(x+1)(x-1)", 3],
      ["(x+1)x", 6],
      ["x(x+1)", 6],
      ["2ln(x)", 2 * Math.log(2)],
      ["xsin(x)", 2 * Math.sin(2)],
      ["2xexp(x)", 4 * Math.exp(2)],
      ["-exp(-x^2)", -Math.exp(-4)],
      ["2pi", 2 * Math.PI],
      ["2pix", 4 * Math.PI],
      ["2e^x", 2 * Math.E ** 2],
      ["xe^x", 2 * Math.E ** 2],
      ["2e3x", 4000],
      ["2e-3", 0.002],
      ["ln(", null],
    ],
    (expression) => app.evaluateFunction(expression, 2),
  );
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

test("function buttons work out the whole expression first", () => {
  const { app } = loadCalculator();
  const cases = [
    ["calculateSquareRoot", "9+16", "5"],
    ["calculateSquareRoot", "25", "5"],
    ["calculateSquareRoot", "2-6", "Error: Negative"],
    ["calculateFactorial", "2+3", "120"],
    ["calculateFactorial", "5P2", "2432902008176640000"],
    ["calculateReciprocal", "2+2", "0.25"],
    ["calculateReciprocal", "2-2", "Undefined"],
    ["calculateReciprocal", "3", "0.333333333333"],
    ["calculateReciprocal", "200000000000", "5e-12"],
    ["applyLogarithm", "50+50", "2"],
    ["cubeRootResult", "20+7", "3"],
    ["cubeRootResult", "2-10", "-2"],
    ["calculateExponential", "5-5", "1"],
    ["tenPower", "1+2", "1000"],
    ["convertToHex", "9+16", "0x19"],
  ];
  for (const [fn, expression, expected] of cases) {
    app.currentExpression = expression;
    app[fn]();
    assert.equal(app.currentExpression, expected, `${fn}: ${expression}`);
  }
  for (const fn of new Set(cases.map(([name]) => name))) {
    app.currentExpression = "2+";
    app[fn]();
    assert.equal(app.currentExpression, "Error", `${fn}: 2+`);
  }
});

test("memory recall can be used in a calculation", () => {
  const { app, element, evaluate } = loadCalculator();
  const store = (value) => {
    app.memoryClear();
    app.currentExpression = value;
    app.updateResult();
    app.memoryAdd();
  };
  const recall = (expression) => {
    app.currentExpression = expression;
    app.memoryRecall();
    assert.equal(element("result").value, app.currentExpression);
    return app.currentExpression;
  };
  store("7");
  // The stored number is still on the display when MR is pressed
  assert.equal(recall("7"), "7");
  app.operatorToResult("+");
  app.appendToResult(1);
  assert.equal(evaluate(app.currentExpression), "8");
  assert.equal(evaluate(recall("5+")), "12");
  store("-3");
  assert.equal(recall(""), "-3");
  assert.equal(evaluate(recall("5-")), "8");
});

test("M+ and M- use the whole expression", () => {
  const { app } = loadCalculator();
  const memoryAfter = (fn, expression) => {
    app.currentExpression = expression;
    app[fn]();
    app.currentExpression = "";
    app.memoryRecall();
    return app.currentExpression;
  };
  assert.equal(memoryAfter("memoryAdd", "3+4"), "7");
  assert.equal(memoryAfter("memorySubtract", "1+1"), "5");
  assert.equal(memoryAfter("memoryAdd", ""), "5");
  assert.equal(memoryAfter("memoryAdd", "2+"), "5");
  assert.equal(memoryAfter("memorySubtract", "1/0"), "5");
});

test("graph extrema", () => {
  const { app, element } = loadCalculator();
  const extrema = (expression) => {
    app.testExpression = expression;
    vm.runInContext("graphFunctions = [{ expression: testExpression }]", app);
    app.findExtrema();
    return element("point-analysis").textContent;
  };
  const none = "No local extrema detected in current view";
  checkAll(
    [
      ["x^2", "min at (0.000, 0.000)"],
      ["-(x^2)", "max at (0.000, 0.000)"],
      ["(x-1.23)^2+2", "min at (1.230, 2.000)"],
      ["x^3-3*x", "max at (-1.000, 2.000) | min at (1.000, -2.000)"],
      ["abs(x)", "min at (0.000, 0.000)"],
      ["x^3", none],
      ["5", none],
      ["1/x", none],
      ["1/x^2", none],
      ["tan(x)", none],
    ],
    extrema,
  );
  assert.equal(extrema("sin(x)").split(" | ").length, 6);
});

test("matrix inverse", () => {
  const { app, element } = loadCalculator();
  const inverse = (matrix) => {
    element("matrixA").value = matrix;
    app.matrixInverse();
    return element("matrixResult").textContent;
  };
  checkAll(
    [
      ["0 1\n1 0", "0 1\n1 0"],
      ["2 0\n0 4", "0.5 0\n0 0.25"],
      ["0 0 1\n1 0 0\n0 1 0", "0 1 0\n0 0 1\n1 0 0"],
      ["1 0\n0 1e-20", "1 0\n0 100000000000000000000"],
      ["1 2\n3 4", "-2 1\n1.5 -0.5"],
      ["4 7\n2 6", "0.6 -0.7\n-0.2 0.4"],
      ["1 2\n2 4", "Not invertible"],
      ["1 2 3\n4 5 6\n7 8 9", "Not invertible"],
      ["0 0\n0 0", "Not invertible"],
      ["1 2 3\n4 5 6", "Matrix must be square"],
    ],
    inverse,
  );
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

test("quick functions are plotted once, each in the next color", () => {
  const { app, element } = loadCalculator();
  const color = element("function-color");
  color.options = ["red", "teal"];
  color.selectedIndex = 0;
  app.loadPreset("sin(x)");
  app.loadPreset("sin(x)");
  assert.equal(element("graph-function").value, "sin(x)");
  assert.equal(color.selectedIndex, 1);
  app.loadPreset("x^2");
  assert.equal(color.selectedIndex, 0);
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

test("every unit offered by the converter has a conversion factor", () => {
  const { app } = loadCalculator();
  // unitConversions is not a property of app when declared with const or let
  const units = vm.runInContext("unitConversions", app);
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  for (const type of ["length", "weight", "area", "data"]) {
    for (const id of [`from-${type}`, `to-${type}`]) {
      const [, options] = html.match(
        new RegExp(`id="${id}"[^>]*>([\\s\\S]*?)</select>`),
      );
      const values = [...options.matchAll(/value="([^"]*)"/g)].map((m) => m[1]);
      assert.ok(values.length > 0, id);
      for (const value of values) {
        assert.ok(units[type][value] > 0, `${id}: ${value}`);
      }
    }
  }
});

test("converter results keep small values readable", () => {
  const { app } = loadCalculator();
  checkAll(
    [
      [3.10686, "3.1069"],
      [0, "0.0000"],
      [0.5, "0.5000"],
      [0.0123456, "0.01235"],
      [1 / 2.58999e6, "3.861e-7"],
      [-0.0001234567, "-0.0001235"],
    ],
    app.formatResult,
  );
});

test("every form field in index.html has a label", () => {
  const html = fs
    .readFileSync(path.join(root, "index.html"), "utf8")
    .replace(/<!--[\s\S]*?-->/g, "");
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  const labelled = [...html.matchAll(/<label\b[^>]*\sfor="([^"]+)"/g)].map(
    (m) => m[1],
  );
  assert.deepEqual(labelled.filter((id) => !ids.has(id)), []);
  const unlabelled = [...html.matchAll(/<(?:input|select|textarea)\b[^>]*>/g)]
    .map((m) => m[0])
    .filter((tag) => {
      const id = tag.match(/\sid="([^"]+)"/)?.[1];
      return !tag.includes("aria-label=") && !labelled.includes(id);
    });
  assert.deepEqual(unlabelled, []);
});
