"use strict";

const assert = require("assert");
const path = require("path");

require(path.join(__dirname, "..", "js", "rng.js"));
require(path.join(__dirname, "..", "js", "data.js"));
require(path.join(__dirname, "..", "js", "generators.js"));

const AT = globalThis.AT;

function checkOptions(options, correctIndex, expected) {
  assert.ok(Array.isArray(options), "options is array");
  assert.strictEqual(options.length, expected, `options length ${expected}`);
  assert.ok(correctIndex >= 0 && correctIndex < options.length, "correctIndex in range");
  assert.strictEqual(new Set(options).size, options.length, "options are unique");
  assert.ok(options.every((o) => typeof o === "string" && o.length > 0), "options non-empty strings");
}

function checkNotes(q) {
  assert.ok(Array.isArray(q.optionNotes), "optionNotes is array");
  assert.strictEqual(q.optionNotes.length, q.options.length, "optionNotes covers every option");
  assert.ok(q.optionNotes.every((n) => typeof n === "string" && n.length > 5), "optionNotes non-empty");
  assert.ok(q.optionNotes[q.correctIndex].startsWith("Верно"), "correct option has a positive note");
}

function template(question) {
  return question.replace(/«[^»]*»/g, "X").replace(/\d+/g, "N");
}

let charts = 0;
let metrics = 0;
let cases = 0;
let processes = 0;
let diagrams = 0;
let reasonings = 0;
let projects = 0;

const chartTypes = new Set();
const diagramTypes = new Set();
const reasoningTopics = new Set();
const projectTitles = new Set();
const questions = {
  chart: new Set(),
  metrics: new Set(),
  cases: new Set(),
  process: new Set(),
  diagrams: new Set(),
  reasoning: new Set(),
  project: new Set(),
};

