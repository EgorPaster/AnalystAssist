(function (global) {
  "use strict";

  const AT = global.AT;
  const STORAGE_KEY = "analytics-trainer-stats-v1";
  const MODES = ["chart", "metrics", "cases", "process", "diagrams", "reasoning", "project"];
  const MODE_NAMES = {
    chart: "Графики",
    metrics: "Метрики",
    cases: "Кейсы",
    process: "Процессы",
    diagrams: "Диаграммы",
    reasoning: "Ошибки",
    project: "Проект",
  };

  const ACHIEVEMENTS = [
    { id: "first", label: "Первый шаг", test: (s) => s.total >= 1 },
    { id: "ten", label: "10 ответов", test: (s) => s.total >= 10 },
    { id: "fifty", label: "50 ответов", test: (s) => s.total >= 50 },
    { id: "hundred", label: "100 ответов", test: (s) => s.total >= 100 },
    { id: "streak3", label: "Серия 3", test: (s) => s.bestStreak >= 3 },
    { id: "streak5", label: "Серия 5", test: (s) => s.bestStreak >= 5 },
    { id: "streak10", label: "Серия 10", test: (s) => s.bestStreak >= 10 },
    { id: "acc80", label: "Точность 80%", test: (s) => s.total >= 20 && s.correct / s.total >= 0.8 },
    { id: "allModes", label: "Все режимы", test: (s) => MODES.every((m) => s.byMode[m].total > 0) },
    { id: "reasoning5", label: "5 ошибок найдено", test: (s) => s.byMode.reasoning.correct >= 5 },
    { id: "projects", label: "Проект: 3 шага", test: (s) => s.byMode.project.correct >= 3 },
  ];

  const $ = (id) => document.getElementById(id);
  const els = {
    tabs: [...document.querySelectorAll(".tab")],
    modeLabel: $("mode-label"),
    questionCount: $("question-count"),
    chartWrap: $("chart-wrap"),
    chart: $("chart"),
    diagram: $("diagram"),
    flow: $("flow"),
    project: $("project"),
    given: $("given"),
    scenario: $("scenario"),
    question: $("question"),
    options: $("options"),
    feedback: $("feedback"),
    verdict: $("verdict"),
    mistake: $("mistake"),
    explanation: $("explanation"),
    next: $("next"),
    accuracy: $("accuracy"),
    streak: $("streak"),
    bestStreak: $("best-streak"),
    total: $("total"),
    topAccuracy: $("top-accuracy"),
    topStreak: $("top-streak"),
    topTotal: $("top-total"),
    modeStats: $("mode-stats"),
    weakSpots: $("weak-spots"),
    achievements: $("achievements"),
    reset: $("reset"),
  };

  function emptyStats() {
    const byMode = {};
    for (const mode of MODES) byMode[mode] = { total: 0, correct: 0 };
    return {
      total: 0,
      correct: 0,
      streak: 0,
      bestStreak: 0,
      byMode,
      byTopic: {},
    };
  }

  function loadStats() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return emptyStats();
      const data = JSON.parse(raw);
      const base = emptyStats();
      const byMode = {};
      for (const mode of MODES) {
        byMode[mode] = {
          ...base.byMode[mode],
          ...((data.byMode && data.byMode[mode]) || {}),
        };
      }
      const byTopic = {};
      if (data.byTopic && typeof data.byTopic === "object") {
        for (const [topic, value] of Object.entries(data.byTopic)) {
          byTopic[topic] = {
            total: Number(value && value.total) || 0,
            correct: Number(value && value.correct) || 0,
          };
        }
      }
      return {
        total: Number(data.total) || 0,
        correct: Number(data.correct) || 0,
        streak: Number(data.streak) || 0,
        bestStreak: Number(data.bestStreak) || 0,
        byMode,
        byTopic,
      };
    } catch (e) {
      return emptyStats();
    }
  }

  function saveStats() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.stats));
    } catch (e) {
      /* localStorage может быть недоступен */
    }
  }

  const state = {
    mode: "chart",
    current: null,
    answered: false,
    questionNo: 1,
    project: null,
    projectIndex: 0,
    stats: loadStats(),
  };

  function accuracyText(total, correct) {
    if (!total) return "—";
    return Math.round((correct / total) * 100) + "%";
  }

  function renderStats() {
    const s = state.stats;
    const acc = accuracyText(s.total, s.correct);
    els.accuracy.textContent = acc;
    els.topAccuracy.textContent = acc;
    els.streak.textContent = String(s.streak);
    els.topStreak.textContent = String(s.streak);
    els.bestStreak.textContent = String(s.bestStreak);
    els.total.textContent = String(s.total);
    els.topTotal.textContent = String(s.total);

    els.modeStats.innerHTML = "";
    for (const mode of MODES) {
      const m = s.byMode[mode];
      const pct = m.total ? Math.round((m.correct / m.total) * 100) : 0;
      const row = document.createElement("div");
      row.className = "mode-stat";
      const name = document.createElement("span");
      name.textContent = MODE_NAMES[mode];
      const bar = document.createElement("div");
      bar.className = "bar";
      const fill = document.createElement("i");
      fill.style.width = pct + "%";
      bar.appendChild(fill);
      const val = document.createElement("b");
      val.textContent = m.total ? `${m.correct}/${m.total}` : "—";
      row.append(name, bar, val);
      els.modeStats.appendChild(row);
    }
    renderWeakSpots();
    renderAchievements();
  }

  function renderWeakSpots() {
    if (!els.weakSpots) return;
    const topics = Object.entries(state.stats.byTopic)
      .map(([name, v]) => ({
        name,
        total: v.total,
        correct: v.correct,
        acc: v.total ? v.correct / v.total : 0,
      }))
      .filter((x) => x.total >= 3)
      .sort((a, b) => a.acc - b.acc)
      .slice(0, 4);

    els.weakSpots.innerHTML = "";
    if (!topics.length) {
      const p = document.createElement("p");
      p.className = "empty-note";
      p.textContent = "Ответь на 3 вопроса по одной теме — покажу слабые места.";
      els.weakSpots.appendChild(p);
      return;
    }
    for (const t of topics) {
      const row = document.createElement("div");
      row.className = "weak-row";
      const name = document.createElement("span");
      name.textContent = t.name;
      const bar = document.createElement("div");
      bar.className = "bar";
      const fill = document.createElement("i");
      fill.style.width = Math.round(t.acc * 100) + "%";
      bar.appendChild(fill);
      const val = document.createElement("b");
      val.textContent = `${Math.round(t.acc * 100)}% (${t.correct}/${t.total})`;
      row.append(name, bar, val);
      els.weakSpots.appendChild(row);
    }
  }

  function renderAchievements() {
    if (!els.achievements) return;
    els.achievements.innerHTML = "";
    for (const a of ACHIEVEMENTS) {
      const unlocked = a.test(state.stats);
      const chip = document.createElement("span");
      chip.className = "achievement" + (unlocked ? " achieved" : "");
      chip.textContent = (unlocked ? "★ " : "☆ ") + a.label;
      els.achievements.appendChild(chip);
    }
  }

  function drawCurrentChart(reveal) {
    if (state.current && state.current.chart) {
      AT.drawChart(els.chart, state.current.chart, reveal);
    }
  }

  function renderFlow(steps, reveal) {
    els.flow.innerHTML = "";
    if (!steps || !steps.length) return;
    const bottleneck = steps.reduce((a, b) => (b.work + b.wait > a.work + a.wait ? b : a));
    steps.forEach((step, i) => {
      if (i > 0) {
        const arrow = document.createElement("div");
        arrow.className = "flow-arrow";
        arrow.textContent = "→";
        els.flow.appendChild(arrow);
      }
      const card = document.createElement("div");
      card.className = "flow-step" + (reveal && step === bottleneck ? " hot" : "");
      const name = document.createElement("div");
      name.className = "flow-name";
      name.textContent = step.name;
      const role = document.createElement("div");
      role.className = "flow-role";
      role.textContent = step.role;
      const metrics = document.createElement("div");
      metrics.className = "flow-metrics";
      metrics.innerHTML =
        `<span>работа <b>${step.work}′</b></span>` +
        `<span>ожидание <b>${step.wait}′</b></span>` +
        `<span>ошибки <b>${String(step.error).replace(".", ",")}%</b></span>`;
      card.append(name, role, metrics);
      els.flow.appendChild(card);
    });
  }

  function scenarioText(q) {
    if (q.mode === "reasoning") return q.scenario || "";
    if (!q.title) return q.scenario || "";
    if (!q.scenario) return q.title;
    if (q.scenario.toLowerCase().includes(q.title.toLowerCase())) return q.scenario;
    return `${q.title}. ${q.scenario}`;
  }

  function projectStep(gen, index) {
    const p = gen.project;
    const step = p.steps[index];
    return {
      ...step,
      mode: "project",
      project: { title: p.title, columns: p.columns, rows: p.rows, total: p.steps.length },
    };
  }

  function renderProject(gen, index) {
    if (!els.project) return;
    const p = gen.project;
    els.project.innerHTML = "";
    const title = document.createElement("div");
    title.className = "project-title";
    title.textContent = p.title;
    const sub = document.createElement("div");
    sub.className = "project-sub";
    sub.textContent = `Шаг ${index + 1} из ${p.steps.length} · данные проекта`;
    const table = document.createElement("table");
    table.className = "project-table";
    const thead = document.createElement("thead");
    const headRow = document.createElement("tr");
    for (const col of p.columns) {
      const th = document.createElement("th");
      th.textContent = col;
      headRow.appendChild(th);
    }
    thead.appendChild(headRow);
    table.appendChild(thead);
    const tbody = document.createElement("tbody");
    for (const row of p.rows) {
      const tr = document.createElement("tr");
      for (const cell of row) {
        const td = document.createElement("td");
        td.textContent = cell;
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    els.project.append(title, sub, table);
  }

  function renderQuestion() {
    const q = state.current;
    if (!q) return;

    const topicSuffix = q.topic && (state.mode === "reasoning" || state.mode === "project")
      ? ` · ${q.topic.replace(/^Проект: /, "")}`
      : "";
    els.modeLabel.textContent = MODE_NAMES[state.mode] + topicSuffix;
    const hasProject = Boolean(state.project && q.project);
    els.questionCount.textContent = hasProject
      ? `Шаг ${state.projectIndex + 1} из ${state.project.project.steps.length}`
      : `Вопрос ${state.questionNo}`;
    els.feedback.classList.add("hidden");
    els.next.classList.add("hidden");
    els.verdict.className = "verdict";
    els.verdict.textContent = "";
    els.mistake.className = "mistake hidden";
    els.mistake.textContent = "";
    els.explanation.textContent = "";

    const hasChart = Boolean(q.chart);
    els.chartWrap.classList.toggle("hidden", !hasChart);
    if (hasChart) {
      els.chartWrap.style.display = "";
      requestAnimationFrame(() => drawCurrentChart(false));
    }

    els.project.classList.toggle("hidden", !hasProject);
    if (hasProject) renderProject(state.project, state.projectIndex);
    else els.project.innerHTML = "";

    const hasDiagram = Boolean(q.diagram);
    els.diagram.classList.toggle("hidden", !hasDiagram);
    if (hasDiagram) AT.renderDiagram(els.diagram, q.diagram, false);
    else els.diagram.innerHTML = "";

    const hasFlow = Boolean(q.flow);
    els.flow.classList.toggle("hidden", !hasFlow);
    if (hasFlow) renderFlow(q.flow, false);
    else els.flow.innerHTML = "";

    els.given.innerHTML = "";
    if (q.given && q.given.length) {
      for (const item of q.given) {
        const row = document.createElement("div");
        const dot = document.createElement("span");
        dot.textContent = "•";
        const text = document.createElement("span");
        text.textContent = item;
        row.append(dot, text);
        els.given.appendChild(row);
      }
    }

    els.scenario.textContent = scenarioText(q);
    els.question.textContent = q.question;

    els.options.innerHTML = "";
    q.options.forEach((text, index) => {
      const btn = document.createElement("button");
      btn.className = "option";
      btn.type = "button";
      btn.dataset.index = String(index);
      const key = document.createElement("span");
      key.className = "key";
      key.textContent = String(index + 1);
      const label = document.createElement("span");
      label.textContent = text;
      btn.append(key, label);
      btn.addEventListener("click", () => answer(index));
      els.options.appendChild(btn);
    });
  }

  function answer(index) {
    if (state.answered || !state.current) return;
    state.answered = true;
    const q = state.current;
    const correct = index === q.correctIndex;

    [...els.options.querySelectorAll(".option")].forEach((btn) => {
      const i = Number(btn.dataset.index);
      btn.disabled = true;
      if (i === q.correctIndex) btn.classList.add("correct");
      if (i === index && !correct) btn.classList.add("wrong");
    });

    els.verdict.textContent = correct ? "Верно" : "Неверно";
    els.verdict.className = "verdict " + (correct ? "good" : "bad");
    if (!correct) {
      const note = q.optionNotes && q.optionNotes[index] ? q.optionNotes[index] : q.trap;
      els.mistake.textContent =
        `Вы выбрали: «${q.options[index]}». ` +
        (note ? `${note} ` : "") +
        `Правильный ответ: «${q.options[q.correctIndex]}».`;
      els.mistake.classList.remove("hidden");
    } else {
      els.mistake.className = "mistake hidden";
      els.mistake.textContent = "";
    }
    els.explanation.textContent = q.explanation;
    els.feedback.classList.remove("hidden");
    els.next.classList.remove("hidden");

    const s = state.stats;
    const topic = q.topic || "Общее";
    const topicStats = s.byTopic[topic] || (s.byTopic[topic] = { total: 0, correct: 0 });
    s.total++;
    s.byMode[state.mode].total++;
    topicStats.total++;
    if (correct) {
      s.correct++;
      s.byMode[state.mode].correct++;
      topicStats.correct++;
      s.streak++;
      s.bestStreak = Math.max(s.bestStreak, s.streak);
    } else {
      s.streak = 0;
    }
    saveStats();
    renderStats();
    if (q.chart) drawCurrentChart(true);
    if (q.diagram) AT.renderDiagram(els.diagram, q.diagram, true);
    if (q.flow) renderFlow(q.flow, true);
  }

  function nextQuestion() {
    if (!state.answered) return;
    state.answered = false;

    if (state.mode === "project" && state.project && state.projectIndex < state.project.project.steps.length - 1) {
      state.projectIndex++;
      state.current = projectStep(state.project, state.projectIndex);
      renderQuestion();
      return;
    }

    state.questionNo++;
    state.project = null;
    state.projectIndex = 0;
    const rng = AT.makeRng((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0);
    if (state.mode === "project") {
      state.project = AT.generateProject(rng);
      state.current = projectStep(state.project, 0);
    } else {
      state.current = AT.generate(state.mode, rng);
    }
    renderQuestion();
  }

  function setMode(mode) {
    if (!MODES.includes(mode) || mode === state.mode) return;
    state.mode = mode;
    state.answered = false;
    state.questionNo = 1;
    state.project = null;
    state.projectIndex = 0;
    els.tabs.forEach((tab) => tab.classList.toggle("active", tab.dataset.mode === mode));
    const rng = AT.makeRng((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0);
    if (mode === "project") {
      state.project = AT.generateProject(rng);
      state.current = projectStep(state.project, 0);
    } else {
      state.current = AT.generate(mode, rng);
    }
    renderQuestion();
  }

  els.tabs.forEach((tab) => {
    tab.addEventListener("click", () => setMode(tab.dataset.mode));
  });

  els.next.addEventListener("click", nextQuestion);

  els.reset.addEventListener("click", () => {
    if (!global.confirm("Сбросить весь прогресс?")) return;
    state.stats = emptyStats();
    state.streak = 0;
    saveStats();
    renderStats();
    state.questionNo = 1;
    state.answered = false;
    state.project = null;
    state.projectIndex = 0;
    const rng = AT.makeRng((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0);
    if (state.mode === "project") {
      state.project = AT.generateProject(rng);
      state.current = projectStep(state.project, 0);
    } else {
      state.current = AT.generate(state.mode, rng);
    }
    renderQuestion();
  });

  global.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      if (state.answered) {
        e.preventDefault();
        nextQuestion();
      }
      return;
    }
    const n = Number(e.key);
    if (Number.isInteger(n) && n >= 1 && n <= 9 && !state.answered) {
      const btn = els.options.querySelector(`.option[data-index="${n - 1}"]`);
      if (btn) {
        e.preventDefault();
        btn.click();
      }
    }
  });

  global.addEventListener("resize", () => {
    if (state.current && state.current.chart) drawCurrentChart(state.answered);
  });

  // старт
  renderStats();
  const startRng = AT.makeRng((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0);
  if (state.mode === "project") {
    state.project = AT.generateProject(startRng);
    state.current = projectStep(state.project, 0);
  } else {
    state.current = AT.generate(state.mode, startRng);
  }
  renderQuestion();
})(globalThis);
