(function (global) {
  "use strict";

  function formatValue(v) {
    const abs = Math.abs(v);
    if (abs >= 1000000) return (v / 1000000).toFixed(1).replace(".", ",") + " млн";
    if (abs >= 1000) return (v / 1000).toFixed(abs >= 10000 ? 0 : 1).replace(".", ",") + " тыс.";
    if (abs >= 100) return Math.round(v).toString();
    if (abs >= 10) return (Math.round(v * 10) / 10).toString().replace(".", ",");
    return (Math.round(v * 100) / 100).toString().replace(".", ",");
  }

  function formatAxis(value, unit) {
    const abs = Math.abs(value);
    if (unit.includes("%")) {
      return (abs < 10 ? value.toFixed(1) : Math.round(value).toString()).replace(".", ",");
    }
    if (unit.includes("тыс.") || unit.includes("₽") || unit.includes("шт.") || unit.includes("чел.")) {
      return Math.round(value).toLocaleString("ru-RU");
    }
    return formatValue(value);
  }

  function fitCanvas(canvas) {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(global.devicePixelRatio || 1, 2);
    const w = Math.max(280, Math.round(rect.width || 600));
    const h = Math.max(180, Math.round(rect.height || 280));
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }

  function grid(ctx, pad, plotW, plotH, max, min, unit) {
    ctx.font = "11px 'Segoe UI', system-ui, sans-serif";
    ctx.textBaseline = "middle";
    ctx.textAlign = "right";
    for (let g = 0; g <= 4; g++) {
      const y = pad.top + (g / 4) * plotH;
      ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + plotW, y);
      ctx.stroke();
      const value = max - (g / 4) * (max - min);
      ctx.fillStyle = "#7f93ae";
      ctx.fillText(formatAxis(value, unit || ""), pad.left - 10, y);
    }
  }

  function title(ctx, text, x, y) {
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#cfe0f5";
    ctx.font = "600 12px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(text, x, y);
  }

  function drawLine(ctx, w, h, chart, reveal) {
    const pad = { left: 52, right: 18, top: 26, bottom: 28 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;
    const pts = chart.points;
    const finite = pts.filter((p) => p.y !== null && Number.isFinite(p.y));
    let min = Math.min(...finite.map((p) => p.y));
    let max = Math.max(...finite.map((p) => p.y));
    if (min === max) { min -= 1; max += 1; }
    const span = max - min;
    min -= span * 0.12;
    max += span * 0.12;
    const xs = (i) => pad.left + (i / (pts.length - 1)) * plotW;
    const ys = (v) => pad.top + (1 - (v - min) / (max - min)) * plotH;

    grid(ctx, pad, plotW, plotH, max, min, chart.unit);
    title(ctx, `${chart.label}, ${chart.unit}`, pad.left, 6);

    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#647792";
    const step = Math.max(1, Math.ceil((pts.length - 1) / 6));
    for (let i = 0; i < pts.length; i += step) {
      ctx.fillText(String(i + 1), xs(i), pad.top + plotH + 8);
    }

    if (reveal && chart.highlight && chart.highlight.type === "gap") {
      const from = xs(chart.highlight.from);
      const to = xs(chart.highlight.to);
      ctx.fillStyle = "rgba(251, 191, 36, 0.10)";
      ctx.fillRect(from, pad.top, to - from, plotH);
      ctx.strokeStyle = "rgba(251, 191, 36, 0.65)";
      ctx.setLineDash([5, 5]);
      ctx.strokeRect(from, pad.top, to - from, plotH);
      ctx.setLineDash([]);
    }

    // area под непрерывными участками
    let segment = [];
    const flush = () => {
      if (segment.length < 2) { segment = []; return; }
      ctx.beginPath();
      ctx.moveTo(xs(segment[0].x), ys(segment[0].y));
      for (const p of segment) ctx.lineTo(xs(p.x), ys(p.y));
      ctx.lineTo(xs(segment[segment.length - 1].x), pad.top + plotH);
      ctx.lineTo(xs(segment[0].x), pad.top + plotH);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + plotH);
      grad.addColorStop(0, "rgba(94, 234, 212, 0.20)");
      grad.addColorStop(1, "rgba(94, 234, 212, 0.00)");
      ctx.fillStyle = grad;
      ctx.fill();
      segment = [];
    };
    for (const p of pts) {
      if (p.y === null) flush();
      else segment.push(p);
    }
    flush();

    // линия с разрывами
    ctx.beginPath();
    let started = false;
    for (const p of pts) {
      if (p.y === null) { started = false; continue; }
      if (!started) { ctx.moveTo(xs(p.x), ys(p.y)); started = true; }
      else ctx.lineTo(xs(p.x), ys(p.y));
    }
    ctx.strokeStyle = "#5eead4";
    ctx.lineWidth = 2.4;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();

    for (const p of pts) {
      if (p.y === null) continue;
      ctx.beginPath();
      ctx.arc(xs(p.x), ys(p.y), 2.1, 0, Math.PI * 2);
      ctx.fillStyle = "#0b1220";
      ctx.fill();
      ctx.strokeStyle = "#5eead4";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    if (reveal && chart.highlight) {
      const hl = chart.highlight;
      if (hl.type === "point" && typeof hl.index === "number") {
        const p = pts[hl.index];
        if (p && p.y !== null) {
          ctx.beginPath();
          ctx.arc(xs(hl.index), ys(p.y), 9, 0, Math.PI * 2);
          ctx.strokeStyle = "#f87171";
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(xs(hl.index), ys(p.y), 3.5, 0, Math.PI * 2);
          ctx.fillStyle = "#f87171";
          ctx.fill();
        }
      }
      if ((hl.type === "vline" || hl.type === "shift") && typeof hl.index === "number") {
        const x = xs(hl.index);
        ctx.save();
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = "rgba(251, 191, 36, 0.85)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x, pad.top);
        ctx.lineTo(x, pad.top + plotH);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function drawBar(ctx, w, h, chart, reveal) {
    const pad = { left: 52, right: 16, top: 30, bottom: 58 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;
    const max = Math.max(...chart.values);
    grid(ctx, pad, plotW, plotH, max, 0, chart.unit);
    title(ctx, `${chart.label}, ${chart.unit}`, pad.left, 6);

    const n = chart.values.length;
    const slot = plotW / n;
    const bw = slot * 0.52;
    chart.values.forEach((v, i) => {
      const x = pad.left + (i + 0.5) * slot;
      const bh = (v / max) * plotH;
      const y = pad.top + plotH - bh;
      const hot = !reveal || i === chart.highlightIndex;
      ctx.fillStyle = hot ? "#3fa7bf" : "#243653";
      ctx.beginPath();
      ctx.roundRect(x - bw / 2, y, bw, bh, 5);
      ctx.fill();
      ctx.fillStyle = "#cfe0f5";
      ctx.font = "10px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(v.toLocaleString("ru-RU"), x, y - 5);
      ctx.save();
      ctx.translate(x + 3, pad.top + plotH + 16);
      ctx.rotate(-0.45);
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#93a6c2";
      ctx.fillText(chart.categories[i], 0, 0);
      ctx.restore();
    });
  }

  function drawScatter(ctx, w, h, chart, reveal) {
    const pad = { left: 46, right: 18, top: 24, bottom: 46 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;
    const x = (v) => pad.left + (v / 100) * plotW;
    const y = (v) => pad.top + (1 - v / 100) * plotH;

    grid(ctx, pad, plotW, plotH, 100, 0, "");
    title(ctx, `«${chart.yLabel}» и «${chart.xLabel}»`, pad.left, 4);

    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#7f93ae";
    ctx.font = "10px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(chart.xLabel, pad.left + plotW / 2, h - 18);
    ctx.save();
    ctx.translate(12, pad.top + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textBaseline = "middle";
    ctx.fillText(chart.yLabel, 0, 0);
    ctx.restore();

    if (reveal && chart.trend !== "none") {
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = "rgba(251, 191, 36, 0.7)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      if (chart.trend === "positive") {
        ctx.moveTo(x(8), y(12));
        ctx.lineTo(x(92), y(88));
      } else {
        ctx.moveTo(x(8), y(88));
        ctx.lineTo(x(92), y(12));
      }
      ctx.stroke();
      ctx.restore();
    }

    for (const p of chart.points) {
      ctx.beginPath();
      ctx.arc(x(p.x), y(p.y), 3, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(94, 234, 212, 0.7)";
      ctx.fill();
      ctx.strokeStyle = "rgba(94, 234, 212, 0.95)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function drawFunnel(ctx, w, h, chart, reveal) {
    const pad = { left: 24, right: 70, top: 30, bottom: 16 };
    const plotW = w - pad.left - pad.right;
    const max = Math.max(...chart.stages.map((s) => s.value));
    const n = chart.stages.length;
    const rowH = (h - pad.top - pad.bottom) / n;
    title(ctx, `${chart.label}, ${chart.unit}`, pad.left, 6);

    chart.stages.forEach((stage, i) => {
      const bw = (stage.value / max) * plotW;
      const x = pad.left;
      const y = pad.top + i * rowH + rowH * 0.16;
      const bh = rowH * 0.68;
      const hot = !reveal || i === chart.highlightIndex;
      const grad = ctx.createLinearGradient(x, 0, x + bw, 0);
      grad.addColorStop(0, hot ? "rgba(94, 234, 212, 0.85)" : "rgba(36, 54, 83, 0.9)");
      grad.addColorStop(1, hot ? "rgba(96, 165, 250, 0.65)" : "rgba(36, 54, 83, 0.5)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(x, y, Math.max(8, bw), bh, 5);
      ctx.fill();

      ctx.fillStyle = "#e7eef8";
      ctx.font = "600 11px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(stage.name, x + 8, y + bh / 2);

      ctx.fillStyle = "#cfe0f5";
      ctx.font = "11px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(stage.value.toLocaleString("ru-RU") + " " + chart.unit, pad.left + plotW + 8, y + bh / 2);

      if (i < n - 1) {
        const conv = (chart.stages[i + 1].value / stage.value) * 100;
        ctx.fillStyle = "#7f93ae";
        ctx.font = "9px 'Segoe UI', system-ui, sans-serif";
        ctx.textAlign = "left";
        ctx.fillText(`→ ${conv.toFixed(0)}%`, x + 8, y + bh + rowH * 0.16);
      }
    });
  }

  function drawWaterfall(ctx, w, h, chart, reveal) {
    const pad = { left: 60, right: 16, top: 30, bottom: 62 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;
    const cum = [];
    let acc = chart.start;
    for (const f of chart.factors) {
      cum.push(acc);
      acc += f.value;
    }
    cum.push(acc);
    const values = [chart.start, ...chart.factors.map((f) => f.value), chart.end];
    const levels = [0, chart.start, ...cum, chart.end];
    let min = Math.min(...levels);
    let max = Math.max(...levels);
    if (min === max) { min -= 1; max += 1; }
    const span = max - min;
    if (min < 0) min -= span * 0.08;
    else min = 0;
    max += span * 0.08;

    grid(ctx, pad, plotW, plotH, max, min, chart.unit);
    title(ctx, `${chart.label}, ${chart.unit}`, pad.left, 6);

    const n = values.length;
    const slot = plotW / n;
    const bw = slot * 0.56;
    const ys = (v) => pad.top + (1 - (v - min) / (max - min)) * plotH;
    const biggest = chart.factors.reduce((a, b) => (Math.abs(b.value) > Math.abs(a.value) ? b : a));

    // старт
    let x = pad.left + 0.5 * slot;
    let y0 = ys(0);
    let y1 = ys(chart.start);
    ctx.fillStyle = "#3d6f8f";
    ctx.beginPath();
    ctx.roundRect(x - bw / 2, Math.min(y0, y1), bw, Math.max(2, Math.abs(y1 - y0)), 4);
    ctx.fill();
    ctx.fillStyle = "#cfe0f5";
    ctx.font = "10px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(chart.start.toLocaleString("ru-RU"), x, Math.min(y0, y1) - 4);
    ctx.fillStyle = "#93a6c2";
    ctx.textBaseline = "top";
    ctx.fillText("Старт", x, pad.top + plotH + 16);

    chart.factors.forEach((f, i) => {
      x = pad.left + (i + 1.5) * slot;
      const base = cum[i];
      const top = base + f.value;
      const ya = ys(base);
      const yb = ys(top);
      const hot = !reveal || f === biggest;
      ctx.fillStyle = f.value >= 0
        ? (hot ? "rgba(52, 211, 153, 0.85)" : "rgba(52, 211, 153, 0.25)")
        : (hot ? "rgba(248, 113, 113, 0.85)" : "rgba(248, 113, 113, 0.25)");
      ctx.beginPath();
      ctx.roundRect(x - bw / 2, Math.min(ya, yb), bw, Math.max(2, Math.abs(yb - ya)), 4);
      ctx.fill();
      ctx.fillStyle = "#cfe0f5";
      ctx.font = "9.5px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText((f.value > 0 ? "+" : "") + f.value.toLocaleString("ru-RU"), x, Math.min(ya, yb) - 4);
      ctx.save();
      ctx.translate(x + 3, pad.top + plotH + 16);
      ctx.rotate(-0.4);
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#93a6c2";
      ctx.fillText(f.name, 0, 0);
      ctx.restore();
    });

    // итог
    x = pad.left + (n - 0.5) * slot;
    y0 = ys(0);
    y1 = ys(chart.end);
    ctx.fillStyle = "#3d6f8f";
    ctx.beginPath();
    ctx.roundRect(x - bw / 2, Math.min(y0, y1), bw, Math.max(2, Math.abs(y1 - y0)), 4);
    ctx.fill();
    ctx.fillStyle = "#cfe0f5";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(chart.end.toLocaleString("ru-RU"), x, Math.min(y0, y1) - 4);
    ctx.fillStyle = "#93a6c2";
    ctx.textBaseline = "top";
    ctx.fillText("Итог", x, pad.top + plotH + 16);
  }

  function drawChart(canvas, chart, reveal) {
    if (!canvas || !chart) return;
    const { ctx, w, h } = fitCanvas(canvas);
    ctx.clearRect(0, 0, w, h);
    if (chart.type === "bar") drawBar(ctx, w, h, chart, reveal);
    else if (chart.type === "scatter") drawScatter(ctx, w, h, chart, reveal);
    else if (chart.type === "funnel") drawFunnel(ctx, w, h, chart, reveal);
    else if (chart.type === "waterfall") drawWaterfall(ctx, w, h, chart, reveal);
    else drawLine(ctx, w, h, chart, reveal);
  }

  global.AT = global.AT || {};
  global.AT.drawChart = drawChart;
  global.AT.formatValue = formatValue;
})(globalThis);