for (let seed = 1; seed <= 300; seed++) {
  const rng = AT.makeRng(seed);

  const chart = AT.generateChart(rng);
  checkOptions(chart.options, chart.correctIndex, chart.options.length);
  checkNotes(chart);
  assert.ok(chart.options.length >= 4 && chart.options.length <= 6);
  const ch = chart.chart;
  chartTypes.add(ch.type);
  questions.chart.add(template(chart.question));
  if (ch.type === "bar") {
    assert.ok(ch.categories.length === ch.values.length && ch.values.length === 5);
    assert.ok(ch.values.every((v) => Number.isFinite(v)));
  } else if (ch.type === "scatter") {
    assert.strictEqual(ch.points.length, 26);
    assert.ok(ch.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)));
  } else if (ch.type === "funnel") {
    assert.strictEqual(ch.stages.length, 4);
    assert.ok(ch.stages.every((s) => Number.isFinite(s.value)));
  } else if (ch.type === "waterfall") {
    assert.strictEqual(ch.factors.length, 5);
    assert.ok(Number.isFinite(ch.start) && Number.isFinite(ch.end));
  } else {
    assert.strictEqual(ch.points.length, 36);
    assert.ok(ch.points.every((p) => p.y === null || Number.isFinite(p.y)), "chart y finite or gap");
  }
  assert.ok(chart.explanation.length > 20);
  assert.ok(chart.trap && chart.trap.length > 10);
  assert.ok(chart.topic && chart.topic.length > 2, "chart topic");
  charts++;

  const metric = AT.generateMetric(rng);
  checkOptions(metric.options, metric.correctIndex, 4);
  checkNotes(metric);
  questions.metrics.add(template(metric.question));
  assert.ok(metric.question.length > 5);
  assert.ok(metric.explanation.length > 10);
  assert.ok(metric.trap && metric.trap.length > 10);
  assert.ok(metric.topic && metric.topic.length > 2, "metric topic");
  metrics++;

  const business = AT.generateCase(rng);
  checkOptions(business.options, business.correctIndex, 4);
  checkNotes(business);
  questions.cases.add(template(business.question));
  assert.ok(Array.isArray(business.given) && business.given.length >= 3);
  assert.ok(business.question.length > 5);
  assert.ok(business.explanation.length > 20);
  assert.ok(business.trap && business.trap.length > 10);
  assert.ok(business.topic && business.topic.length > 2, "case topic");
  cases++;

  const process = AT.generateProcess(rng);
  checkOptions(process.options, process.correctIndex, 4);
  checkNotes(process);
  questions.process.add(template(process.question));
  assert.ok(Array.isArray(process.flow) && process.flow.length >= 4);
  assert.ok(process.flow.every((s) => Number.isFinite(s.work) && Number.isFinite(s.wait)));
  assert.ok(Array.isArray(process.given) && process.given.length >= 3);
  assert.ok(process.explanation.length > 20);
  assert.ok(process.trap && process.trap.length > 10);
  assert.ok(process.topic && process.topic.length > 2, "process topic");
  processes++;

  const diagram = AT.generateDiagram(rng);
  checkOptions(diagram.options, diagram.correctIndex, 4);
  checkNotes(diagram);
  diagramTypes.add(diagram.diagram.type);
  questions.diagrams.add(template(diagram.question));
  assert.ok(diagram.diagram && diagram.diagram.type);
  assert.ok(diagram.explanation.length > 20);
  assert.ok(diagram.trap && diagram.trap.length > 10);
  assert.ok(diagram.topic && diagram.topic.length > 2, "diagram topic");
  diagrams++;

  const reasoning = AT.generateReasoning(rng);
  checkOptions(reasoning.options, reasoning.correctIndex, 4);
  checkNotes(reasoning);
  assert.ok(reasoning.question.length > 5);
  assert.ok(reasoning.scenario && reasoning.scenario.length > 20);
  assert.ok(reasoning.explanation.length > 20);
  assert.ok(reasoning.trap && reasoning.trap.length > 10);
  assert.ok(reasoning.topic && reasoning.topic.length > 2, "reasoning topic");
  reasoningTopics.add(reasoning.topic);
  questions.reasoning.add(template(reasoning.question));
  reasonings++;

  const project = AT.generateProject(rng);
  assert.ok(project.project && project.project.title, "project title");
  assert.ok(Array.isArray(project.project.columns) && project.project.columns.length >= 2);
  assert.ok(Array.isArray(project.project.rows) && project.project.rows.length >= 4);
  assert.ok(
    project.project.rows.every((row) => row.length === project.project.columns.length),
    "project rows match columns"
  );
  assert.ok(Array.isArray(project.project.steps) && project.project.steps.length >= 3, "project has steps");
  projectTitles.add(project.project.title);
  for (const step of project.project.steps) {
    checkOptions(step.options, step.correctIndex, 4);
    checkNotes(step);
    assert.ok(step.question.length > 5);
    assert.ok(step.explanation.length > 20);
    assert.ok(step.trap && step.trap.length > 10);
    assert.ok(step.topic && step.topic.length > 2, "project step topic");
    questions.project.add(template(step.question));
  }
  projects++;
}

for (const type of ["bar", "scatter", "funnel", "waterfall"]) {
  assert.ok(chartTypes.has(type), `chart type ${type} is generated`);
}
for (const type of ["ishikawa", "pareto", "matrix", "whys", "sipoc", "swimlane"]) {
  assert.ok(diagramTypes.has(type), `diagram type ${type} is generated`);
}
assert.ok(reasoningTopics.size >= 8, `reasoning covers at least 8 topics, got ${reasoningTopics.size}`);
assert.strictEqual(projectTitles.size, 3, "all three projects are generated");
for (const mode of Object.keys(questions)) {
  assert.ok(questions[mode].size >= 3, `${mode} has at least 3 question variants`);
}

console.log(
  `OK: charts ${charts}, metrics ${metrics}, cases ${cases}, processes ${processes}, diagrams ${diagrams}, ` +
    `reasoning ${reasonings}, projects ${projects}; ` +
    `question variants ${Object.entries(questions)
      .map(([m, set]) => `${m} ${set.size}`)
      .join(", ")}`
);
