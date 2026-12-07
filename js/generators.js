(function (global) {
  "use strict";

  const AT = global.AT;
  const metrics = AT.metrics;
  const chartMetrics = AT.chartMetrics;
  const counterPairs = AT.counterPairs;

  const CHART_LABELS = [
    "Тренд",
    "Сезонность",
    "Тренд + сезонность",
    "Экспоненциальный рост",
    "Насыщение",
    "Разворот тренда",
    "Выброс",
    "Сдвиг уровня",
    "Пропуск данных",
    "Шум",
  ];

  function fmtMoney(v) {
    return Math.round(v).toLocaleString("ru-RU") + " BYN";
  }

  function fmtPct(v) {
    return v.toFixed(1).replace(".", ",") + "%";
  }

  function makeOptions(rng, correct, pool, count) {
    const distractors = [];
    const fallback = [
      "Ни один из вариантов",
      "Недостаточно данных",
      "Зависит от контекста",
      "Оба варианта равны",
    ];
    for (const item of [...rng.shuffle(pool), ...fallback]) {
      if (item === correct || distractors.includes(item)) continue;
      distractors.push(item);
      if (distractors.length >= count - 1) break;
    }
    while (distractors.length < count - 1) {
      const filler = `Вариант ${distractors.length + 2}`;
      if (filler !== correct) distractors.push(filler);
    }
    const options = rng.shuffle([correct, ...distractors]);
    return { options, correctIndex: options.indexOf(correct) };
  }

  function roundSeries(values, decimals) {
    return values.map((v) => {
      if (v === null) return null;
      const f = Math.pow(10, decimals);
      return Math.round(v * f) / f;
    });
  }

  function generateLineChart(rng) {
    const metric = rng.pick(chartMetrics);
    const n = 36;
    const base = metric.base;
    const noise = base * 0.022;
    const patterns = [
      "trend", "trendDown", "season", "trendSeason", "exponential",
      "saturation", "reversal", "outlier", "shift", "gap", "noise",
    ];
    const pattern = rng.pick(patterns);
    const values = [];

    const slope = metric.trend * rng.float(0.75, 1.15);
    const seasonAmp = metric.amp * rng.float(0.85, 1.15);
    const period = rng.pick([6, 9, 12]);
    const shiftIndex = rng.int(14, 24);
    const outlierIndex = rng.int(7, 28);
    const shiftSign = rng.chance(0.5) ? 1 : -1;
    const outlierSign = rng.chance(0.5) ? 1 : -1;
    const gapFrom = rng.int(13, 19);
    const gapTo = gapFrom + rng.int(2, 4);
    const reversalAt = rng.int(14, 22);

    for (let i = 0; i < n; i++) {
      let value = base;
      if (pattern === "trend") value += slope * i;
      if (pattern === "trendDown") value += base * 0.5 - slope * i;
      if (pattern === "season") value += seasonAmp * Math.sin((i / period) * Math.PI * 2);
      if (pattern === "trendSeason") {
        value += slope * 0.6 * i + seasonAmp * 0.7 * Math.sin((i / period) * Math.PI * 2);
      }
      if (pattern === "exponential") value = base * Math.pow(1.045, i);
      if (pattern === "saturation") value = base + base * 0.9 * (1 - Math.exp(-i / 9));
      if (pattern === "reversal") {
        value = i <= reversalAt
          ? base + slope * i
          : base + slope * reversalAt - slope * 1.5 * (i - reversalAt);
      }
      if (pattern === "shift" && i >= shiftIndex) value += base * 0.32 * shiftSign;
      if (pattern === "outlier" && i === outlierIndex) value += base * rng.float(0.35, 0.55) * outlierSign;
      if (pattern === "gap" && i >= gapFrom && i <= gapTo) {
        values.push(null);
        continue;
      }
      if (pattern === "noise") value += rng.float(-1, 1) * base * 0.05;
      else value += rng.float(-1, 1) * noise;
      values.push(Math.max(base * 0.08, value));
    }

    let correct = "Тренд";
    let highlight = null;
    if (pattern === "season") correct = "Сезонность";
    if (pattern === "trendSeason") correct = "Тренд + сезонность";
    if (pattern === "exponential") correct = "Экспоненциальный рост";
    if (pattern === "saturation") correct = "Насыщение";
    if (pattern === "reversal") correct = "Разворот тренда";
    if (pattern === "outlier") {
      correct = "Выброс";
      highlight = { type: "point", index: outlierIndex };
    }
    if (pattern === "shift") {
      correct = "Сдвиг уровня";
      highlight = { type: "vline", index: shiftIndex };
    }
    if (pattern === "gap") {
      correct = "Пропуск данных";
      highlight = { type: "gap", from: gapFrom, to: gapTo };
    }
    if (pattern === "noise") correct = "Шум";

    const explanations = {
      trend: "Линия устойчиво растёт или падает без повторяющегося рисунка. Проверь: рынок, реклама, изменение учёта или длинная сезонность?",
      trendDown: "Линия устойчиво снижается. Проверь: падение спроса, выгорание канала, изменение ассортимента или ошибка в данных?",
      season: "Пики и провалы повторяются с одинаковым шагом. Сравни с прошлым периодом, проверь день недели, праздники и акции.",
      trendSeason: "Есть и рост, и повторяющийся цикл. Не путай сезонный подъём с устойчивым трендом: сравнивай год к году.",
      exponential: "Рост ускоряется: каждый следующий шаг больше предыдущего. Проверь, не вирусный ли это эффект и где предел рынка.",
      saturation: "Рост замедляется и выходит на плато. Ищи потолок спроса, ограничение канала или нехватку мощности.",
      reversal: "Тренд развернулся: рост сменился падением (или наоборот). Проверь, что изменилось в точке разворота.",
      outlier: "Одна точка резко выбивается. Проверь: ошибка данных, разовый заказ, акция, сбой или дубль.",
      shift: "После точки уровень меняется и держится. Ищи изменение процесса, цены, политики, каналов или методики.",
      gap: "В данных пропуск. Не строй тренд через дыру: проверь, почему нет данных, и восстанови период.",
      noise: "Устойчивого тренда или цикла нет. Не принимай решение по шуму: разбей по сегментам или возьми больше данных.",
    };

    const traps = {
      trend: "Похоже на тренд, но проверь цикл: если пики повторяются с одинаковым шагом, это сезонность.",
      trendDown: "Падение не всегда тренд: проверь разовый сбой, смену учёта или сезонный провал.",
      season: "Сезонность — это повторяющийся цикл. Если линия ещё и растёт, не теряй тренд.",
      trendSeason: "Рост и сезонность легко перепутать с чистым трендом: смотри, повторяются ли пики.",
      exponential: "Экспонента ускоряется. Если рост линейный и равномерный — это обычный тренд.",
      saturation: "Насыщение — рост замедляется и выходит на плато. Не путай с разовым выбросом.",
      reversal: "Разворот — смена направления в точке. Это не выброс и не пропуск данных.",
      outlier: "Выброс — одна резкая точка. Если меняется весь уровень после точки — это сдвиг.",
      shift: "Сдвиг — уровень меняется и держится. Одна точка — это выброс.",
      gap: "Пропуск — дыра в данных. Не считай её нулём или падением: сначала восстанови период.",
      noise: "Шум — это отсутствие устойчивого паттерна. Не путай случайные колебания с трендом.",
    };

    const whyNot = {
      "Тренд": "на графике есть повторяющийся цикл, выброс или смена уровня, а не одно устойчивое направление",
      "Сезонность": "нет повторяющегося цикла с одинаковым шагом",
      "Тренд + сезонность": "нет одновременно тренда и повторяющегося цикла",
      "Экспоненциальный рост": "рост не ускоряется от шага к шагу",
      "Насыщение": "нет замедления роста и выхода на плато",
      "Разворот тренда": "нет смены направления: линия не разворачивается в точке",
      "Выброс": "нет одной точки, которая резко выбивается из ряда",
      "Сдвиг уровня": "уровень не меняется скачком и не держится на новом",
      "Пропуск данных": "в ряду нет пропущенных точек",
      "Шум": "на графике есть устойчивый паттерн, а не случайные колебания",
    };

    const nextActions = {
      "Тренд": "Сравнить с рынком и проверить, не изменился ли учёт",
      "Сезонность": "Сравнить с прошлым годом и календарём акций",
      "Тренд + сезонность": "Отделить тренд от сезонности: сравнить год к году",
      "Экспоненциальный рост": "Проверить предел роста и не вирусный ли эффект",
      "Насыщение": "Найти потолок спроса или мощности",
      "Разворот тренда": "Найти, что изменилось в точке разворота",
      "Выброс": "Проверить точку: ошибка, разовый заказ или сбой",
      "Сдвиг уровня": "Найти изменение процесса, цены или политики в точке сдвига",
      "Пропуск данных": "Восстановить пропущенный период и причину пропуска",
      "Шум": "Разбить по сегментам или взять больше данных",
    };

    const variant = rng.pick(["pattern", "pattern", "next"]);
    const chart = {
      type: "line",
      label: metric.label,
      unit: metric.unit,
      points: roundSeries(values, metric.decimals).map((y, x) => ({ x, y })),
      highlight,
      pattern,
    };

    if (variant === "next") {
      const action = nextActions[correct];
      const options = makeOptions(
        rng,
        action,
        Object.entries(nextActions).filter(([k]) => k !== correct).map(([, v]) => v),
        4
      );
      return {
        mode: "chart",
        chart,
        topic: `Временные ряды: ${correct}`,
        question: "Что проверить дальше?",
        options: options.options,
        correctIndex: options.correctIndex,
        explanation: `На графике: ${correct}. Следующий шаг: ${action}.`,
        trap: "Сначала проверь данные и контекст, потом делай вывод: паттерн — это ещё не причина.",
        optionNotes: options.options.map((o) =>
          o === action
            ? `Верно: «${o}».`
            : "Это действие относится к другому паттерну: сначала определи, что именно на графике."
        ),
      };
    }

    const question = rng.pick([
      "Что происходит на графике?",
      "Какой паттерн вы видите?",
      "Что показывает динамика?",
    ]);
    const options = makeOptions(rng, correct, CHART_LABELS, 6);
    return {
      mode: "chart",
      chart,
      topic: `Временные ряды: ${correct}`,
      question,
      options: options.options,
      correctIndex: options.correctIndex,
      explanation: explanations[pattern],
      trap: traps[pattern],
      optionNotes: options.options.map((o) =>
        o === correct
          ? `Верно: «${o}». ${explanations[pattern]}`
          : `«${o}» не подходит: ${whyNot[o] || "признаков этого паттерна нет"}.`
      ),
    };
  }

  function generateBarChart(rng) {
    const categories = ["Поиск", "Реклама", "Соцсети", "Email", "Прямые"];
    const values = [];
    for (let i = 0; i < categories.length; i++) {
      let v = rng.int(2, 18) * 100;
      while (values.includes(v)) v += 17;
      values.push(v);
    }
    const maxIndex = values.indexOf(Math.max(...values));
    const minIndex = values.indexOf(Math.min(...values));
    const order = values.map((v, i) => i).sort((a, b) => values[b] - values[a]);
    const secondIndex = order[1];
    const total = values.reduce((s, v) => s + v, 0);
    const top2Share = ((values[maxIndex] + values[secondIndex]) / total) * 100;
    const diff = values[maxIndex] - values[secondIndex];

    const variant = rng.pick(["max", "min", "share", "diff"]);
    let question;
    let correct;
    let distractors;
    let explanation;
    let trap;
    let highlightIndex = maxIndex;
    let optionCount = 5;

    if (variant === "min") {
      question = "Какой канал даёт меньше всего заказов?";
      correct = categories[minIndex];
      distractors = categories.filter((c) => c !== correct);
      explanation =
        `Меньше всего у «${correct}» — ${values[minIndex].toLocaleString("ru-RU")} шт. ` +
        `Но низкий объём не всегда проблема: канал может быть дешёвым и маржинальным.`;
      trap = "Меньше всего — не всегда плохо: сравни стоимость и маржу, а не только объём.";
      highlightIndex = minIndex;
    } else if (variant === "share") {
      correct = top2Share.toFixed(1).replace(".", ",") + "%";
      distractors = [
        (100 - top2Share).toFixed(1).replace(".", ",") + "%",
        (top2Share / 2).toFixed(1).replace(".", ",") + "%",
        ((values[maxIndex] / total) * 100).toFixed(1).replace(".", ",") + "%",
      ];
      question = "Какую долю дают два лидирующих канала?";
      explanation =
        `Лидеры: «${categories[maxIndex]}» (${values[maxIndex].toLocaleString("ru-RU")}) и ` +
        `«${categories[secondIndex]}» (${values[secondIndex].toLocaleString("ru-RU")}). ` +
        `Вместе ${(values[maxIndex] + values[secondIndex]).toLocaleString("ru-RU")} из ${total.toLocaleString("ru-RU")} = ${correct}.`;
      trap = "Доля считается от общего итога, а не от числа каналов и не от одного лидера.";
      optionCount = 4;
    } else if (variant === "diff") {
      correct = diff.toLocaleString("ru-RU");
      distractors = [
        (diff * 2).toLocaleString("ru-RU"),
        Math.round(diff / 2).toLocaleString("ru-RU"),
        values[maxIndex].toLocaleString("ru-RU"),
      ];
      question = "На сколько лидер больше второго канала?";
      explanation =
        `Лидер «${categories[maxIndex]}»: ${values[maxIndex].toLocaleString("ru-RU")}. ` +
        `Второй «${categories[secondIndex]}»: ${values[secondIndex].toLocaleString("ru-RU")}. ` +
        `Разница: ${correct}.`;
      trap = "Разница — это вычитание, а не процент и не сумма двух каналов.";
      optionCount = 4;
    } else {
      question = "Какой канал даёт больше всего заказов?";
      correct = categories[maxIndex];
      distractors = categories.filter((c) => c !== correct);
      explanation =
        `Больше всего заказов у канала «${correct}» — ${values[maxIndex].toLocaleString("ru-RU")} шт. ` +
        `Смотри не только на абсолют, но и на стоимость привлечения.`;
      trap = "Больше всего — не всегда лучший канал: сравни стоимость заказа и маржу.";
    }

    const options = makeOptions(rng, correct, distractors, optionCount);
    return {
      mode: "chart",
      chart: {
        type: "bar",
        label: "Заказы по каналам",
        unit: "шт.",
        categories,
        values,
        highlightIndex,
      },
      topic: "Столбцы",
      question,
      options: options.options,
      correctIndex: options.correctIndex,
      explanation,
      trap,
      optionNotes: options.options.map((o) =>
        o === correct
          ? `Верно: «${o}».`
          : "Этот вариант не соответствует расчёту: пересчитай по вопросу — максимум, минимум, доля или разница."
      ),
    };
  }

  function generateScatter(rng) {
    const scenarios = [
      { x: "Бюджет на рекламу", y: "Заказы", trend: "positive" },
      { x: "Опыт сотрудника", y: "Ошибки", trend: "negative" },
      { x: "Цена", y: "Спрос", trend: "negative" },
      { x: "Трафик", y: "Выручка", trend: "positive" },
      { x: "Расстояние", y: "Время доставки", trend: "positive" },
      { x: "Час дня", y: "Заказы", trend: "none" },
    ];
    const scenario = rng.pick(scenarios);
    const xLabel = scenario.x;
    const yLabel = scenario.y;
    const trend = scenario.trend;
    const points = [];
    for (let i = 0; i < 26; i++) {
      const x = rng.int(5, 95);
      let y;
      if (trend === "positive") y = 15 + x * 0.7 + rng.float(-14, 14);
      else if (trend === "negative") y = 90 - x * 0.7 + rng.float(-14, 14);
      else y = 50 + rng.float(-22, 22);
      points.push({ x, y: Math.max(3, Math.min(97, y)) });
    }
    const correct =
      trend === "positive"
        ? "Положительная связь: больше X — больше Y. Причинность не доказана."
        : trend === "negative"
          ? "Отрицательная связь: больше X — меньше Y. Причинность не доказана."
          : "Связи не видно: точки образуют облако.";
    const distractors =
      trend === "positive"
        ? ["Рост X вызывает рост Y", "Связи нет", "Связь отрицательная"]
        : trend === "negative"
          ? ["Рост X вызывает падение Y", "Связи нет", "Связь положительная"]
          : ["Связь положительная", "Связь отрицательная", "X вызывает Y"];
    if (rng.chance(0.35)) {
      const nextCorrect = "Проверить третий фактор и поставить эксперимент";
      const nextOptions = makeOptions(
        rng,
        nextCorrect,
        ["Считать, что X вызывает Y", "Удалить половину точек", "Сразу принять решение"],
        4
      );
      return {
        mode: "chart",
        chart: {
          type: "scatter",
          xLabel,
          yLabel,
          points,
          trend,
        },
        topic: "Корреляция",
        question: "Что сделать дальше?",
        options: nextOptions.options,
        correctIndex: nextOptions.correctIndex,
        explanation:
          `На графике видна ${trend === "positive" ? "положительная" : trend === "negative" ? "отрицательная" : "слабая"} связь. ` +
          `Следующий шаг — проверить третий фактор и поставить эксперимент, а не объявлять причину.`,
        trap: "Корреляция не даёт права на причинный вывод: нужен третий фактор или эксперимент.",
        optionNotes: nextOptions.options.map((o) =>
          o === nextCorrect ? `Верно: «${o}».` : "Это не проверка гипотезы, а попытка сразу сделать вывод."
        ),
      };
    }

    const options = makeOptions(rng, correct, distractors, 4);
    return {
      mode: "chart",
      chart: {
        type: "scatter",
        xLabel,
        yLabel,
        points,
        trend,
      },
      topic: "Корреляция",
      question: "Что можно утверждать по графику?",
      options: options.options,
      correctIndex: options.correctIndex,
      explanation:
        `Точки показывают ${trend === "positive" ? "положительную" : trend === "negative" ? "отрицательную" : "нулевую"} связь. ` +
        `Даже сильная корреляция не доказывает причинность: может быть третий фактор, обратная связь или совпадение. ` +
        `Проверяй гипотезу экспериментом или разбивкой по сегментам.`,
      trap: "Корреляция не равна причинности: X и Y могут зависеть от третьего фактора.",
      optionNotes: options.options.map((o) =>
        o === correct
          ? `Верно: «${o}».`
          : `«${o}» — неверная интерпретация: по точкам нельзя доказать причинность и направление связи.`
      ),
    };
  }

  function generateFunnel(rng) {
    const stages = ["Визиты", "Корзина", "Оформление", "Оплата"];
    const values = [rng.int(80, 150) * 100];
    for (let i = 1; i < stages.length; i++) {
      values.push(Math.max(40, Math.round(values[i - 1] * rng.float(0.22, 0.6))));
    }

    const drops = [];
    for (let i = 0; i < values.length - 1; i++) {
      drops.push({
        from: stages[i],
        to: stages[i + 1],
        abs: values[i] - values[i + 1],
        pct: (values[i + 1] / values[i]) * 100,
      });
    }
    const transition = (d) => `${d.from} → ${d.to}`;
    const maxIndex = drops.reduce((best, d, i) => (d.abs > drops[best].abs ? i : best), 0);
    const lowConvIndex = drops.reduce((best, d, i) => (d.pct < drops[best].pct ? i : best), 0);
    const overall = (values[values.length - 1] / values[0]) * 100;
    const totalLost = values[0] - values[values.length - 1];

    const variant = rng.pick(["dropAbs", "dropPct", "total", "lost"]);
    const chart = {
      type: "funnel",
      label: "Воронка",
      unit: "чел.",
      stages: stages.map((name, i) => ({ name, value: values[i] })),
      highlightIndex: variant === "dropPct" ? lowConvIndex : maxIndex,
    };

    let question;
    let correct;
    let distractors;
    let explanation;
    let trap;

    if (variant === "dropPct") {
      const d = drops[lowConvIndex];
      correct = transition(d);
      distractors = drops.filter((_, i) => i !== lowConvIndex).map(transition);
      question = rng.pick([
        "На каком переходе самая низкая конверсия?",
        "Где самый слабый переход по проценту?",
        "Какой шаг теряет большую долю своей базы?",
      ]);
      explanation =
        `Конверсии по шагам: ${drops.map((x) => `${transition(x)}: ${fmtPct(x.pct)}`).join("; ")}. ` +
        `Самая низкая — «${correct}» (${fmtPct(d.pct)}). ` +
        `Но самый большой абсолютный провал может быть на другом шаге: сравнивай и процент, и штуки.`;
      trap = "Низкий процент и большая абсолютная потеря — не одно и то же: процент считается от своей базы.";
    } else if (variant === "total") {
      correct = fmtPct(overall);
      distractors = [
        fmtPct(100 - overall),
        fmtPct(drops.reduce((s, d) => s + d.pct, 0) / drops.length),
        fmtPct(drops.reduce((s, d) => s + d.pct, 0)),
      ];
      question = rng.pick([
        "Какая сквозная конверсия из визита в оплату?",
        "Какая доля визитов доходит до оплаты?",
        "Сколько процентов входа превращается в покупку?",
      ]);
      explanation =
        `Сквозная конверсия = оплата / визиты = ${values[values.length - 1].toLocaleString("ru-RU")} / ` +
        `${values[0].toLocaleString("ru-RU")} = ${correct}. ` +
        `Это произведение конверсий шагов, а не сумма и не среднее.`;
      trap = "Сквозная конверсия перемножается по шагам, а не складывается и не усредняется.";
    } else if (variant === "lost") {
      correct = totalLost.toLocaleString("ru-RU") + " чел.";
      distractors = [
        Math.round(totalLost / 2).toLocaleString("ru-RU") + " чел.",
        values[values.length - 1].toLocaleString("ru-RU") + " чел.",
        Math.round(values[0] * (1 - overall / 100) * 1.5).toLocaleString("ru-RU") + " чел.",
      ];
      question = rng.pick([
        "Сколько человек теряется по всей воронке?",
        "Сколько входа не доходит до оплаты?",
        "Какая общая убыль людей от визита до покупки?",
      ]);
      explanation =
        `Старт: ${values[0].toLocaleString("ru-RU")} чел., финал: ${values[values.length - 1].toLocaleString("ru-RU")} чел. ` +
        `Потери за всю воронку: ${values[0].toLocaleString("ru-RU")} − ${values[values.length - 1].toLocaleString("ru-RU")} = ${correct}. ` +
        `Не складывай промежуточные потери дважды: это одна и та же убывающая база.`;
      trap = "Сумма промежуточных потерь с двойным счётом даст больше, чем реально потеряно людей.";
    } else {
      const d = drops[maxIndex];
      correct = d.from;
      distractors = stages.filter((s) => s !== d.from && s !== stages[stages.length - 1]);
      question = rng.pick([
        "На каком этапе самая большая потеря в абсолюте?",
        "Где теряется больше всего людей в штуках?",
        "Какой шаг забирает самую большую аудиторию?",
      ]);
      explanation =
        `Потери по шагам: ${drops.map((x) => `${transition(x)}: −${x.abs.toLocaleString("ru-RU")}`).join("; ")}. ` +
        `Самая большая — на этапе «${d.from}» (−${d.abs.toLocaleString("ru-RU")} чел.). ` +
        `Конверсии: ${drops.map((x) => fmtPct(x.pct)).join("; ")}. Считай и абсолютные потери, не только проценты.`;
      trap = "Маленький процент от большой базы может быть больше большого процента от маленькой: считай абсолют.";
    }

    const options = makeOptions(rng, correct, distractors, 4);
    return {
      mode: "chart",
      chart,
      topic: "Воронка",
      question,
      options: options.options,
      correctIndex: options.correctIndex,
      explanation,
      trap,
      optionNotes: options.options.map((o) => {
        if (o === correct) return `Верно: «${o}».`;
        if (variant === "dropPct") return `«${o}» — не самая низкая конверсия: процент считается от базы своего шага.`;
        if (variant === "total") return `«${o}» — не сквозная конверсия: перемножь конверсии шагов, а не складывай.`;
        if (variant === "lost") return `«${o}» — не все потери: вычти финал из старта, не суммируй промежуточные.`;
        return `«${o}» — не самый большой абсолютный провал: считай разницу между шагами, а не только процент.`;
      }),
    };
  }

  function generateWaterfall(rng) {
    const start = rng.int(800, 1400) * 1000;
    const factors = [
      { name: "Новые клиенты", value: rng.int(80, 250) * 1000 },
      { name: "Рост цены", value: rng.int(30, 120) * 1000 },
      { name: "Отток", value: -rng.int(60, 180) * 1000 },
      { name: "Скидки", value: -rng.int(30, 110) * 1000 },
      { name: "Микс", value: rng.int(-40, 90) * 1000 },
    ];
    const end = start + factors.reduce((s, f) => s + f.value, 0);
    const net = end - start;
    const rub = (v) => Math.round(v).toLocaleString("ru-RU") + " ₽";
    const signed = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + rub(Math.abs(v));
    const biggest = factors.reduce((a, b) => (Math.abs(b.value) > Math.abs(a.value) ? b : a));
    const biggestPositive = factors.filter((f) => f.value > 0).reduce((a, b) => (b.value > a.value ? b : a));
    const biggestNegative = factors.filter((f) => f.value < 0).reduce((a, b) => (b.value < a.value ? b : a));
    const factorNames = factors.map((f) => f.name);

    const variant = rng.pick(["module", "net", "positive", "negative", "end"]);
    let question;
    let correct;
    let distractors;
    let explanation;
    let trap;
    let optionCount = 5;

    if (variant === "net") {
      correct = signed(net);
      distractors = [rub(end), rub(start), signed(biggest.value), rub(start + factors.reduce((s, f) => s + Math.abs(f.value), 0))];
      question = rng.pick([
        "На сколько изменилась выручка за период?",
        "Какое чистое изменение дал мост?",
        "Сколько выручки добавили все факторы вместе?",
      ]);
      explanation =
        `Старт ${rub(start)}, финал ${rub(end)}. ` +
        `Чистое изменение = финал − старт = ${signed(net)}. ` +
        `Не путай сумму модулей факторов с чистым итогом: плюсы и минусы частично гасят друг друга.`;
      trap = "Чистое изменение — это финал минус старт, а не сумма абсолютных вкладов факторов.";
      optionCount = 4;
    } else if (variant === "positive") {
      correct = biggestPositive.name;
      distractors = factorNames.filter((n) => n !== correct);
      question = rng.pick([
        "Какой фактор дал самый большой прирост?",
        "Что сильнее всего тянуло выручку вверх?",
        "Где самый большой положительный вклад?",
      ]);
      explanation =
        `Положительные факторы: ${factors.filter((f) => f.value > 0).map((f) => `${f.name} ${signed(f.value)}`).join(", ")}. ` +
        `Самый большой прирост — «${correct}» (${signed(biggestPositive.value)}).`;
      trap = "Прирост — только положительный вклад. Самый большой по модулю фактор может быть отрицательным.";
      optionCount = 4;
    } else if (variant === "negative") {
      correct = biggestNegative.name;
      distractors = factorNames.filter((n) => n !== correct);
      question = rng.pick([
        "Какой фактор сильнее всего снизил выручку?",
        "Где самый большой отрицательный вклад?",
        "Что больше всего тянуло результат вниз?",
      ]);
      explanation =
        `Отрицательные факторы: ${factors.filter((f) => f.value < 0).map((f) => `${f.name} ${signed(f.value)}`).join(", ")}. ` +
        `Самое большое снижение — «${correct}» (${signed(biggestNegative.value)}).`;
      trap = "Снижение — только отрицательный вклад. Не путай его с самым большим фактором по модулю.";
      optionCount = 4;
    } else if (variant === "end") {
      correct = rub(end);
      distractors = [rub(start), rub(start + Math.abs(net)), rub(end + Math.abs(net))];
      question = rng.pick([
        "Какая выручка получилась в конце периода?",
        "Чему равен итог моста?",
        "Какой финальный уровень выручки?",
      ]);
      explanation =
        `Итог = старт + сумма всех вкладов = ${rub(start)} ${factors.map((f) => signed(f.value)).join(" ")} = ${rub(end)}.`;
      trap = "Итог — это старт плюс все вклады с их знаками, а не старт плюс сумма модулей.";
      optionCount = 4;
    } else {
      correct = biggest.name;
      distractors = factorNames.filter((n) => n !== correct);
      question = rng.pick([
        "Какой фактор сильнее всего повлиял на выручку по модулю?",
        "У какого фактора самый большой вклад независимо от знака?",
        "Что дало наибольшее движение выручки?",
      ]);
      explanation =
        `Старт: ${rub(start)}. ` +
        factors.map((f) => `${f.name}: ${signed(f.value)}`).join("; ") +
        `. Финал: ${rub(end)}, изменение ${signed(net)}. ` +
        `Самый большой вклад по модулю — «${biggest.name}» (${signed(biggest.value)}).`;
      trap = "В водопаде важен знак и база: фактор может быть большим по модулю, но тянуть вниз, а не вверх.";
    }

    const options = makeOptions(rng, correct, distractors, optionCount);
    return {
      mode: "chart",
      chart: {
        type: "waterfall",
        label: "Мост выручки",
        unit: "₽",
        start,
        factors,
        end,
      },
      topic: "Waterfall",
      question,
      options: options.options,
      correctIndex: options.correctIndex,
      explanation,
      trap,
      optionNotes: options.options.map((o) => {
        if (o === correct) return `Верно: «${o}».`;
        if (variant === "net") return `«${o}» — не чистое изменение: вычти старт из финала, не суммируй модули.`;
        if (variant === "positive") return `«${o}» — не самый большой положительный вклад: смотри только факторы со знаком «+».`;
        if (variant === "negative") return `«${o}» — не самое большое снижение: смотри только факторы со знаком «−».`;
        if (variant === "end") return `«${o}» — не итог моста: сложи старт со всеми вкладами с их знаками.`;
        return `«${o}» — не самый большой вклад по модулю: смотри абсолютное значение и знак фактора.`;
      }),
    };
  }

  function generateChart(rng) {
    const kind = rng.pick(["line", "line", "line", "bar", "scatter", "funnel", "waterfall"]);
    if (kind === "bar") return generateBarChart(rng);
    if (kind === "scatter") return generateScatter(rng);
    if (kind === "funnel") return generateFunnel(rng);
    if (kind === "waterfall") return generateWaterfall(rng);
    return generateLineChart(rng);
  }

  function fmtNum(v, unit) {
    return Math.round(v).toLocaleString("ru-RU") + (unit ? " " + unit : "");
  }

  function metricCalc(rng) {
    const kind = rng.pick(["revenue", "margin", "errors", "cpl", "churn", "ltv", "conversion", "roas"]);
    let question;
    let correct;
    let distractors;
    let explanation;

    if (kind === "revenue") {
      const traffic = rng.int(5, 50) * 1000;
      const conv = rng.int(1, 8);
      const check = rng.int(5, 50) * 100;
      const revenue = traffic * (conv / 100) * check;
      question = `Трафик ${traffic.toLocaleString("ru-RU")}, конверсия ${conv}%, средний чек ${check.toLocaleString("ru-RU")} ₽. Какая выручка?`;
      correct = fmtNum(revenue, "₽");
      distractors = [
        fmtNum(traffic * check, "₽"),
        fmtNum(traffic * (conv / 100), "₽"),
        fmtNum(traffic * check * conv, "₽"),
      ];
      explanation = `Выручка = трафик × конверсия × средний чек = ${traffic.toLocaleString("ru-RU")} × ${conv}% × ${check.toLocaleString("ru-RU")} = ${fmtNum(revenue, "₽")}.`;
    } else if (kind === "margin") {
      const revenue = rng.int(10, 100) * 10000;
      const margin = rng.int(15, 45);
      const gross = revenue * (margin / 100);
      question = `Выручка ${revenue.toLocaleString("ru-RU")} ₽, маржинальность ${margin}%. Какая маржа в деньгах?`;
      correct = fmtNum(gross, "₽");
      distractors = [
        fmtNum(revenue - gross, "₽"),
        fmtNum(revenue * margin, "₽"),
        fmtNum(gross / 2, "₽"),
      ];
      explanation = `Маржа = выручка × маржинальность = ${revenue.toLocaleString("ru-RU")} × ${margin}% = ${fmtNum(gross, "₽")}.`;
    } else if (kind === "errors") {
      const lines = rng.int(10, 100) * 1000;
      const errorPct = rng.int(1, 5);
      const errors = lines * (errorPct / 100);
      question = `${lines.toLocaleString("ru-RU")} строк, доля ошибок ${errorPct}%. Сколько ошибок?`;
      correct = fmtNum(errors, "шт.");
      distractors = [
        fmtNum(lines * errorPct, "шт."),
        fmtNum(lines / errorPct, "шт."),
        fmtNum(errors * 2, "шт."),
      ];
      explanation = `Ошибки = строки × доля ошибок = ${lines.toLocaleString("ru-RU")} × ${errorPct}% = ${fmtNum(errors, "шт.")}.`;
    } else if (kind === "cpl") {
      const budget = rng.int(50, 500) * 1000;
      const leads = rng.int(100, 2000);
      const cpl = budget / leads;
      question = `Бюджет ${budget.toLocaleString("ru-RU")} ₽, лидов ${leads.toLocaleString("ru-RU")}. Какая стоимость лида?`;
      correct = fmtNum(cpl, "₽");
      distractors = [
        fmtNum(leads / budget, "₽"),
        fmtNum(budget / (leads * 2), "₽"),
        fmtNum(budget, "₽"),
      ];
      explanation = `Стоимость лида = бюджет / лиды = ${budget.toLocaleString("ru-RU")} / ${leads.toLocaleString("ru-RU")} = ${fmtNum(cpl, "₽")}.`;
    } else if (kind === "churn") {
      const customers = rng.int(1, 10) * 1000;
      const churn = rng.int(2, 10);
      const lost = customers * (churn / 100);
      question = `${customers.toLocaleString("ru-RU")} клиентов, churn ${churn}%. Сколько ушло?`;
      correct = fmtNum(lost, "клиентов");
      distractors = [
        fmtNum(customers - lost, "клиентов"),
        fmtNum(customers * churn, "клиентов"),
        fmtNum(lost * 2, "клиентов"),
      ];
      explanation = `Ушедшие = клиенты × churn = ${customers.toLocaleString("ru-RU")} × ${churn}% = ${fmtNum(lost, "клиентов")}.`;
    } else if (kind === "conversion") {
      const visits = rng.int(10, 80) * 1000;
      const orders = Math.max(10, Math.round(visits * rng.float(0.01, 0.08)));
      const conv = (orders / visits) * 100;
      question = rng.pick([
        `Визитов ${visits.toLocaleString("ru-RU")}, заказов ${orders.toLocaleString("ru-RU")}. Какая конверсия?`,
        `Из ${visits.toLocaleString("ru-RU")} визитов ${orders.toLocaleString("ru-RU")} стали заказами. Какой процент конверсии?`,
      ]);
      correct = fmtPct(conv);
      distractors = [
        fmtPct((visits / orders) * 100),
        fmtPct(conv * 2),
        fmtPct(100 - conv),
      ];
      explanation = `Конверсия = заказы / визиты × 100 = ${orders.toLocaleString("ru-RU")} / ${visits.toLocaleString("ru-RU")} = ${correct}.`;
    } else if (kind === "roas") {
      const spend = rng.int(10, 100) * 1000;
      const revenue = Math.round(spend * rng.float(1.5, 6));
      const roas = revenue / spend;
      question = rng.pick([
        `Расход на рекламу ${spend.toLocaleString("ru-RU")} ₽, выручка ${revenue.toLocaleString("ru-RU")} ₽. Какой ROAS?`,
        `На рекламу потратили ${spend.toLocaleString("ru-RU")} ₽ и получили ${revenue.toLocaleString("ru-RU")} ₽ выручки. Сколько рублей на рубль?`,
      ]);
      correct = roas.toFixed(1).replace(".", ",") + "×";
      distractors = [
        ((revenue - spend) / spend).toFixed(1).replace(".", ",") + "×",
        (spend / revenue).toFixed(2).replace(".", ",") + "×",
        (roas * 2).toFixed(1).replace(".", ",") + "×",
      ];
      explanation = `ROAS = выручка / расход = ${revenue.toLocaleString("ru-RU")} / ${spend.toLocaleString("ru-RU")} = ${correct}. Это выручка на рубль рекламы, а не прибыль.`;
    } else {
      const arpu = rng.int(200, 2000);
      const months = rng.int(6, 24);
      const ltv = arpu * months;
      question = rng.pick([
        `ARPU ${arpu.toLocaleString("ru-RU")} ₽/мес, средний срок жизни ${months} мес. Какая LTV?`,
        `Клиент приносит ${arpu.toLocaleString("ru-RU")} ₽/мес и живёт ${months} мес. Какая пожизненная ценность?`,
      ]);
      correct = fmtNum(ltv, "₽");
      distractors = [
        fmtNum(arpu / months, "₽"),
        fmtNum(arpu + months, "₽"),
        fmtNum(ltv / 2, "₽"),
      ];
      explanation = `LTV = ARPU × срок жизни = ${arpu.toLocaleString("ru-RU")} × ${months} = ${fmtNum(ltv, "₽")}.`;
    }

    const options = makeOptions(rng, correct, distractors, 4);
    return {
      mode: "metrics",
      topic: "Метрики: расчёты",
      question,
      options: options.options,
      correctIndex: options.correctIndex,
      explanation,
      trap: "Частая ошибка — забыть разделить процент на 100 или перепутать умножение с делением.",
      optionNotes: options.options.map((o) =>
        o === correct
          ? `Верно: «${o}».`
          : `«${o}» — неверный расчёт: проверь формулу, единицы и деление процентов на 100.`
      ),
    };
  }

  function metricCausal(rng) {
    const kind = rng.pick(["traffic_conv", "check_count", "price_demand", "conv_traffic", "both_up", "cpo"]);
    const a = rng.int(5, 20);
    const b = rng.int(5, 15);
    let change;
    let text;
    let explanation;

    if (kind === "traffic_conv") {
      change = ((1 + a / 100) * (1 - b / 100) - 1) * 100;
      text = `Трафик +${a}%, конверсия −${b}%`;
      explanation = `Выручка = трафик × конверсия. (1 + ${a}%) × (1 − ${b}%) = ${(1 + a / 100).toFixed(2)} × ${(1 - b / 100).toFixed(2)} = ${(1 + change / 100).toFixed(3)}. Итог: ${change.toFixed(1)}%.`;
    } else if (kind === "check_count") {
      change = ((1 + a / 100) * (1 - b / 100) - 1) * 100;
      text = `Средний чек +${a}%, число чеков −${b}%`;
      explanation = `Выручка = средний чек × чеки. (1 + ${a}%) × (1 − ${b}%) = ${(1 + change / 100).toFixed(3)}. Итог: ${change.toFixed(1)}%.`;
    } else if (kind === "price_demand") {
      change = ((1 + a / 100) * (1 - b / 100) - 1) * 100;
      text = `Цена +${a}%, спрос −${b}%`;
      explanation = `Выручка = цена × спрос. (1 + ${a}%) × (1 − ${b}%) = ${(1 + change / 100).toFixed(3)}. Итог: ${change.toFixed(1)}%. Смотри ещё на маржу: цена растёт, а объём падает.`;
    } else if (kind === "both_up") {
      change = ((1 + a / 100) * (1 + b / 100) - 1) * 100;
      text = `Трафик +${a}%, конверсия +${b}%`;
      explanation = `Выручка = трафик × конверсия. (1 + ${a}%) × (1 + ${b}%) = ${(1 + change / 100).toFixed(3)}. Итог: ${change.toFixed(1)}%. Сложение дало бы ${a + b}% — это ловушка.`;
    } else if (kind === "cpo") {
      change = ((1 + a / 100) / (1 - b / 100) - 1) * 100;
      text = `Цена клика +${a}%, конверсия −${b}%`;
      explanation = `Стоимость заказа = цена клика / конверсия. (1 + ${a}%) / (1 − ${b}%) = ${(1 + change / 100).toFixed(3)}. Итог: ${change.toFixed(1)}%. Рост стоимости заказа сильнее, чем кажется по разнице процентов.`;
    } else {
      change = ((1 + a / 100) * (1 - b / 100) - 1) * 100;
      text = `Конверсия +${a}%, трафик −${b}%`;
      explanation = `Выручка = трафик × конверсия. (1 − ${b}%) × (1 + ${a}%) = ${(1 + change / 100).toFixed(3)}. Итог: ${change.toFixed(1)}%.`;
    }

    const correct = `${change.toFixed(1).replace(".", ",")}%`;
    const distractors = [
      `${(a - b).toFixed(1).replace(".", ",")}%`,
      `${a.toFixed(1).replace(".", ",")}%`,
      `${(-b).toFixed(1).replace(".", ",")}%`,
      `${(a + b).toFixed(1).replace(".", ",")}%`,
    ];
    const options = makeOptions(rng, correct, distractors, 4);
    return {
      mode: "metrics",
      topic: "Метрики: что если",
      question: rng.pick([
        `${text}. Что произойдёт с выручкой при прочих равных?`,
        `${text}. На сколько изменится результат?`,
        `${text}. Как это повлияет на выручку?`,
      ]),
      options: options.options,
      correctIndex: options.correctIndex,
      explanation,
      trap: "Проценты перемножаются: (1 + a) × (1 + b), а не складываются. Сначала переведи проценты в множители.",
      optionNotes: options.options.map((o) => {
        if (o === correct) return `Верно: «${o}».`;
        if (o === distractors[0]) return `«${o}» — это разность процентов: так считать нельзя, множители перемножаются.`;
        if (o === distractors[3]) return `«${o}» — это сумма процентов: проценты не складываются, они перемножаются.`;
        if (o === distractors[1]) return `«${o}» — учтён только один фактор, а изменились оба.`;
        return `«${o}» — учтён только один фактор, а изменились оба.`;
      }),
    };
  }

  function generateMetric(rng) {
    const metric = rng.pick(metrics);
    let type = rng.pick(["definition", "formula", "counter", "unit", "calc", "calc", "causal"]);
    if (type === "unit") {
      const units = [...new Set(metrics.map((m) => m.unit))];
      if (units.length < 4) type = "definition";
    }
    if (type === "calc") return metricCalc(rng);
    if (type === "causal") return metricCausal(rng);

    if (type === "definition") {
      const options = makeOptions(
        rng,
        metric.definition,
        metrics.map((m) => m.definition),
        4
      );
      return {
        mode: "metrics",
        topic: "Метрики: определения",
        question: rng.pick([
          `Что показывает «${metric.name}»?`,
          `Что измеряет метрика «${metric.name}»?`,
          `Какой смысл у метрики «${metric.name}»?`,
        ]),
        options: options.options,
        correctIndex: options.correctIndex,
        explanation: `«${metric.name}» — ${metric.definition}. Формула: ${metric.formula}. Контрметрика: ${metric.counter}.`,
        trap: "Это может быть определение другой метрики. Проверь, что именно измеряет метрика, а не как она называется.",
        optionNotes: options.options.map((o) =>
          o === metric.definition
            ? `Верно: «${o}».`
            : `«${o}» — это определение другой метрики: названия похожи, а смысл разный.`
        ),
      };
    }

    if (type === "formula") {
      const options = makeOptions(
        rng,
        metric.formula,
        metrics.map((m) => m.formula),
        4
      );
      return {
        mode: "metrics",
        topic: "Метрики: формулы",
        question: rng.pick([
          `Какая формула у метрики «${metric.name}»?`,
          `Как считается «${metric.name}»?`,
          `По какой формуле рассчитывают «${metric.name}»?`,
        ]),
        options: options.options,
        correctIndex: options.correctIndex,
        explanation: `«${metric.name}» — ${metric.definition}. Формула: ${metric.formula}.`,
        trap: "Формулы часто путают числитель и знаменатель: проверь, что на что делим.",
        optionNotes: options.options.map((o) =>
          o === metric.formula
            ? `Верно: «${o}».`
            : `«${o}» — это формула другой метрики: сравни числитель и знаменатель.`
        ),
      };
    }

    if (type === "unit") {
      const options = makeOptions(
        rng,
        metric.unit,
        metrics.map((m) => m.unit),
        4
      );
      return {
        mode: "metrics",
        topic: "Метрики: единицы",
        question: rng.pick([
          `В чём измеряется «${metric.name}»?`,
          `Какая единица измерения у «${metric.name}»?`,
          `В каких единицах считать «${metric.name}»?`,
        ]),
        options: options.options,
        correctIndex: options.correctIndex,
        explanation: `«${metric.name}» измеряется в «${metric.unit}». ${metric.definition}.`,
        trap: "Единица должна соответствовать смыслу: деньги, проценты, штуки или время. Не путай сумму и долю.",
        optionNotes: options.options.map((o) =>
          o === metric.unit
            ? `Верно: «${o}».`
            : `«${o}» — единица другой метрики: проверь, что именно измеряет «${metric.name}».`
        ),
      };
    }

    let pair = counterPairs.find((p) => p[0] === metric.name);
    let correct = metric.counter;
    if (pair) correct = pair[1];
    const pool = [
      ...counterPairs.map((p) => p[1]),
      ...metrics.map((m) => m.name),
    ];
    const options = makeOptions(rng, correct, pool, 4);
    return {
      mode: "metrics",
      topic: "Метрики: контрметрики",
      question: rng.pick([
        `Какая контрметрика нужна к «${metric.name}»?`,
        `Что добавить в пару к «${metric.name}», чтобы не ухудшить систему?`,
        `Какая метрика поймает побочный эффект «${metric.name}»?`,
      ]),
      options: options.options,
      correctIndex: options.correctIndex,
      explanation: `К «${metric.name}» добавляют контрметрику «${correct}»: метрика тянет в одну сторону, контрметрика ловит ухудшение.`,
      trap: "Контрметрика не обязана быть противоположной по смыслу: она ловит побочный эффект, который метрика не видит.",
      optionNotes: options.options.map((o) =>
        o === correct
          ? `Верно: «${o}».`
          : `«${o}» — либо сама метрика, либо не ловит побочный эффект «${metric.name}».`
      ),
    };
  }

  function makeCase(rng, caseData) {
    const options = makeOptions(rng, caseData.correct, caseData.distractors, 4);
    return {
      mode: "cases",
      topic: caseData.topic || caseData.title,
      title: caseData.title,
      given: caseData.given,
      scenario: caseData.scenario || "",
      question: caseData.question,
      options: options.options,
      correctIndex: options.correctIndex,
      explanation: caseData.explanation,
      trap: caseData.trap || "Проверь единицы, проценты и период: большинство ошибок — в них.",
      optionNotes: options.options.map((o) => {
        if (o === caseData.correct) return `Верно: «${o}».`;
        if (caseData.wrongHints && caseData.wrongHints[o]) return `«${o}»: ${caseData.wrongHints[o]}`;
        return `«${o}» — не совпадает с расчётом: проверь единицы, период и базу.`;
      }),
    };
  }

  function caseWarehouse(rng) {
    const lines = rng.int(80, 150) * 100;
    const hours = rng.int(16, 24);
    const rate = rng.int(10, 16);
    const errorPct = rng.int(1, 4);
    const costError = rng.int(2, 5);

    const labor = hours * 22 * rate;
    const errors = Math.round(lines * 22 * (errorPct / 100));
    const errorCost = errors * costError;
    const ratio = errorCost / labor;

    const errorsWin = errorCost >= labor;
    const variant = rng.pick(["compare", "labor", "errors", "errorCost"]);
    const given = [
      `${lines.toLocaleString("ru-RU")} строк в день`,
      `22 рабочих дня в месяц`,
      `${hours} человеко-часов в день`,
      `ставка ${rate} BYN/час`,
      `${errorPct}% ошибок`,
      `${costError} BYN — стоимость исправления одной ошибки`,
    ];

    let question;
    let correct;
    let distractors;
    let explanation;
    let trap;
    let wrongHints;

    if (variant === "labor") {
      question = rng.pick([
        "Сколько стоит труд за месяц?",
        "Какие месячные затраты на человеко-часы?",
      ]);
      correct = fmtMoney(labor);
      distractors = [fmtMoney(errorCost), fmtMoney(labor / 2), fmtMoney(labor * 2)];
      explanation =
        `Труд = человеко-часы × рабочие дни × ставка = ${hours} × 22 × ${rate} = ${fmtMoney(labor)}. ` +
        `Ошибки — отдельная статья: ${fmtMoney(errorCost)}.`;
      trap = "Труд считается от человеко-часов и ставки, а не от количества строк.";
      wrongHints = {
        [fmtMoney(errorCost)]: "это стоимость ошибок, а не труда.",
        [fmtMoney(labor / 2)]: "не дели человеко-часы пополам: ставка применяется ко всем часам.",
        [fmtMoney(labor * 2)]: "не удваивай часы: в условии уже дан месячный режим.",
      };
    } else if (variant === "errors") {
      question = rng.pick([
        "Сколько ошибок набегает за месяц?",
        "Какое количество ошибок в месяц?",
      ]);
      correct = errors.toLocaleString("ru-RU") + " шт.";
      distractors = [
        Math.round(errors * 2).toLocaleString("ru-RU") + " шт.",
        Math.round(errors / 2).toLocaleString("ru-RU") + " шт.",
        lines.toLocaleString("ru-RU") + " шт.",
      ];
      explanation =
        `Ошибки = строки в день × рабочие дни × доля ошибок = ` +
        `${lines.toLocaleString("ru-RU")} × 22 × ${errorPct}% = ${errors.toLocaleString("ru-RU")} шт.`;
      trap = "Доля ошибок применяется к месячному объёму строк, а не к дневному и не к часам.";
      wrongHints = {
        [Math.round(errors * 2).toLocaleString("ru-RU") + " шт."]: "не удваивай: доля уже задана в условии.",
        [Math.round(errors / 2).toLocaleString("ru-RU") + " шт."]: "не дели пополам: умножай объём на долю.",
        [lines.toLocaleString("ru-RU") + " шт."]: "это строки за один день, а не ошибки за месяц.",
      };
    } else if (variant === "errorCost") {
      question = rng.pick([
        "Сколько стоит исправление ошибок за месяц?",
        "Какие месячные потери от ошибок в деньгах?",
      ]);
      correct = fmtMoney(errorCost);
      distractors = [fmtMoney(labor), fmtMoney(errorCost / 2), fmtMoney(errors * costError * 2)];
      explanation =
        `Ошибок за месяц: ${lines.toLocaleString("ru-RU")} × 22 × ${errorPct}% = ${errors.toLocaleString("ru-RU")} шт. ` +
        `Стоимость: ${errors.toLocaleString("ru-RU")} × ${costError} = ${fmtMoney(errorCost)}.`;
      trap = "Сначала найди количество ошибок за месяц, потом умножай на стоимость одной ошибки.";
      wrongHints = {
        [fmtMoney(labor)]: "это стоимость труда, а не ошибок.",
        [fmtMoney(errorCost / 2)]: "не дели пополам: ошибки уже посчитаны за месяц.",
        [fmtMoney(errors * costError * 2)]: "не удваивай: стоимость одной ошибки уже дана.",
      };
    } else {
      question = rng.pick([
        "Что дороже за месяц и во сколько раз?",
        "Какая статья затрат больше и во сколько раз?",
      ]);
      correct = errorsWin
        ? `Ошибки: ${fmtMoney(errorCost)}, в ${ratio.toFixed(1)}× дороже труда`
        : `Труд: ${fmtMoney(labor)}, в ${(labor / errorCost).toFixed(1)}× дороже ошибок`;
      distractors = errorsWin
        ? [
            `Труд: ${fmtMoney(labor)}, в ${(labor / errorCost).toFixed(1)}× дороже ошибок`,
            `Одинаково: обе статьи ${fmtMoney(labor)}`,
            `Ошибки: ${fmtMoney(errorCost)}, но это меньше труда`,
          ]
        : [
            `Ошибки: ${fmtMoney(errorCost)}, в ${ratio.toFixed(1)}× дороже труда`,
            `Одинаково: обе статьи ${fmtMoney(errorCost)}`,
            `Труд: ${fmtMoney(labor)}, но это меньше ошибок`,
          ];
      explanation =
        `Труд: ${hours} × 22 × ${rate} = ${fmtMoney(labor)}. ` +
        `Ошибки: ${lines.toLocaleString("ru-RU")} × 22 × ${errorPct}% = ${errors.toLocaleString("ru-RU")} шт.; ` +
        `исправление: ${errors.toLocaleString("ru-RU")} × ${costError} = ${fmtMoney(errorCost)}. ` +
        `Отношение: ${ratio.toFixed(1)}×. Вывод: сначала качество, потом скорость.`;
      trap = "Частая ошибка — сравнить часовую ставку с ценой ошибки без месячного объёма и количества ошибок.";
    }

    return makeCase(rng, {
      title: "Склад: экономика приёмки",
      topic: "Склад",
      given,
      question,
      correct,
      distractors,
      explanation,
      trap,
      wrongHints,
    });
  }

  function caseSeason(rng) {
    const lines = rng.int(80, 150) * 100;
    const hours = rng.int(16, 24);
    const volumeGrowth = 40;
    const staffGrowth = 10;
    const baseProd = lines / hours;
    const newLines = Math.round(lines * 1.4);
    const newHours = hours * 1.1;
    const newProd = newLines / newHours;
    const change = (newProd / baseProd - 1) * 100;
    const loadRatio = 1.4 / 1.1;
    const variant = rng.pick(["productivity", "volume", "people", "load"]);
    const given = [
      `база: ${lines.toLocaleString("ru-RU")} строк в день`,
      `${hours} человеко-часов в день`,
      `объём вырос на ${volumeGrowth}%`,
      `людей добавили на ${staffGrowth}%`,
    ];

    let question;
    let correct;
    let distractors;
    let explanation;
    let trap;
    let wrongHints;

    if (variant === "volume") {
      question = rng.pick([
        "Сколько строк в день станет при росте объёма на 40%?",
        "Каким будет новый дневной объём?",
      ]);
      correct = newLines.toLocaleString("ru-RU") + " строк/день";
      distractors = [
        Math.round(lines * 1.1).toLocaleString("ru-RU") + " строк/день",
        lines.toLocaleString("ru-RU") + " строк/день",
        Math.round(lines * 1.5).toLocaleString("ru-RU") + " строк/день",
      ];
      explanation = `Новый объём = ${lines.toLocaleString("ru-RU")} × 1,4 = ${correct}. Люди выросли только на 10%, объём — на 40%.`;
      trap = "Рост на 40% — это умножение на 1,4, а не прибавление 40 строк.";
      wrongHints = {
        [Math.round(lines * 1.1).toLocaleString("ru-RU") + " строк/день"]: "это рост на 10% — как у людей, а не объёма.",
        [lines.toLocaleString("ru-RU") + " строк/день"]: "это база, объём уже вырос.",
        [Math.round(lines * 1.5).toLocaleString("ru-RU") + " строк/день"]: "1,5 — это +50%, а не +40%.",
      };
    } else if (variant === "people") {
      question = rng.pick([
        "Сколько человеко-часов станет при росте людей на 10%?",
        "Каким будет новый фонд человеко-часов?",
      ]);
      correct = newHours.toFixed(1).replace(".", ",") + " чел.-час";
      distractors = [
        (hours * 1.4).toFixed(1).replace(".", ",") + " чел.-час",
        hours.toFixed(1).replace(".", ",") + " чел.-час",
        (hours + 10).toFixed(1).replace(".", ",") + " чел.-час",
      ];
      explanation = `Новые люди = ${hours} × 1,1 = ${correct}. Объём при этом вырос на 40%.`;
      trap = "Рост на 10% — умножение на 1,1, а не прибавление 10 человеко-часов.";
      wrongHints = {
        [(hours * 1.4).toFixed(1).replace(".", ",") + " чел.-час"]: "это рост на 40% — как у объёма, а не у людей.",
        [hours.toFixed(1).replace(".", ",") + " чел.-час"]: "это база, люди уже выросли.",
        [(hours + 10).toFixed(1).replace(".", ",") + " чел.-час"]: "10% — это доля, а не 10 часов.",
      };
    } else if (variant === "load") {
      question = rng.pick([
        "Во сколько раз вырастет нагрузка на одного человека?",
        "Как изменится объём работы на человека?",
      ]);
      correct = loadRatio.toFixed(2).replace(".", ",") + "×";
      distractors = ["1,10×", "1,40×", "0,79×"];
      explanation =
        `Нагрузка = объём / люди. Рост: 1,4 / 1,1 = ${correct}. ` +
        `То есть на человека приходится на ${Math.round((loadRatio - 1) * 100)}% больше работы.`;
      trap = "Нельзя вычитать 10% из 40%: нагрузка — это отношение множителей 1,4 / 1,1.";
      wrongHints = {
        "1,10×": "это рост только людей.",
        "1,40×": "это рост только объёма.",
        "0,79×": "это обратное отношение, люди / объём.",
      };
    } else {
      question = rng.pick([
        "На сколько изменится производительность (строк/чел.-час)?",
        "Как изменится выработка на человеко-час?",
      ]);
      correct = `${change >= 0 ? "+" : "−"}${Math.abs(change).toFixed(0)}%`;
      distractors = ["+40%", "+10%", "0%", `−${Math.abs(change).toFixed(0)}%`];
      explanation =
        `База: ${lines} / ${hours} = ${baseProd.toFixed(1)} строк/чел.-час. ` +
        `Новый объём: ${newLines} строк; новые люди: ${newHours.toFixed(1)} ч. ` +
        `Новая производительность: ${newProd.toFixed(1)}. Изменение: ${change.toFixed(0)}%. ` +
        `Вывод: объём растёт быстрее людей — нагрузка на человека выше, риск ошибок и переработок.`;
      trap = "Производительность — это объём / люди. Нельзя просто сложить +40% и +10%: важны оба множителя.";
      wrongHints = {
        "+40%": "это рост объёма, а не производительности.",
        "+10%": "это рост числа людей, а не выработки.",
        "0%": "производительность меняется: объём и люди выросли по-разному.",
        [`−${Math.abs(change).toFixed(0)}%`]: "знак перепутан: объём вырос быстрее людей, выработка выросла.",
      };
    }

    return makeCase(rng, {
      title: "Сезонность: объём +40%, люди +10%",
      topic: "Сезонность",
      given,
      question,
      correct,
      distractors,
      explanation,
      trap,
      wrongHints,
    });
  }

  function caseShop(rng) {
    const revenue = rng.int(40, 80) * 10000;
    const lossPct = rng.int(1, 4);
    const marginPct = rng.int(20, 30);
    const loss = revenue * (lossPct / 100);
    const marginLost = loss * (marginPct / 100);
    const extraRevenue = loss / (marginPct / 100);
    const coverRatio = extraRevenue / loss;
    const variant = rng.pick(["extraRevenue", "loss", "marginLost", "ratio"]);
    const given = [
      `оборот ${revenue.toLocaleString("ru-RU")} BYN/мес`,
      `потери ${lossPct}% от оборота`,
      `маржа ${marginPct}%`,
    ];

    let question;
    let correct;
    let distractors;
    let explanation;
    let trap;
    let wrongHints;

    if (variant === "loss") {
      question = rng.pick([
        "Сколько составляют потери в деньгах за месяц?",
        "Какая сумма оборота теряется за месяц?",
      ]);
      correct = fmtMoney(loss);
      distractors = [fmtMoney(marginLost), fmtMoney(extraRevenue), fmtMoney(revenue * lossPct)];
      explanation = `Потери = оборот × доля потерь = ${revenue.toLocaleString("ru-RU")} × ${lossPct}% = ${correct}.`;
      trap = "Доля потерь применяется к обороту, а не к марже и не к числу процентов напрямую.";
      wrongHints = {
        [fmtMoney(marginLost)]: "это потерянная маржа, а не весь потерянный оборот.",
        [fmtMoney(extraRevenue)]: "это выручка, нужная для компенсации, а не сами потери.",
        [fmtMoney(revenue * lossPct)]: "процент нужно разделить на 100, иначе сумма завышена в 100 раз.",
      };
    } else if (variant === "marginLost") {
      question = rng.pick([
        "Сколько маржи съедают потери за месяц?",
        "Какая часть маржи теряется вместе с потерями?",
      ]);
      correct = fmtMoney(marginLost);
      distractors = [fmtMoney(loss), fmtMoney(marginLost / 2), fmtMoney(revenue * (lossPct / 100) * (marginPct / 100) * 2)];
      explanation =
        `Потери оборота: ${revenue.toLocaleString("ru-RU")} × ${lossPct}% = ${fmtMoney(loss)}. ` +
        `Из них маржа: ${fmtMoney(loss)} × ${marginPct}% = ${correct}.`;
      trap = "Потери оборота и потерянная маржа — разные суммы: маржа считается от потерь, а не от всего оборота.";
      wrongHints = {
        [fmtMoney(loss)]: "это потерянный оборот, а не маржа с него.",
        [fmtMoney(marginLost / 2)]: "не дели пополам: маржа уже посчитана от потерь.",
        [fmtMoney(revenue * (lossPct / 100) * (marginPct / 100) * 2)]: "не удваивай: доля маржи уже применена один раз.",
      };
    } else if (variant === "ratio") {
      question = rng.pick([
        "Во сколько раз нужная дополнительная выручка больше самих потерь?",
        "Сколько рублей выручки нужно на каждый потерянный рубль?",
      ]);
      correct = coverRatio.toFixed(1).replace(".", ",") + "×";
      distractors = [
        (coverRatio * 2).toFixed(1).replace(".", ",") + "×",
        (marginPct / 100).toFixed(2).replace(".", ",") + "×",
        "1,0×",
      ];
      explanation =
        `Потери ${fmtMoney(loss)}, нужная выручка ${fmtMoney(extraRevenue)}. ` +
        `Отношение = ${fmtMoney(extraRevenue)} / ${fmtMoney(loss)} = ${correct}. ` +
        `При марже ${marginPct}% каждый потерянный рубль надо закрывать ${coverRatio.toFixed(1)} рублями выручки.`;
      trap = "Компенсация делится на маржу: чем ниже маржа, тем больше выручки нужно на рубль потерь.";
      wrongHints = {
        [(coverRatio * 2).toFixed(1).replace(".", ",") + "×"]: "не удваивай: отношение уже учитывает маржу.",
        [(marginPct / 100).toFixed(2).replace(".", ",") + "×"]: "это сама маржа, а не коэффициент покрытия.",
        "1,0×": "1,0 было бы при 100% марже, а она ниже.",
      };
    } else {
      question = rng.pick([
        "Сколько дополнительной выручки нужно, чтобы компенсировать потери?",
        "Какую выручку надо добрать, чтобы закрыть потери?",
      ]);
      correct = fmtMoney(extraRevenue);
      distractors = [
        fmtMoney(loss),
        fmtMoney(extraRevenue / 2),
        fmtMoney(revenue * (lossPct / 100) * 2),
      ];
      explanation =
        `Потери: ${revenue.toLocaleString("ru-RU")} × ${lossPct}% = ${fmtMoney(loss)}. ` +
        `При марже ${marginPct}% каждый рубль выручки приносит ${marginPct} копеек маржи. ` +
        `Нужна дополнительная выручка: ${fmtMoney(loss)} / ${(marginPct / 100).toFixed(2)} = ${fmtMoney(extraRevenue)}. ` +
        `Вот почему 2% потерь — это не «2%», а десятки процентов выручки.`;
      trap = "Потери считаются от оборота, а компенсация — через маржу. Нельзя делить потери на маржу дважды.";
      wrongHints = {
        [fmtMoney(loss)]: "это сами потери, а не выручка для их компенсации.",
        [fmtMoney(extraRevenue / 2)]: "не дели пополам: маржа уже учтена в делении.",
        [fmtMoney(revenue * (lossPct / 100) * 2)]: "это удвоенные потери, а не компенсация через маржу.",
      };
    }

    return makeCase(rng, {
      title: "Магазин: потери против маржи",
      topic: "Магазин",
      given,
      question,
      correct,
      distractors,
      explanation,
      trap,
      wrongHints,
    });
  }

  function casePurchase(rng) {
    const qty = 100;
    const priceA = rng.int(100, 200);
    const shipA = rng.int(5, 25);
    const defectA = rng.int(1, 5);
    const priceB = rng.int(90, 190);
    const shipB = rng.int(10, 35);
    const defectB = rng.int(2, 8);
    const defectCost = rng.int(20, 60);

    const tcoA = (priceA + shipA) * qty + qty * (defectA / 100) * defectCost;
    const tcoB = (priceB + shipB) * qty + qty * (defectB / 100) * defectCost;
    const defectCostA = qty * (defectA / 100) * defectCost;
    const defectCostB = qty * (defectB / 100) * defectCost;
    const diff = Math.abs(tcoA - tcoB);
    const cheaper = tcoA < tcoB ? "A" : "B";
    const variant = rng.pick(["tco", "defectA", "defectB", "cheapPrice"]);
    const given = [
      `партия 100 шт.`,
      `A: цена ${priceA} BYN, доставка ${shipA} BYN/шт., брак ${defectA}%`,
      `B: цена ${priceB} BYN, доставка ${shipB} BYN/шт., брак ${defectB}%`,
      `стоимость брака ${defectCost} BYN/шт.`,
    ];

    let question;
    let correct;
    let distractors;
    let explanation;
    let trap;
    let wrongHints;

    if (variant === "defectA" || variant === "defectB") {
      const isA = variant === "defectA";
      const supplier = isA ? "A" : "B";
      const pct = isA ? defectA : defectB;
      const cost = isA ? defectCostA : defectCostB;
      question = rng.pick([
        `Сколько стоит брак поставщика ${supplier} на партию?`,
        `Какие потери от брака у поставщика ${supplier} на 100 шт.?`,
      ]);
      correct = fmtMoney(cost);
      distractors = [
        fmtMoney(isA ? defectCostB : defectCostA),
        fmtMoney(cost / 2),
        fmtMoney(qty * pct * defectCost),
      ];
      explanation =
        `Брак ${supplier}: ${qty} × ${pct}% = ${(qty * pct) / 100} шт. ` +
        `Стоимость: ${(qty * pct) / 100} × ${defectCost} = ${correct}.`;
      trap = "Процент брака — это доля от партии, а не количество штук напрямую.";
      wrongHints = {
        [fmtMoney(isA ? defectCostB : defectCostA)]: "это брак другого поставщика.",
        [fmtMoney(cost / 2)]: "не дели пополам: процент уже применён к партии.",
        [fmtMoney(qty * pct * defectCost)]: "процент нужно разделить на 100, иначе сумма завышена.",
      };
    } else if (variant === "cheapPrice") {
      const priceWinner = priceA <= priceB ? "A" : "B";
      question = rng.pick([
        "У кого ниже цена за штуку без доставки и брака?",
        "Кто дешевле по голой цене, без TCO?",
      ]);
      correct = `Поставщик ${priceWinner}`;
      distractors = [
        `Поставщик ${priceWinner === "A" ? "B" : "A"}`,
        "Одинаково",
        "Недостаточно данных",
      ];
      explanation =
        `Цена за штуку: A — ${priceA} BYN, B — ${priceB} BYN. Дешевле по цене — ${priceWinner}. ` +
        `Но это ещё не TCO: добавь доставку и брак, и лидер может смениться.`;
      trap = "Голая цена не равна TCO: доставка и брак могут перевернуть выбор.";
      wrongHints = {
        [`Поставщик ${priceWinner === "A" ? "B" : "A"}`]: "это дороже по цене за штуку.",
        "Одинаково": "цены разные, сравни числа.",
        "Недостаточно данных": "цены даны в условии.",
      };
    } else {
      question = rng.pick([
        "У какого поставщика ниже TCO на партию и на сколько?",
        "Кто дешевле с учётом доставки и брака и на сколько?",
      ]);
      correct = `${cheaper}, дешевле на ${fmtMoney(diff)}`;
      distractors = [
        `${cheaper === "A" ? "B" : "A"}, дешевле на ${fmtMoney(diff)}`,
        `${cheaper}, дешевле на ${fmtMoney(diff / 2)}`,
        "Одинаково: цена перекрывает брак",
      ];
      explanation =
        `TCO A: (${priceA} + ${shipA}) × ${qty} + ${qty} × ${defectA}% × ${defectCost} = ${fmtMoney(tcoA)}. ` +
        `TCO B: (${priceB} + ${shipB}) × ${qty} + ${qty} × ${defectB}% × ${defectCost} = ${fmtMoney(tcoB)}. ` +
        `Дешевле ${cheaper} на ${fmtMoney(diff)}. Смотри не на цену, а на полную стоимость.`;
      trap = "Цена за штуку — не TCO. Забыли доставку, брак или умножить на партию — получите неверный ответ.";
      wrongHints = {
        [`${cheaper === "A" ? "B" : "A"}, дешевле на ${fmtMoney(diff)}`]: "поставщик перепутан: сравни полные суммы.",
        [`${cheaper}, дешевле на ${fmtMoney(diff / 2)}`]: "разница посчитана неверно: вычти один TCO из другого.",
        "Одинаково: цена перекрывает брак": "суммы разные, доставка и брак уже включены.",
      };
    }

    return makeCase(rng, {
      title: "Закупка: TCO двух поставщиков",
      topic: "Закупка",
      given,
      question,
      correct,
      distractors,
      explanation,
      trap,
      wrongHints,
    });
  }

  function caseHiring(rng) {
    const applications = rng.int(300, 900);
    const screening = Math.round(applications * rng.float(0.35, 0.6));
    const interviews = Math.round(screening * rng.float(0.3, 0.55));
    const offers = Math.round(interviews * rng.float(0.25, 0.5));
    const hires = Math.max(1, Math.round(offers * rng.float(0.5, 0.85)));

    const stages = [
      { name: "Отклик → скрининг", from: applications, to: screening },
      { name: "Скрининг → интервью", from: screening, to: interviews },
      { name: "Интервью → оффер", from: interviews, to: offers },
      { name: "Оффер → выход", from: offers, to: hires },
    ];
    const drops = stages
      .map((s) => ({ name: s.name, abs: s.from - s.to, pct: (s.to / s.from) * 100 }))
      .sort((a, b) => b.abs - a.abs);
    const lowest = stages.reduce((best, s) => (s.to / s.from < best.to / best.from ? s : best));
    const overall = (hires / applications) * 100;
    const variant = rng.pick(["biggestDrop", "overall", "lowestConv", "stageConv"]);
    const given = [
      `${applications} откликов`,
      `${screening} прошли скрининг`,
      `${interviews} дошли до интервью`,
      `${offers} получили оффер`,
      `${hires} вышли`,
    ];

    let question;
    let correct;
    let distractors;
    let explanation;
    let trap;
    let wrongHints;

    if (variant === "overall") {
      question = rng.pick([
        "Какая сквозная конверсия из отклика в выход?",
        "Какая доля откликов доходит до найма?",
      ]);
      correct = fmtPct(overall);
      distractors = [
        fmtPct(100 - overall),
        fmtPct(stages.reduce((s, x) => s + (x.to / x.from) * 100, 0) / stages.length),
        fmtPct(stages.reduce((s, x) => s + (x.to / x.from) * 100, 0)),
      ];
      explanation =
        `Сквозная конверсия = вышли / отклики = ${hires} / ${applications} = ${correct}. ` +
        `Это произведение конверсий этапов: ${stages.map((x) => fmtPct((x.to / x.from) * 100)).join(" × ")}.`;
      trap = "Сквозная конверсия перемножается по этапам, а не складывается и не усредняется.";
      wrongHints = {
        [fmtPct(100 - overall)]: "это доля отсеянных, а не дошедших.",
        [fmtPct(stages.reduce((s, x) => s + (x.to / x.from) * 100, 0) / stages.length)]: "среднее конверсий не равно сквозной конверсии.",
        [fmtPct(stages.reduce((s, x) => s + (x.to / x.from) * 100, 0))]: "конверсии этапов перемножаются, а не складываются.",
      };
    } else if (variant === "lowestConv") {
      question = rng.pick([
        "На каком этапе самая низкая конверсия?",
        "Где теряется самая большая доля кандидатов?",
      ]);
      correct = lowest.name;
      distractors = stages.filter((s) => s !== lowest).map((s) => s.name);
      explanation =
        `Конверсии этапов: ${stages.map((s) => `${s.name}: ${fmtPct((s.to / s.from) * 100)}`).join("; ")}. ` +
        `Самая низкая — «${correct}» (${fmtPct((lowest.to / lowest.from) * 100)}). ` +
        `Но абсолютная потеря может быть больше на другом этапе.`;
      trap = "Низкая конверсия и большая абсолютная потеря — разные вещи: процент зависит от размера базы этапа.";
      wrongHints = Object.fromEntries(
        stages
          .filter((s) => s !== lowest)
          .map((s) => [s.name, `конверсия ${fmtPct((s.to / s.from) * 100)} — выше, чем у «${lowest.name}».`])
      );
    } else if (variant === "stageConv") {
      const s = rng.pick(stages);
      const conv = (s.to / s.from) * 100;
      question = rng.pick([
        `Какая конверсия на этапе «${s.name}»?`,
        `Какой процент проходит этап «${s.name}»?`,
      ]);
      correct = fmtPct(conv);
      distractors = [
        fmtPct((s.from / s.to) * 100),
        fmtPct(100 - conv),
        fmtPct(conv / 2),
      ];
      explanation =
        `Конверсия этапа = прошли / вошли = ${s.to} / ${s.from} = ${correct}. ` +
        `Это конверсия одного этапа, а не сквозная.`;
      trap = "Конверсия этапа считается от входа именно этого этапа, а не от всех откликов.";
      wrongHints = {
        [fmtPct((s.from / s.to) * 100)]: "это обратное отношение: вошли / прошли.",
        [fmtPct(100 - conv)]: "это доля отсеянных, а не прошедших.",
        [fmtPct(conv / 2)]: "не дели пополам: отношение уже посчитано.",
      };
    } else {
      question = rng.pick([
        "Где самая большая потеря в абсолюте?",
        "На каком этапе теряется больше всего людей в штуках?",
      ]);
      correct = drops[0].name;
      distractors = drops.slice(1).map((d) => d.name).concat("Везде одинаково");
      explanation =
        drops.map((d) => `${d.name}: −${d.abs}`).join("; ") +
        `. Самая большая потеря — «${correct}». Считай не только конверсию, но и абсолютные потери.`;
      trap = "Самая низкая конверсия не всегда даёт самую большую абсолютную потерю: сравнивай и проценты, и штуки.";
      wrongHints = Object.fromEntries(
        drops.slice(1).map((d) => [d.name, `потеря ${d.abs} чел. — меньше, чем ${drops[0].abs} у «${drops[0].name}».`])
      );
    }

    return makeCase(rng, {
      title: "Найм: где теряется больше всего",
      topic: "Найм",
      given,
      question,
      correct,
      distractors,
      explanation,
      trap,
      wrongHints,
    });
  }

  function generateProcess(rng) {
    const tpl = rng.pick(AT.processTemplates);
    const steps = tpl.steps.map((s) => ({
      name: s.name,
      role: s.role,
      work: rng.int(s.work[0], s.work[1]),
      wait: rng.int(s.wait[0], s.wait[1]),
      error: Math.round(rng.float(s.error[0], s.error[1]) * 10) / 10,
    }));
    const volume = rng.int(tpl.volume[0], tpl.volume[1]);
    const rate = rng.int(tpl.rate[0], tpl.rate[1]);
    const errorCost = rng.int(tpl.errorCost[0], tpl.errorCost[1]);
    const days = tpl.days;

    const totalWork = steps.reduce((s, x) => s + x.work, 0);
    const totalWait = steps.reduce((s, x) => s + x.wait, 0);
    const cycle = totalWork + totalWait;
    const varPct = (totalWork / cycle) * 100;
    const bottleneck = steps.reduce((a, b) => (b.work + b.wait > a.work + a.wait ? b : a));
    const maxErr = steps.reduce((a, b) => (b.error > a.error ? b : a));

    const waitCost = (totalWait * volume * rate * days) / 60;
    const workCost = (totalWork * volume * rate * days) / 60;
    const errorMonthly = steps.reduce((s, x) => s + (x.error / 100) * volume * days, 0) * errorCost;

    const waitSaving = (bottleneck.wait * 0.3 * volume * rate * days) / 60;
    const errSaving = (maxErr.error / 100) * volume * days * errorCost * 0.3;

    const type = rng.pick(["bottleneck", "var", "wait", "defect", "improve", "cycle", "workCost"]);

    let question;
    let correct;
    let distractors;
    let explanation;

    if (type === "bottleneck") {
      question = rng.pick([
        "Где узкое место процесса?",
        "Какой шаг ограничивает скорость?",
        "Куда смотреть, чтобы ускорить процесс?",
      ]);
      correct = `${bottleneck.name} — ${bottleneck.work + bottleneck.wait} мин`;
      distractors = steps
        .filter((s) => s !== bottleneck)
        .map((s) => `${s.name} — ${s.work + s.wait} мин`);
      explanation =
        `Узкое место — шаг с максимальным временем цикла (работа + ожидание): ` +
        `«${bottleneck.name}» = ${bottleneck.work} + ${bottleneck.wait} = ${bottleneck.work + bottleneck.wait} мин. ` +
        `Остальные шаги быстрее; ускорять их бессмысленно, пока не расшито это место.`;
    } else if (type === "var") {
      question = rng.pick([
        "Какая доля полезного времени в процессе?",
        "Сколько времени приходится на работу, а не ожидание?",
        "Какая часть цикла — полезная работа?",
      ]);
      correct = fmtPct(varPct);
      distractors = [
        fmtPct(100 - varPct),
        fmtPct(Math.min(99, varPct + 20)),
        fmtPct(Math.max(1, varPct - 15)),
      ];
      explanation =
        `Полезная работа: ${totalWork} мин. Ожидание: ${totalWait} мин. Всего: ${cycle} мин. ` +
        `Доля полезного времени = ${totalWork} / ${cycle} = ${fmtPct(varPct)}. ` +
        `Остальное — очередь и ожидание, то есть замороженное время и деньги.`;
    } else if (type === "wait") {
      question = rng.pick([
        "Сколько стоит ожидание за месяц?",
        "Во сколько обходится очередь за месяц?",
        "Какие потери даёт ожидание в деньгах?",
      ]);
      correct = fmtMoney(waitCost);
      distractors = [
        fmtMoney(waitCost / 2),
        fmtMoney(waitCost * 2),
        fmtMoney(totalWork * volume * rate * days / 60),
      ];
      explanation =
        `Суммарное ожидание: ${totalWait} мин на единицу. ` +
        `Единиц за месяц: ${volume} × ${days} = ${(volume * days).toLocaleString("ru-RU")}. ` +
        `Стоимость: ${totalWait} × ${volume} × ${days} / 60 × ${rate} = ${fmtMoney(waitCost)}. ` +
        `Это деньги, которые лежат в очереди, а не в работе.`;
    } else if (type === "defect") {
      question = rng.pick([
        "Сколько стоит брак за месяц?",
        "Во сколько обходится брак за месяц?",
        "Какие потери от ошибок в деньгах?",
      ]);
      correct = fmtMoney(errorMonthly);
      distractors = [
        fmtMoney(errorMonthly / 2),
        fmtMoney(errorMonthly * 1.5),
        fmtMoney((maxErr.error / 100) * volume * days * errorCost),
      ];
      explanation =
        `Ошибки по шагам суммируются: ` +
        steps.map((s) => `${s.name} ${s.error}%`).join(", ") +
        `. Всего ошибок за месяц: ${(errorMonthly / errorCost).toLocaleString("ru-RU")}. ` +
        `Стоимость: ${fmtMoney(errorMonthly)}.`;
    } else if (type === "cycle") {
      question = rng.pick([
        "Сколько длится цикл обработки одной единицы?",
        "Какое суммарное время от входа до выхода?",
      ]);
      correct = `${cycle} мин`;
      distractors = [`${totalWork} мин`, `${totalWait} мин`, `${cycle + totalWork} мин`];
      explanation =
        `Цикл = работа + ожидание = ${totalWork} + ${totalWait} = ${cycle} мин. ` +
        `Работа занимает ${fmtPct(varPct)} цикла, остальное — ожидание.`;
    } else if (type === "workCost") {
      question = rng.pick([
        "Сколько стоит полезная работа за месяц?",
        "Во сколько обходится фактическая работа, без ожидания?",
      ]);
      correct = fmtMoney(workCost);
      distractors = [
        fmtMoney(waitCost),
        fmtMoney(workCost + waitCost),
        fmtMoney(workCost / 2),
      ];
      explanation =
        `Полезная работа: ${totalWork} мин на единицу. ` +
        `Стоимость: ${totalWork} × ${volume} × ${days} / 60 × ${rate} = ${fmtMoney(workCost)}. ` +
        `Ожидание стоит отдельно: ${fmtMoney(waitCost)}.`;
    } else {
      question = rng.pick([
        `Что даст больший эффект: −30% ожидания в узком месте или −30% брака на шаге «${maxErr.name}»?`,
        `Куда вложить усилия: сократить ожидание в узком месте или брак на шаге «${maxErr.name}»?`,
      ]);
      const waitText = `Ожидание в «${bottleneck.name}»: ${fmtMoney(waitSaving)}`;
      const errText = `Брак на «${maxErr.name}»: ${fmtMoney(errSaving)}`;
      correct = waitSaving >= errSaving ? waitText : errText;
      distractors = [waitSaving >= errSaving ? errText : waitText, "Оба дадут одинаково", "Недостаточно данных"];
      explanation =
        `Экономия на ожидании: ${bottleneck.wait} × 30% × ${volume} × ${days} / 60 × ${rate} = ${fmtMoney(waitSaving)}. ` +
        `Экономия на браке: ${maxErr.error}% × 30% × ${volume} × ${days} × ${errorCost} = ${fmtMoney(errSaving)}. ` +
        `Больший эффект — у варианта «${waitSaving >= errSaving ? "ожидание" : "брак"}». ` +
        `Сравнивай не проценты, а деньги.`;
    }

    const options = makeOptions(rng, correct, distractors, 4);
    const processTraps = {
      bottleneck: "Узкое место — максимальное «работа + ожидание», а не только самая долгая работа.",
      var: "Полезное время = работа / (работа + ожидание). Не дели на одну работу.",
      wait: "Ожидание умножается на объём, дни и ставку; минуты переводим в часы делением на 60.",
      defect: "Ошибки по шагам суммируются, затем умножаются на объём, дни и стоимость ошибки.",
      improve: "Сравнивай деньги, а не проценты: 30% от разных баз дают разные суммы.",
      cycle: "Цикл — это работа плюс ожидание по всем шагам, а не только работа.",
      workCost: "Полезная работа — это работа без ожидания; не путай её с полным циклом.",
    };
    const processTopics = {
      bottleneck: "Процессы: узкое место",
      var: "Процессы: полезное время",
      wait: "Процессы: стоимость ожидания",
      defect: "Процессы: стоимость брака",
      improve: "Процессы: эффект улучшения",
      cycle: "Процессы: длительность цикла",
      workCost: "Процессы: стоимость работы",
    };

    return {
      mode: "process",
      topic: processTopics[type],
      title: tpl.title,
      scenario: "Времена — минуты на единицу. Ожидание — очередь перед шагом.",
      flow: steps,
      given: [
        `${volume.toLocaleString("ru-RU")} ${tpl.unit}`,
        `${days} рабочих дней`,
        `ставка ${rate} BYN/час`,
        `${errorCost} BYN — стоимость одной ошибки`,
      ],
      question,
      options: options.options,
      correctIndex: options.correctIndex,
      explanation,
      trap: processTraps[type],
      optionNotes: options.options.map((o) =>
        o === correct
          ? `Верно: «${o}».`
          : `«${o}» — не совпадает с расчётом: проверь, что именно спрашивают и в каких единицах.`
      ),
    };
  }

  function generateDiagram(rng) {
    const type = rng.pick(["ishikawa", "pareto", "matrix", "whys", "sipoc", "swimlane"]);

    if (type === "ishikawa") {
      const c = rng.pick(AT.ishikawaCases);
      const cat = rng.pick(c.categories);
      const cause = rng.pick(cat.causes);
      const askCause = rng.chance(0.5);
      let question;
      let correct;
      let distractors;
      if (askCause) {
        question = rng.pick([
          `Какая причина относится к категории «${cat.name}»?`,
          `Какую причину стоит искать в категории «${cat.name}»?`,
        ]);
        correct = cause;
        distractors = c.categories
          .filter((x) => x.name !== cat.name)
          .flatMap((x) => x.causes);
      } else {
        question = rng.pick([
          `К какой категории причин относится «${cause}»?`,
          `В какую группу Исикавы попадёт «${cause}»?`,
        ]);
        correct = cat.name;
        distractors = c.categories.filter((x) => x.name !== cat.name).map((x) => x.name);
      }
      const options = makeOptions(rng, correct, distractors, 4);
      return {
        mode: "diagrams",
        question,
        options: options.options,
        correctIndex: options.correctIndex,
        explanation:
          `Диаграмма Исикавы раскладывает проблему «${c.problem}» на категории причин: ` +
          c.categories.map((x) => x.name).join(", ") +
          `. «${cause}» относится к «${cat.name}». Дальше гипотезу проверяют данными, а не спорят.`,
        trap: "Не путай симптом и причину: «ошибки» — это следствие, а категория — место, где искать источник.",
        optionNotes: options.options.map((o) =>
          o === correct
            ? `Верно: «${o}».`
            : askCause
              ? `«${o}» относится к другой категории причин, а не к «${cat.name}».`
              : `«${o}» — другая категория: «${cause}» относится к «${cat.name}».`
        ),
        topic: "Диаграммы: Исикава",
        diagram: {
          type: "ishikawa",
          problem: c.problem,
          categories: c.categories,
          highlightCategory: cat.name,
          highlightCause: cause,
        },
      };
    }

    if (type === "pareto") {
      const c = rng.pick(AT.paretoCases);
      const sorted = [...c.causes].sort((a, b) => b.value - a.value);
      const total = sorted.reduce((s, x) => s + x.value, 0);
      let acc = 0;
      let count80 = 0;
      let count50 = 0;
      const cumulative = [];
      sorted.forEach((item, i) => {
        acc += item.value;
        cumulative.push((acc / total) * 100);
        if (!count80 && acc / total >= 0.8) count80 = i + 1;
        if (!count50 && acc / total >= 0.5) count50 = i + 1;
      });
      const n80 = count80 || sorted.length;
      const n50 = count50 || sorted.length;
      const variant = rng.pick(["count80", "top", "top3share", "half"]);
      let question;
      let correct;
      let distractors;
      let explanation;
      let trap;

      if (variant === "top") {
        question = rng.pick([
          "Какая причина даёт больше всего потерь?",
          "С чего начать, если смотреть на самый большой вклад?",
        ]);
        correct = sorted[0].name;
        distractors = sorted.slice(1).map((x) => x.name);
        explanation =
          `Сумма потерь: ${sorted.map((x) => `${x.name} ${x.value}`).join(", ")}. ` +
          `Самый большой вклад — «${sorted[0].name}» (${sorted[0].value}). ` +
          `По Парето с него и начинают, но проверь и накопленную долю.`;
        trap = "Самая большая причина — не обязательно единственная: важно, сколько они дают вместе.";
      } else if (variant === "top3share") {
        const k = Math.min(3, sorted.length);
        correct = fmtPct(cumulative[k - 1]);
        distractors = [
          fmtPct(100 - cumulative[k - 1]),
          fmtPct(cumulative[k - 1] / k),
          fmtPct(cumulative[0]),
        ];
        question = rng.pick([
          `Какую долю потерь дают ${k} главные причины?`,
          `Сколько процентов потерь закрывают первые ${k} причины?`,
        ]);
        explanation =
          `Сумма всех потерь: ${total}. ` +
          `Первые ${k}: ${sorted.slice(0, k).map((x) => `${x.name} ${x.value}`).join(", ")}. ` +
          `Их доля: ${correct}.`;
        trap = "Доля считается от общей суммы всех причин, а не от числа причин и не от максимума.";
      } else if (variant === "half") {
        correct = String(n50);
        distractors = ["1", "2", "3", "4", "5"];
        question = rng.pick([
          "Сколько причин дают половину потерь?",
          "Сколько главных причин набирают 50%?",
        ]);
        explanation =
          `Накопительно 50% набирают ${n50} причины: ${sorted.slice(0, n50).map((x) => x.name).join(", ")}. ` +
          `Сумма: ${sorted.map((x) => `${x.name} ${x.value}`).join(", ")}.`;
        trap = "Половина считается по накопленной сумме, а не по каждой причине отдельно.";
      } else {
        correct = String(n80);
        distractors = ["1", "2", "3", "4", "5"];
        question = rng.pick([
          "Сколько причин дают примерно 80% потерь?",
          "Сколько главных причин набирают 80%?",
        ]);
        explanation =
          `Сумма: ${sorted.map((x) => `${x.name} ${x.value}`).join(", ")}. ` +
          `Накопительно 80% набирают ${n80} причины: ${sorted.slice(0, n80).map((x) => x.name).join(", ")}. ` +
          `Правило Парето: сначала чини то, что даёт большую часть потерь.`;
        trap = "80% считаются по накопленной сумме, а не по каждой причине отдельно.";
      }

      const options = makeOptions(rng, correct, distractors, 4);
      return {
        mode: "diagrams",
        question,
        options: options.options,
        correctIndex: options.correctIndex,
        explanation,
        trap,
        optionNotes: options.options.map((o) =>
          o === correct ? `Верно: «${o}».` : `«${o}» — не совпадает с накопленной долей: пересчитай сумму по порядку.`
        ),
        topic: "Диаграммы: Парето",
        diagram: {
          type: "pareto",
          title: c.title,
          unit: c.unit,
          causes: sorted,
          cumulative,
          count80: n80,
        },
      };
    }

    if (type === "matrix") {
      const c = rng.pick(AT.matrixCases);
      const scored = c.items
        .map((x) => ({ ...x, score: x.impact * 2 - x.effort }))
        .sort((a, b) => b.score - a.score);
      const best = scored[0];
      const worst = scored[scored.length - 1];
      const highImpact = c.items.reduce((a, b) => (b.impact > a.impact ? b : a));
      const lowEffort = c.items.reduce((a, b) => (b.effort < a.effort ? b : a));
      const variant = rng.pick(["best", "worst", "impact", "effort"]);
      let question;
      let correct;
      let distractors;
      let explanation;
      let trap;
      let highlight = best.name;

      if (variant === "worst") {
        question = rng.pick([
          "Что делать в последнюю очередь?",
          "У какой инициативы самый низкий приоритет?",
        ]);
        correct = worst.name;
        distractors = scored.slice(0, -1).map((x) => x.name);
        explanation =
          `Самый низкий приоритет — «${worst.name}» ` +
          `(эффект ${worst.impact}/5, усилия ${worst.effort}/5, счёт ${worst.score}). ` +
          `Сначала берут высокий эффект при низких усилиях.`;
        trap = "Низкий приоритет — это не «самая скучная» инициатива, а худшее отношение эффекта к усилиям.";
        highlight = worst.name;
      } else if (variant === "impact") {
        question = rng.pick([
          "У какой инициативы самый высокий эффект?",
          "Что даст больше всего пользы, если не смотреть на усилия?",
        ]);
        correct = highImpact.name;
        distractors = c.items.filter((x) => x !== highImpact).map((x) => x.name);
        explanation =
          `Максимальный эффект — у «${highImpact.name}» (${highImpact.impact}/5). ` +
          `Но приоритет ещё зависит от усилий: высокий эффект при больших затратах не всегда первый.`;
        trap = "Эффект и приоритет — разные вещи: высокий эффект может требовать слишком много усилий.";
        highlight = highImpact.name;
      } else if (variant === "effort") {
        question = rng.pick([
          "Какая инициатива требует меньше всего усилий?",
          "Что сделать проще всего?",
        ]);
        correct = lowEffort.name;
        distractors = c.items.filter((x) => x !== lowEffort).map((x) => x.name);
        explanation =
          `Минимальные усилия — у «${lowEffort.name}» (${lowEffort.effort}/5). ` +
          `Но лёгкость сама по себе не приоритет: важен ещё эффект.`;
        trap = "Малые усилия не равны высокому приоритету: сначала сравни эффект.";
        highlight = lowEffort.name;
      } else {
        question = rng.pick([
          "Что делать в первую очередь?",
          "Какая инициатива имеет самый высокий приоритет?",
        ]);
        correct = best.name;
        distractors = scored.slice(1).map((x) => x.name);
        explanation =
          `Сначала — высокий эффект при низких усилиях: «${best.name}» ` +
          `(эффект ${best.impact}/5, усилия ${best.effort}/5). ` +
          `Не путай срочность с важностью: дорогие инициативы с низким эффектом уходят вниз.`;
        trap = "Приоритет — высокий эффект при низких усилиях. Дорогое и эффектное не всегда первое.";
      }

      const options = makeOptions(rng, correct, distractors, 4);
      return {
        mode: "diagrams",
        question,
        options: options.options,
        correctIndex: options.correctIndex,
        explanation,
        trap,
        optionNotes: options.options.map((o) =>
          o === correct ? `Верно: «${o}».` : `«${o}» — не совпадает с приоритетом: сравни эффект и усилия.`
        ),
        topic: "Диаграммы: 2×2",
        diagram: {
          type: "matrix",
          title: c.title,
          items: c.items,
          highlight,
        },
      };
    }

    if (type === "sipoc") {
      const c = rng.pick(AT.sipocCases);
      const cols = [
        { key: "outputs", label: "выход", question: "выходом" },
        { key: "customers", label: "клиент", question: "клиентом" },
        { key: "inputs", label: "вход", question: "входом" },
        { key: "suppliers", label: "поставщик", question: "поставщиком" },
      ];
      const askStep = rng.chance(0.25);
      const col = rng.pick(cols);
      const correct = askStep ? rng.pick(c.steps) : rng.pick(c[col.key]);
      const pool = [];
      if (askStep) {
        pool.push(...c.suppliers, ...c.inputs, ...c.outputs, ...c.customers);
      } else {
        for (const other of cols) {
          if (other.key !== col.key) pool.push(...c[other.key]);
        }
        pool.push(...c.steps);
      }
      const options = makeOptions(rng, correct, pool, 4);
      const question = askStep
        ? rng.pick([
            `Какой шаг относится к процессу «${c.process}»?`,
            `Что происходит внутри процесса «${c.process}»?`,
          ])
        : rng.pick([
            `Что здесь ${col.label} процесса «${c.process}»?`,
            `Что является ${col.question} процесса «${c.process}»?`,
          ]);
      return {
        mode: "diagrams",
        question,
        options: options.options,
        correctIndex: options.correctIndex,
        explanation:
          `SIPOC: поставщики → входы → процесс → выходы → клиенты. ` +
          `Процесс: ${c.steps.join(" → ")}. ` +
          `Выходы: ${c.outputs.join(", ")}. Клиенты: ${c.customers.join(", ")}. ` +
          `Входы: ${c.inputs.join(", ")}. Поставщики: ${c.suppliers.join(", ")}.`,
        trap: "Вход — что приходит на процесс, выход — что получает клиент, шаг — действие внутри. Не путай эти роли.",
        optionNotes: options.options.map((o) =>
          o === correct
            ? `Верно: «${o}».`
            : "Это элемент другой колонки SIPOC: проверь, вход это, выход, клиент, поставщик или шаг."
        ),
        topic: "Диаграммы: SIPOC",
        diagram: {
          type: "sipoc",
          process: c.process,
          suppliers: c.suppliers,
          inputs: c.inputs,
          steps: c.steps,
          outputs: c.outputs,
          customers: c.customers,
        },
      };
    }

    if (type === "swimlane") {
      const c = rng.pick(AT.swimlaneCases);
      const handoffs = [];
      const handoffIdx = [];
      for (let i = 1; i < c.flow.length; i++) {
        if (c.flow[i].role !== c.flow[i - 1].role) {
          handoffs.push(`${c.flow[i - 1].role} → ${c.flow[i].role}`);
          handoffIdx.push(i);
        }
      }
      const roleCounts = {};
      for (const f of c.flow) roleCounts[f.role] = (roleCounts[f.role] || 0) + 1;
      const roles = Object.keys(roleCounts);
      const mostRole = roles.reduce((a, b) => (roleCounts[b] > roleCounts[a] ? b : a));
      const variant = rng.pick(["handoffs", "roles", "mostSteps", "handoffStep"]);
      let question;
      let correct;
      let distractors;
      let explanation;
      let trap;

      if (variant === "roles") {
        correct = String(roles.length);
        distractors = ["1", "2", "3", "4", "5", "6"];
        question = rng.pick([
          "Сколько ролей участвует в процессе?",
          "Сколько разных исполнителей в swimlane?",
        ]);
        explanation = `Роли: ${roles.join(", ")}. Всего ${roles.length}. У каждой роли своя дорожка в swimlane.`;
        trap = "Роль — это исполнитель, а не шаг: одна роль может делать несколько шагов.";
      } else if (variant === "mostSteps") {
        correct = mostRole;
        distractors = roles.filter((r) => r !== mostRole);
        question = rng.pick([
          "У какой роли больше всего шагов?",
          "Какая дорожка самая загруженная по числу шагов?",
        ]);
        explanation =
          `Шаги по ролям: ${roles.map((r) => `${r} — ${roleCounts[r]}`).join(", ")}. ` +
          `Больше всего у «${mostRole}» (${roleCounts[mostRole]}).`;
        trap = "Больше шагов не всегда значит больше времени: один шаг может быть очень долгим.";
      } else if (variant === "handoffStep") {
        const idx = handoffIdx.length ? rng.pick(handoffIdx) : 1;
        correct = c.flow[idx].step;
        distractors = c.flow.filter((_, i) => i !== idx).map((f) => f.step);
        question = rng.pick([
          "Какой шаг начинается с передачи от другой роли?",
          "Где происходит передача между ролями?",
        ]);
        explanation =
          `Передачи: ${handoffs.join("; ")}. ` +
          `Шаг «${correct}» выполняет роль «${c.flow[idx].role}» после «${c.flow[idx - 1].role}». ` +
          `Именно здесь теряется время и контекст.`;
        trap = "Передача — это смена роли между соседними шагами, а не любой шаг внутри одной дорожки.";
      } else {
        correct = String(handoffs.length || 1);
        distractors = ["1", "2", "3", "4", "5", "6"];
        question = rng.pick([
          "Сколько передач между ролями в процессе?",
          "Сколько раз работа переходит от одной роли к другой?",
        ]);
        explanation =
          `Передачи: ${handoffs.length ? handoffs.join("; ") : "нет, всё делает одна роль"}. ` +
          `Каждая передача — потенциальное ожидание и потеря информации.`;
        trap = "Передача — это смена роли между шагами, а не каждый шаг. Внутри одной роли передачи нет.";
      }

      const options = makeOptions(rng, correct, distractors, 4);
      return {
        mode: "diagrams",
        question,
        options: options.options,
        correctIndex: options.correctIndex,
        explanation,
        trap,
        optionNotes: options.options.map((o) =>
          o === correct ? `Верно: «${o}».` : `«${o}» — не совпадает со схемой: посчитай роли, шаги или передачи.`
        ),
        topic: "Диаграммы: swimlane",
        diagram: {
          type: "swimlane",
          process: c.process,
          flow: c.flow,
          handoffs,
        },
      };
    }

    const c = rng.pick(AT.fiveWhysCases);
    const correct = c.root;
    const options = makeOptions(
      rng,
      correct,
      [...c.whys.slice(-3), "Нужно больше данных"],
      4
    );
    return {
      mode: "diagrams",
      question: rng.pick([
        "Какая корневая причина?",
        "На каком звене цепочка упирается в корень?",
        "Что здесь настоящая причина, а не симптом?",
      ]),
      options: options.options,
      correctIndex: options.correctIndex,
      explanation:
        `Цепочка «5 почему»: ${c.whys.join(" → ")}. ` +
        `Корень: ${c.root}. Останавливаемся, когда дальше уже не «почему», а решение.`,
      trap: "Корень — последнее «почему», после которого нужен процесс/владелец, а не ещё один вопрос.",
      optionNotes: options.options.map((o) =>
        o === correct
          ? `Верно: «${o}».`
          : `«${o}» — это промежуточное «почему» или симптом, а не корень.`
      ),
      topic: "Диаграммы: 5 почему",
      diagram: {
        type: "whys",
        problem: c.problem,
        whys: c.whys,
        root: c.root,
      },
    };
  }

  function generateReasoning(rng) {
    const c = rng.pick(AT.reasoningCases);
    const options = makeOptions(rng, c.answer, c.distractors, 4);
    return {
      mode: "reasoning",
      topic: c.topic,
      title: c.title,
      scenario: c.setup,
      question: c.question,
      options: options.options,
      correctIndex: options.correctIndex,
      explanation: c.why,
      trap: c.trap,
      optionNotes: options.options.map((o) => {
        if (o === c.answer) return `Верно: «${o}».`;
        if (c.id.indexOf("compare") === 0) {
          return `«${o}» — не тот отчёт: сравни, какой из них скрывает важный показатель.`;
        }
        return `«${o}» — не лучший вывод для этих данных: перечитай условие и проверь, что именно спрашивают.`;
      }),
    };
  }

  function makeProjectStep(rng, topic, question, correct, distractors, explanation, trap) {
    const options = makeOptions(rng, correct, distractors, 4);
    return {
      topic,
      question,
      options: options.options,
      correctIndex: options.correctIndex,
      explanation,
      trap,
      optionNotes: options.options.map((o) =>
        o === correct ? `Верно: «${o}».` : `«${o}» — не совпадает с расчётом по данным проекта.`
      ),
    };
  }

  function projectFunnel(rng) {
    const stages = ["Визиты", "Корзина", "Оформление", "Оплата"];
    const visits = rng.int(40, 120) * 1000;
    const cart = Math.round(visits * rng.float(0.18, 0.35));
    const checkout = Math.round(cart * rng.float(0.45, 0.7));
    const paid = Math.max(20, Math.round(checkout * rng.float(0.55, 0.8)));
    const values = [visits, cart, checkout, paid];
    const drops = [];
    for (let i = 0; i < 3; i++) {
      drops.push({
        from: stages[i],
        to: stages[i + 1],
        abs: values[i] - values[i + 1],
        pct: (values[i + 1] / values[i]) * 100,
      });
    }
    const maxIdx = drops.reduce((best, d, i) => (d.abs > drops[best].abs ? i : best), 0);
    const overall = (paid / visits) * 100;
    const convAvg = drops.reduce((s, d) => s + d.pct, 0) / drops.length;
    const convSum = drops.reduce((s, d) => s + d.pct, 0);
    const k = rng.pick([0, 1, 2]);
    const passThrough = k === 2 ? 1 : paid / values[k + 1];
    const added = Math.max(1, Math.round((drops[k].abs / 2) * passThrough));
    const topic = "Проект: воронка";
    const num = (v) => Math.round(v).toLocaleString("ru-RU");
    const steps = [
      makeProjectStep(
        rng,
        topic,
        "На каком этапе самая большая потеря в абсолюте?",
        stages[maxIdx],
        stages.filter((s) => s !== stages[maxIdx]),
        `Потери: ${drops.map((d) => `${d.from} → ${d.to}: −${num(d.abs)}`).join("; ")}. ` +
          `Самая большая — «${stages[maxIdx]}». Считай абсолют, а не только процент.`,
        "Маленький процент от большой базы может быть больше большого процента от маленькой."
      ),
      makeProjectStep(
        rng,
        topic,
        "Какая сквозная конверсия из визита в оплату?",
        fmtPct(overall),
        [fmtPct(100 - overall), fmtPct(convAvg), fmtPct(convSum)],
        `Сквозная конверсия = оплата / визиты = ${num(paid)} / ${num(visits)} = ${fmtPct(overall)}. ` +
          `Это произведение конверсий шагов, а не сумма и не среднее.`,
        "Сквозная конверсия перемножается по шагам."
      ),
      makeProjectStep(
        rng,
        topic,
        `Сколько дополнительных оплат даст сокращение вдвое потерь на этапе «${stages[k]}»?`,
        num(added) + " чел.",
        [
          num(drops[k].abs / 2) + " чел.",
          num(drops[k].abs * passThrough) + " чел.",
          num(added * 2) + " чел.",
        ],
        `Потери «${stages[k]} → ${stages[k + 1]}»: ${num(drops[k].abs)} чел. Сокращаем вдвое: +${num(drops[k].abs / 2)} чел. ` +
          `До оплаты доходит коэффициент ${passThrough.toFixed(2).replace(".", ",")}. Дополнительных оплат: ${num(added)}.`,
        "Спасённые на раннем шаге ещё не все дойдут до оплаты: учитывай оставшуюся конверсию."
      ),
    ];
    return {
      mode: "project",
      project: {
        title: "Воронка интернет-магазина",
        columns: ["Этап", "Человек"],
        rows: stages.map((s, i) => [s, num(values[i])]),
        steps,
      },
    };
  }

  function projectWarehouse(rng) {
    const lines = rng.int(80, 150) * 100;
    const days = 22;
    const hours = rng.int(16, 24);
    const rate = rng.int(10, 16);
    const errorPct = rng.int(1, 4);
    const costError = rng.int(2, 5);
    const errors = Math.round(lines * days * (errorPct / 100));
    const labor = hours * days * rate;
    const errorCost = errors * costError;
    const saved = Math.round(lines * days * 0.01) * costError;
    const topic = "Проект: склад";
    const num = (v) => Math.round(v).toLocaleString("ru-RU");
    const moreExpensive = errorCost >= labor;
    const steps = [
      makeProjectStep(
        rng,
        topic,
        "Сколько ошибок набегает за месяц?",
        num(errors) + " шт.",
        [num(errors * 2) + " шт.", num(errors / 2) + " шт.", num(lines) + " шт."],
        `Ошибки = строки × дни × доля ошибок = ${num(lines)} × ${days} × ${errorPct}% = ${num(errors)} шт.`,
        "Доля ошибок применяется к месячному объёму строк."
      ),
      makeProjectStep(
        rng,
        topic,
        "Сколько стоит труд за месяц?",
        fmtMoney(labor),
        [fmtMoney(errorCost), fmtMoney(labor / 2), fmtMoney(labor * 2)],
        `Труд = человеко-часы × дни × ставка = ${hours} × ${days} × ${rate} = ${fmtMoney(labor)}.`,
        "Труд считается от человеко-часов и ставки."
      ),
      makeProjectStep(
        rng,
        topic,
        "Что дороже за месяц?",
        moreExpensive ? `Ошибки: ${fmtMoney(errorCost)}` : `Труд: ${fmtMoney(labor)}`,
        [
          moreExpensive ? `Труд: ${fmtMoney(labor)}` : `Ошибки: ${fmtMoney(errorCost)}`,
          "Одинаково",
          "Недостаточно данных",
        ],
        `Труд: ${fmtMoney(labor)}. Ошибки: ${num(errors)} × ${costError} = ${fmtMoney(errorCost)}. ` +
          `Дороже ${moreExpensive ? "ошибки" : "труд"}.`,
        "Сравнивай полные месячные суммы, а не ставку с ценой одной ошибки."
      ),
      makeProjectStep(
        rng,
        topic,
        "На сколько снизится стоимость ошибок, если доля ошибок упадёт на 1 п.п.?",
        fmtMoney(saved),
        [fmtMoney(saved / 2), fmtMoney(saved * 2), fmtMoney(errorCost)],
        `Снижение на 1 п.п. = ${num(lines)} × ${days} × 1% = ${num(lines * days * 0.01)} ошибок. ` +
          `Экономия: ${num(lines * days * 0.01)} × ${costError} = ${fmtMoney(saved)}.`,
        "1 процентный пункт — это 1% от объёма, а не 1 ошибка."
      ),
    ];
    return {
      mode: "project",
      project: {
        title: "Экономика склада",
        columns: ["Показатель", "Значение"],
        rows: [
          ["Строк в день", num(lines)],
          ["Рабочих дней", String(days)],
          ["Человеко-часов в день", String(hours)],
          ["Ставка", `${rate} BYN/час`],
          ["Доля ошибок", `${errorPct}%`],
          ["Стоимость одной ошибки", `${costError} BYN`],
        ],
        steps,
      },
    };
  }

  function projectSubscription(rng) {
    const users = rng.int(2, 10) * 1000;
    const churnPct = rng.int(2, 8);
    const arpu = rng.int(300, 900);
    const cac = rng.int(800, 2500);
    const lost = Math.round(users * (churnPct / 100));
    const ltv = arpu / (churnPct / 100);
    const ratio = ltv / cac;
    const payback = cac / arpu;
    const topic = "Проект: подписка";
    const num = (v) => Math.round(v).toLocaleString("ru-RU");
    const steps = [
      makeProjectStep(
        rng,
        topic,
        "Сколько пользователей уйдёт за месяц?",
        num(lost) + " чел.",
        [num(lost * 2) + " чел.", num(lost / 2) + " чел.", num(users) + " чел."],
        `Ушедшие = пользователи × churn = ${num(users)} × ${churnPct}% = ${num(lost)} чел.`,
        "Churn — это доля, её нужно делить на 100."
      ),
      makeProjectStep(
        rng,
        topic,
        "Какая LTV при таком churn?",
        num(ltv) + " ₽",
        [num(ltv / 2) + " ₽", num(ltv * 2) + " ₽", num(arpu * 12) + " ₽"],
        `LTV ≈ ARPU / churn = ${num(arpu)} / ${(churnPct / 100).toFixed(2)} = ${num(ltv)} ₽. ` +
          `Чем ниже churn, тем дольше живёт клиент.`,
        "LTV через churn — это ARPU, делённый на долю оттока."
      ),
      makeProjectStep(
        rng,
        topic,
        "Какое LTV/CAC?",
        ratio.toFixed(1).replace(".", ",") + "×",
        [(ratio / 2).toFixed(1).replace(".", ",") + "×", (ratio * 2).toFixed(1).replace(".", ",") + "×", (cac / ltv).toFixed(2).replace(".", ",") + "×"],
        `LTV/CAC = ${num(ltv)} / ${num(cac)} = ${ratio.toFixed(1).replace(".", ",")}×. ` +
          `Ориентир: больше 3× — здорово, меньше 1× — привлечение убыточно.`,
        "LTV/CAC — это отношение ценности клиента к стоимости привлечения."
      ),
      makeProjectStep(
        rng,
        topic,
        "За сколько месяцев окупится CAC?",
        payback.toFixed(1).replace(".", ",") + " мес.",
        [(payback / 2).toFixed(1).replace(".", ",") + " мес.", (payback * 2).toFixed(1).replace(".", ",") + " мес.", "12 мес."],
        `Payback = CAC / ARPU = ${num(cac)} / ${num(arpu)} = ${payback.toFixed(1).replace(".", ",")} мес. ` +
          `Это срок, за который клиент возвращает стоимость привлечения.`,
        "Payback — это CAC, делённый на месячную выручку с клиента."
      ),
    ];
    return {
      mode: "project",
      project: {
        title: "Экономика подписки",
        columns: ["Показатель", "Значение"],
        rows: [
          ["Активные пользователи", num(users)],
          ["Churn в месяц", `${churnPct}%`],
          ["ARPU", `${num(arpu)} ₽/мес`],
          ["CAC", `${num(cac)} ₽`],
        ],
        steps,
      },
    };
  }

  function generateProject(rng) {
    return rng.pick([projectFunnel, projectWarehouse, projectSubscription])(rng);
  }

  const caseBuilders = [caseWarehouse, caseSeason, caseShop, casePurchase, caseHiring];

  function generateCase(rng) {
    return rng.pick(caseBuilders)(rng);
  }

  function generate(mode, rng) {
    if (mode === "chart") return generateChart(rng);
    if (mode === "metrics") return generateMetric(rng);
    if (mode === "process") return generateProcess(rng);
    if (mode === "diagrams") return generateDiagram(rng);
    if (mode === "reasoning") return generateReasoning(rng);
    if (mode === "project") return generateProject(rng);
    return generateCase(rng);
  }

  global.AT = global.AT || {};
  global.AT.generateChart = generateChart;
  global.AT.generateMetric = generateMetric;
  global.AT.generateCase = generateCase;
  global.AT.generateProcess = generateProcess;
  global.AT.generateDiagram = generateDiagram;
  global.AT.generateReasoning = generateReasoning;
  global.AT.generateProject = generateProject;
  global.AT.generate = generate;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      generateChart,
      generateMetric,
      generateCase,
      generateProcess,
      generateDiagram,
      generateReasoning,
      generateProject,
      generate,
    };
  }
})(globalThis);
