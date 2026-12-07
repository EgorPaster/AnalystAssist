(function (global) {
  "use strict";

  function esc(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function wrap(text, max) {
    const words = String(text).split(/\s+/);
    const lines = [];
    let line = "";
    for (const w of words) {
      if ((line + " " + w).trim().length > max && line) {
        lines.push(line);
        line = w;
      } else {
        line = (line + " " + w).trim();
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  function renderIshikawa(el, d, reveal) {
    const W = 940;
    const H = 430;
    const cardsW = 210;
    const cardsH = 86;
    const topY = 8;
    const bottomY = 334;
    const spineY = 214;
    const xs = [30, 250, 470];
    const parts = [];
    parts.push(`<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Диаграмма Исикавы">`);
    parts.push(`<line x1="20" y1="${spineY}" x2="720" y2="${spineY}" stroke="#3a5377" stroke-width="3" stroke-linecap="round"/>`);
    parts.push(`<path d="M 720 ${spineY} l -18 -18 M 720 ${spineY} l -18 18" stroke="#5eead4" stroke-width="3" fill="none"/>`);

    d.categories.forEach((cat, i) => {
      const top = i < 3;
      const x = xs[i % 3];
      const y = top ? topY : bottomY;
      const boneX = x + cardsW / 2;
      parts.push(`<line x1="${boneX}" y1="${spineY}" x2="${boneX}" y2="${top ? y + cardsH : y}" stroke="#35527a" stroke-width="2"/>`);
      const hl = reveal && d.highlightCategory === cat.name;
      parts.push(`<rect x="${x}" y="${y}" width="${cardsW}" height="${cardsH}" rx="10" fill="#142338" stroke="${hl ? "#5eead4" : "#2a3f60"}" stroke-width="${hl ? 2 : 1}"/>`);
      parts.push(`<text x="${x + 12}" y="${y + 20}" fill="${hl ? "#5eead4" : "#cfe0f5"}" font-size="12" font-weight="700" font-family="Segoe UI, sans-serif">${esc(cat.name)}</text>`);
      cat.causes.forEach((cause, j) => {
        const chl = reveal && d.highlightCause === cause;
        parts.push(`<text x="${x + 12}" y="${y + 38 + j * 14}" fill="${chl ? "#fbbf24" : "#9fb2cc"}" font-size="10" font-weight="${chl ? 700 : 400}" font-family="Segoe UI, sans-serif">• ${esc(cause)}</text>`);
      });
    });

    const lines = wrap(d.problem, 22);
    parts.push(`<rect x="720" y="170" width="195" height="88" rx="10" fill="#16263e" stroke="#5eead4" stroke-width="1.5"/>`);
    lines.slice(0, 3).forEach((line, i) => {
      parts.push(`<text x="738" y="${192 + i * 15}" fill="#e7eef8" font-size="12" font-weight="600" font-family="Segoe UI, sans-serif">${esc(line)}</text>`);
    });
    parts.push(`<text x="738" y="244" fill="#7f93ae" font-size="10" font-family="Segoe UI, sans-serif">проблема</text>`);
    parts.push("</svg>");
    el.innerHTML = parts.join("");
  }

  function renderPareto(el, d, reveal) {
    const W = 920;
    const H = 380;
    const pad = { left: 52, right: 52, top: 34, bottom: 78 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;
    const max = Math.max(...d.causes.map((c) => c.value));
    const n = d.causes.length;
    const bw = (plotW / n) * 0.56;
    const parts = [];
    parts.push(`<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Диаграмма Парето">`);

    for (let g = 0; g <= 4; g++) {
      const y = pad.top + (g / 4) * plotH;
      parts.push(`<line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="rgba(148,163,184,0.14)" stroke-width="1"/>`);
      const val = Math.round(max - (g / 4) * max);
      parts.push(`<text x="${pad.left - 10}" y="${y + 4}" fill="#7f93ae" font-size="10" text-anchor="end" font-family="Segoe UI, sans-serif">${val}</text>`);
    }

    d.causes.forEach((c, i) => {
      const x = pad.left + (i + 0.5) * (plotW / n);
      const h = (c.value / max) * plotH;
      const y = pad.top + plotH - h;
      const active = !reveal || i < d.count80;
      parts.push(`<rect x="${x - bw / 2}" y="${y}" width="${bw}" height="${h}" rx="4" fill="${active ? "#3b82a0" : "#243653"}" opacity="${active ? 0.95 : 0.8}"/>`);
      parts.push(`<text x="${x}" y="${y - 6}" fill="#cfe0f5" font-size="10" text-anchor="middle" font-family="Segoe UI, sans-serif">${c.value}</text>`);
      parts.push(`<text transform="translate(${x + 4} ${pad.top + plotH + 18}) rotate(-28)" fill="#93a6c2" font-size="10" text-anchor="end" font-family="Segoe UI, sans-serif">${esc(c.name)}</text>`);
    });

    // 80% line
    const y80 = pad.top + (1 - 0.8) * plotH;
    parts.push(`<line x1="${pad.left}" y1="${y80}" x2="${W - pad.right}" y2="${y80}" stroke="#fbbf24" stroke-width="1.2" stroke-dasharray="5 5" opacity="0.8"/>`);
    parts.push(`<text x="${W - pad.right}" y="${y80 - 6}" fill="#fbbf24" font-size="10" text-anchor="end" font-family="Segoe UI, sans-serif">80%</text>`);

    // cumulative line
    const points = d.cumulative.map((v, i) => {
      const x = pad.left + (i + 0.5) * (plotW / n);
      const y = pad.top + (1 - v / 100) * plotH;
      return [x, y];
    });
    parts.push(`<polyline points="${points.map((p) => p.join(",")).join(" ")}" fill="none" stroke="#5eead4" stroke-width="2"/>`);
    points.forEach((p, i) => {
      parts.push(`<circle cx="${p[0]}" cy="${p[1]}" r="2.4" fill="#0b1220" stroke="#5eead4" stroke-width="1.5"/>`);
      if (reveal && i === d.count80 - 1) {
        parts.push(`<circle cx="${p[0]}" cy="${p[1]}" r="5.5" fill="none" stroke="#fbbf24" stroke-width="2"/>`);
      }
    });

    parts.push(`<text x="${pad.left}" y="18" fill="#cfe0f5" font-size="12" font-weight="600" font-family="Segoe UI, sans-serif">${esc(d.title)}, ${esc(d.unit)}</text>`);
    parts.push("</svg>");
    el.innerHTML = parts.join("");
  }

  function renderMatrix(el, d, reveal) {
    const quadrants = [
      { key: "qw", title: "Быстрые победы", hint: "высокий эффект, низкие усилия" },
      { key: "big", title: "Большие проекты", hint: "высокий эффект, высокие усилия" },
      { key: "fill", title: "Заполнители", hint: "низкий эффект, низкие усилия" },
      { key: "bad", title: "Неблагодарные", hint: "низкий эффект, высокие усилия" },
    ];
    const groups = { qw: [], big: [], fill: [], bad: [] };
    for (const item of d.items) {
      const highImpact = item.impact >= 3;
      const lowEffort = item.effort <= 3;
      const key = highImpact && lowEffort ? "qw" : highImpact ? "big" : lowEffort ? "fill" : "bad";
      groups[key].push(item);
    }

    const html = [];
    html.push(`<div class="matrix-wrap">`);
    html.push(`<div class="matrix-title">${esc(d.title)}</div>`);
    html.push(`<div class="axis axis-y">Эффект ↑</div>`);
    html.push(`<div class="matrix">`);
    for (const q of quadrants) {
      const items = groups[q.key];
      html.push(`<div class="quad q-${q.key}">`);
      html.push(`<div class="quad-head"><b>${q.title}</b><span>${q.hint}</span></div>`);
      html.push(`<div class="chips">`);
      for (const item of items) {
        const hot = reveal && item.name === d.highlight;
        html.push(`<span class="chip${hot ? " hot" : ""}">${esc(item.name)} <i>${item.impact}/${item.effort}</i></span>`);
      }
      html.push(`</div></div>`);
    }
    html.push(`</div>`);
    html.push(`<div class="axis axis-x">Усилия →</div>`);
    html.push(`</div>`);
    el.innerHTML = html.join("");
  }

  function renderWhys(el, d, reveal) {
    const html = [];
    html.push(`<div class="whys">`);
    html.push(`<div class="why-problem">Проблема: ${esc(d.problem)}</div>`);
    d.whys.forEach((why, i) => {
      html.push(`<div class="why-arrow">↓ почему?</div>`);
      html.push(`<div class="why-step"><b>${i + 1}</b><span>${esc(why)}</span></div>`);
    });
    if (reveal) {
      html.push(`<div class="why-arrow">↓ корень</div>`);
      html.push(`<div class="why-root">${esc(d.root)}</div>`);
    } else {
      html.push(`<div class="why-hidden">Корневая причина скрыта до ответа</div>`);
    }
    html.push(`</div>`);
    el.innerHTML = html.join("");
  }

  function renderSipoc(el, d, reveal) {
    const cols = [
      { code: "S", title: "Поставщики", items: d.suppliers },
      { code: "I", title: "Входы", items: d.inputs },
      { code: "P", title: "Процесс", items: d.steps },
      { code: "O", title: "Выходы", items: d.outputs },
      { code: "C", title: "Клиенты", items: d.customers },
    ];
    const html = [];
    html.push(`<div class="sipoc-title">${esc(d.process)}</div>`);
    html.push(`<div class="sipoc">`);
    for (const col of cols) {
      html.push(`<div class="sipoc-col col-${col.code.toLowerCase()}">`);
      html.push(`<div class="sipoc-code">${col.code}</div>`);
      html.push(`<b>${col.title}</b>`);
      html.push(`<ul>${col.items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`);
      html.push(`</div>`);
    }
    html.push(`</div>`);
    el.innerHTML = html.join("");
  }

  function renderSwimlane(el, d, reveal) {
    const roles = [...new Set(d.flow.map((f) => f.role))];
    const n = d.flow.length;
    const html = [];
    html.push(`<div class="sipoc-title">${esc(d.process)}</div>`);
    html.push(`<div class="swimlane-scroll"><div class="swimlane" style="--n:${n}">`);
    html.push(`<div class="lane-corner"></div>`);
    for (let i = 0; i < n; i++) html.push(`<div class="lane-col">${i + 1}</div>`);
    roles.forEach((role) => {
      html.push(`<div class="lane-name">${esc(role)}</div>`);
      for (let i = 0; i < n; i++) {
        const f = d.flow[i];
        if (f.role !== role) {
          html.push(`<div class="lane-cell"></div>`);
        } else {
          const handoff = reveal && i > 0 && d.flow[i - 1].role !== role;
          html.push(
            `<div class="lane-cell"><span class="lane-step${handoff ? " handoff" : ""}">${esc(f.step)}</span></div>`
          );
        }
      }
    });
    html.push(`</div></div>`);
    el.innerHTML = html.join("");
  }

  function renderDiagram(el, diagram, reveal) {
    if (!el || !diagram) return;
    if (diagram.type === "ishikawa") renderIshikawa(el, diagram, reveal);
    else if (diagram.type === "pareto") renderPareto(el, diagram, reveal);
    else if (diagram.type === "matrix") renderMatrix(el, diagram, reveal);
    else if (diagram.type === "whys") renderWhys(el, diagram, reveal);
    else if (diagram.type === "sipoc") renderSipoc(el, diagram, reveal);
    else if (diagram.type === "swimlane") renderSwimlane(el, diagram, reveal);
  }

  global.AT = global.AT || {};
  global.AT.renderDiagram = renderDiagram;
})(globalThis);
