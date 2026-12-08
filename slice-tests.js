import * as d3 from "d3";

// Slice Tests DSL → SVG renderer.
//
// Grammar:
//   sliceTests
//       test["<Title>"]
//           given
//               domainEvent["<Label>"]
//               domainEvent["<Label>"] {
//                   field1: type
//                   field2: type = <example>   (sliceTests-only: an example
//                                                value that makes the test
//                                                case concrete and feeds code
//                                                generation as a fixture)
//               }
//               readModel["<Label>"]
//               clock["<Label>"] {    (sliceTests-only: the time the test
//                   date: date = <d>    runs at, e.g. clock["Today"]. For a
//               }                       decision that depends on the current
//                                       date or time, which no event carries.
//                                       Use `time: timestamp = <t>` instead
//                                       when the time of day matters)
//               response["<Label>"] { (sliceTests-only: the reply an outside
//                   approved: boolean = true   request/reply service gives
//               }                       the decision, e.g. a payment
//                                       gateway's answer to an authorization.
//                                       Code generation reads it as a stub of
//                                       that service)
//               ...
//           when                       (optional — omit for state-view tests)
//               command["<Label>"]
//           then
//               domainEvent["<Label>"]
//               error["<Message>"]    (expected rejection — code-gen maps
//                                       to throwing a domain exception)
//               none["<Message>"]     (expected EMPTY result — the query the
//                                       slice describes matched no rows. Not
//                                       a rejection: nothing went wrong, there
//                                       is simply nothing to show)
//               ...
//
//   Any other line inside given/when/then (a misspelled kind, a missing
//   bracket) renders as a dashed red "Unrecognized" item showing the raw line,
//   so a mistake is visible where it stands. Lines starting with `#` are
//   comments and are skipped.
//
//   `then` lists the complete set of outcomes, so a `then` with no items
//   asserts that nothing was emitted and nothing failed (an idempotent no-op).
//
// Each test renders as a self-contained card with its own Given / When / Then
// row labels on the left and items stacked horizontally to the right. Items
// can carry an optional brace-delimited data section listing typed fields,
// using the same syntax as the eventModel chart type, with one sliceTests-only
// extension: a field may carry an example value (`name: type = value`), which
// renders value-forward (`name = value`) and demonstrates the concrete case.
// Tests grid-pack into
// rows that fill the target width (read from the container's clientWidth at
// render time, defaulting to 1200). Item kinds match the event-model DSL
// (domainEvent, externalEvent, command, readModel, automation, ui) and
// inherit the same colors and shapes; `error` is a sliceTests-only kind
// rendered as a red box.

// If `src` is a markdown document containing the DSL inside a fenced code
// block, return just the block's body. Otherwise return src unchanged.
function extractFromMarkdown(src, keyword) {
  const firstNonEmpty = src.split(/\r?\n/).find((l) => l.trim().length > 0);
  if (firstNonEmpty && new RegExp(`^${keyword}\\b`).test(firstNonEmpty.trim())) {
    return src;
  }
  const re = /```(?:[\w-]+)?[\t ]*\r?\n([\s\S]*?)```/g;
  let m;
  while ((m = re.exec(src)) !== null) {
    if (new RegExp(`^\\s*${keyword}\\b`).test(m[1])) return m[1];
  }
  return src;
}

function parseSliceTests(src) {
  src = extractFromMarkdown(src, "sliceTests");
  // The optional id between the kind and the label is the item's stable,
  // machine-branchable code. It matters on `error`: the code is what reaches a
  // client (and what a generated exception type derives from), while the label
  // is prose that can be reworded or translated without breaking anyone.
  // All-hyphen, e.g. error guest-already-registered["..."].
  const itemRe =
    /^(domainEvent|externalEvent|command|readModel|automation|ui|error|none|clock|response)(?:\s+([a-z][a-z0-9-]*))?\s*\["([^"]*)"\]\s*(\{)?\s*$/;
  // name: type            (type only, as in eventModel)
  // name: type = value     (sliceTests-only example value; value is the raw
  //                         text after `=`, e.g. 101, "a1b2", 2026-08-10, true)
  const fieldRe = /^(\w+)\s*:\s*(\w+)\s*(?:=\s*(.+?))?\s*$/;
  const testRe = /^test\s*\["([^"]*)"\]\s*$/;
  const lines = src.split(/\r?\n/);
  const indentOf = (raw) => raw.match(/^[\t ]*/)[0].length;

  const tests = [];
  let i = 0;
  while (i < lines.length) {
    const raw = lines[i];
    const line = raw.trim();
    if (!line || line === "sliceTests") { i++; continue; }

    const tm = line.match(testRe);
    if (tm) {
      const test = { title: tm[1] || "", given: [], when: [], then: [] };
      const testIndent = indentOf(raw);
      i++;
      let section = null;
      while (i < lines.length) {
        const r = lines[i];
        const l = r.trim();
        if (!l) { i++; continue; }
        if (indentOf(r) <= testIndent) break;
        if (l === "given" || l === "when" || l === "then") {
          section = l;
          i++;
          continue;
        }
        const im = l.match(itemRe);
        if (im && section) {
          const [, kind, code, label, openBrace] = im;
          const fields = [];
          i++;
          if (openBrace) {
            while (i < lines.length) {
              const fl = lines[i].trim();
              i++;
              if (fl === "}") break;
              const fm = fl.match(fieldRe);
              if (fm) fields.push({ name: fm[1], type: fm[2], value: fm[3] });
            }
          }
          test[section].push({ kind, code: code ?? null, label, fields });
          continue;
        }
        // Anything else inside a section is a mistake: a misspelled kind
        // (`domianEvent[...]`), a kind this parser doesn't know, or a missing
        // bracket. Show it where it stands as an `unknown` item carrying the
        // raw line, rather than dropping it, so a typo can't silently remove an
        // item from a test. Comment lines (`# ...`) are still skipped, and a
        // brace block after the line is consumed so its fields aren't misread.
        if (section && !l.startsWith("#")) {
          const fields = [];
          i++;
          if (l.endsWith("{")) {
            while (i < lines.length) {
              const fl = lines[i].trim();
              i++;
              if (fl === "}") break;
              const fm = fl.match(fieldRe);
              if (fm) fields.push({ name: fm[1], type: fm[2], value: fm[3] });
            }
          }
          const rawLine = l.replace(/\s*\{$/, "");
          test[section].push({ kind: "unknown", code: null, label: `Unrecognized: ${rawLine}`, raw: rawLine, fields });
          continue;
        }
        i++;
      }
      tests.push(test);
      continue;
    }
    i++;
  }
  return { tests };
}

// The text shown for a data-section field. Value-forward: when an example
// value is present, show `name = value` (concrete, demonstrates the case);
// otherwise fall back to `name: type` (the abstract shape). Used by both the
// width sizing in layout and the drawing pass so they never diverge.
function fieldLabel(f) {
  return f.value != null && f.value !== ""
    ? `${f.name} = ${f.value}`
    : `${f.name}: ${f.type}`;
}

function layoutSliceTests(model, options = {}) {
  const TARGET_W      = Math.max(360, options.targetWidth || 1200);

  const ITEM_W_MIN    = 110;
  const ITEM_H_BASE   = 56;
  const FIELD_LINE_H  = 16;
  const ITEM_GAP      = 10;
  const ROW_LABEL_W   = 64;
  const TEST_TITLE_H  = 32;
  const TITLE_CHAR_W  = 8;   // approx px per char at 16px/600 (title font)
  const TITLE_LINE_H  = 20;
  const TITLE_MAX_W   = 260; // cap on how wide a long title alone widens a card
  const TEST_PAD      = 16;
  const ROW_PAD       = 10;
  const TEST_GAP      = 24;
  const MARGIN        = 20;
  const LABEL_CHAR_W  = 7;
  const FIELD_CHAR_W  = 6;
  const FIELD_PAD     = 20;

  // Per-item height: heading section (ITEM_H_BASE) plus an optional fields
  // section sized to the number of typed fields, mirroring event-model.
  const itemHOf = (it) => {
    if (!it.fields || it.fields.length === 0) return ITEM_H_BASE;
    return ITEM_H_BASE + it.fields.length * FIELD_LINE_H + 4;
  };

  // Per test, compute its OWN size based on its content. Each test card is
  // sized to fit just what it contains — no uniform sizing across tests.
  const tests = model.tests.map((t) => {
    const allItems = [...t.given, ...t.when, ...t.then];

    // Item width = max(label width, widest field "name: type")
    let itemW = ITEM_W_MIN;
    for (const it of allItems) {
      const lines = wrapLabel(it.label, 14);
      const longest = Math.max(...lines.map((s) => s.length), 0);
      const w = longest * LABEL_CHAR_W + 24;
      if (w > itemW) itemW = w;
      if (it.fields && it.fields.length > 0) {
        for (const f of it.fields) {
          const fw = fieldLabel(f).length * FIELD_CHAR_W + FIELD_PAD;
          if (fw > itemW) itemW = fw;
        }
      }
    }

    // Per-row height = max item height in that row (plus padding).
    const rowItemMaxH = (items) =>
      items.length === 0
        ? ITEM_H_BASE
        : Math.max(...items.map(itemHOf));
    const givenRowH = rowItemMaxH(t.given) + ROW_PAD * 2;
    const whenRowH  = rowItemMaxH(t.when)  + ROW_PAD * 2;
    const thenRowH  = rowItemMaxH(t.then)  + ROW_PAD * 2;

    const maxItems = Math.max(t.given.length, t.when.length, t.then.length, 1);
    const cellW = maxItems * itemW + (maxItems - 1) * ITEM_GAP;
    const contentW = TEST_PAD * 2 + ROW_LABEL_W + cellW;

    // The card must also be wide enough for its title. Let a long title widen
    // the card up to TITLE_MAX_W, then wrap the remainder onto extra lines so
    // it stays inside the card instead of overflowing into neighboring tests.
    const titleFullW = (t.title || "").length * TITLE_CHAR_W + TEST_PAD * 2;
    const w = Math.max(contentW, Math.min(titleFullW, TITLE_MAX_W));
    const titleMaxChars = Math.max(6, Math.floor((w - TEST_PAD * 2) / TITLE_CHAR_W));
    const titleLines = wrapLabel(t.title, titleMaxChars);
    const titleH = Math.max(TEST_TITLE_H, titleLines.length * TITLE_LINE_H + 8);

    const h = TEST_PAD * 2 + titleH + givenRowH + whenRowH + thenRowH;

    return {
      ...t,
      itemW,
      maxItems,
      cellW,
      w,
      h,
      titleLines,
      titleH,
      rowHs: { given: givenRowH, when: whenRowH, then: thenRowH },
    };
  });

  // Flex-wrap pack: place each test left-to-right; if the next test would
  // overflow the available width, wrap to a new row.
  const usableW = TARGET_W - MARGIN * 2;
  const grid = [[]];
  let rowW = 0;
  for (const t of tests) {
    const proposedW = rowW === 0 ? t.w : rowW + TEST_GAP + t.w;
    if (rowW > 0 && proposedW > usableW) {
      grid.push([t]);
      rowW = t.w;
    } else {
      grid[grid.length - 1].push(t);
      rowW = proposedW;
    }
  }

  // Position each test (x,y), with each grid row's height = max test height.
  let cursorY = MARGIN;
  let widestRowW = 0;
  for (const row of grid) {
    let cursorX = MARGIN;
    let rowMaxH = 0;
    for (const t of row) {
      t.x = cursorX;
      t.y = cursorY;
      cursorX += t.w + TEST_GAP;
      if (t.h > rowMaxH) rowMaxH = t.h;
    }
    const rowEnd = cursorX - TEST_GAP;
    if (rowEnd > widestRowW) widestRowW = rowEnd;
    cursorY += rowMaxH + TEST_GAP;
  }
  cursorY -= TEST_GAP;

  const totalW = widestRowW + MARGIN;
  const totalH = cursorY + MARGIN;

  // Compute internal positions for each test now that x,y are set.
  for (const t of tests) {
    const titleY = t.y + TEST_PAD;
    const givenY = titleY + t.titleH;
    const whenY  = givenY + t.rowHs.given;
    const thenY  = whenY  + t.rowHs.when;
    const cellX  = t.x + TEST_PAD + ROW_LABEL_W;

    t.titleY = titleY;
    t.labels = {
      x: t.x + TEST_PAD,
      given: givenY + t.rowHs.given / 2,
      when:  whenY  + t.rowHs.when  / 2,
      then:  thenY  + t.rowHs.then  / 2,
    };
    t.rows = {
      given: positionItems(t.given, cellX, t.cellW, givenY + ROW_PAD, t.itemW, ITEM_GAP, itemHOf),
      when:  positionItems(t.when,  cellX, t.cellW, whenY  + ROW_PAD, t.itemW, ITEM_GAP, itemHOf),
      then:  positionItems(t.then,  cellX, t.cellW, thenY  + ROW_PAD, t.itemW, ITEM_GAP, itemHOf),
    };
  }

  return { tests, totalW, totalH };
}

function positionItems(items, colX, colW, y, itemW, gap, itemHOf) {
  if (items.length === 0) return [];
  const stacked = items.length * itemW + (items.length - 1) * gap;
  const startX = colX + (colW - stacked) / 2;
  return items.map((item, i) => ({
    ...item,
    x: startX + i * (itemW + gap),
    y,
    w: itemW,
    h: itemHOf(item),
  }));
}

const ITEM_STYLES = {
  domainEvent:   { fill: "#fb923c", stroke: "#7c2d12", rx: 4 },
  externalEvent: { fill: "#fbf3a8", stroke: "#854d0e", rx: 4 },
  command:       { fill: "#60a5fa", stroke: "#1e3a8a", rx: 4 },
  readModel:     { fill: "#86efac", stroke: "#14532d", rx: 14 },
  automation:    { fill: "#ffffff", stroke: "#475569", rx: 4, dash: "4 2" },
  ui:            { fill: "#ffffff", stroke: "#475569", rx: 4 },
  error:         { fill: "#f87171", stroke: "#7f1d1d", rx: 4 },
  // An empty result is an outcome, not a failure: same neutral grey as a
  // wireframe, dashed to read as "nothing here" rather than a thing.
  none:          { fill: "#f1f5f9", stroke: "#94a3b8", rx: 4, dash: "4 2" },
  // The time a test runs at: a precondition, not a fact anyone recorded, so
  // it takes its own colour rather than borrowing an event's.
  clock:         { fill: "#ddd6fe", stroke: "#4c1d95", rx: 4 },
  // An outside service's reply: like the clock, an input the decision is
  // given rather than a fact in the event store, so it gets its own colour.
  response:      { fill: "#a5f3fc", stroke: "#155e75", rx: 4 },
  // A line the parser didn't recognise, drawn where it stands so a typo is
  // visible instead of silently dropped. Not something an author writes.
  unknown:       { fill: "#ffffff", stroke: "#dc2626", rx: 4, dash: "4 2" },
};

const ITEM_H_BASE_RENDER = 56;
const FIELD_LINE_H_RENDER = 16;
const TITLE_LINE_H_RENDER = 20; // must match TITLE_LINE_H in layoutSliceTests

export function renderSliceTests(src, target) {
  const model = parseSliceTests(src);
  const node = typeof target === "string" ? document.querySelector(target) : target;
  const targetWidth = (node && (node.clientWidth || node.getBoundingClientRect().width)) || 1200;
  const layout = layoutSliceTests(model, { targetWidth });

  const root = d3.select(node);
  root.selectAll("svg").remove();

  const svg = root
    .append("svg")
    .attr("xmlns", "http://www.w3.org/2000/svg")
    .attr("width", layout.totalW)
    .attr("height", layout.totalH)
    .attr("viewBox", `0 0 ${layout.totalW} ${layout.totalH}`)
    .attr("font-family", "system-ui, -apple-system, sans-serif")
    .attr("font-size", 12);

  drawInto(svg, model, layout);
  return { svg: svg.node(), model, layout };
}

export function drawInto(svg, model, L) {
  svg.selectAll("*").remove();
  const gTests = svg.append("g").attr("class", "tests");

  for (const t of L.tests) {
    const gTest = gTests.append("g").attr("class", "test");

    // Card boundary so each test reads as its own container.
    gTest
      .append("rect")
      .attr("class", "test-card")
      .attr("x", t.x)
      .attr("y", t.y)
      .attr("width", t.w)
      .attr("height", t.h)
      .attr("rx", 8)
      .attr("ry", 8)
      .attr("fill", "#ffffff")
      .attr("stroke", "#e5e7eb")
      .attr("stroke-width", 1);

    // Test title (centered above the row labels and item cells). Wrapped to
    // the card width in layout, so render each line and center the block
    // vertically within the reserved title band.
    const titleLines = t.titleLines && t.titleLines.length ? t.titleLines : [t.title];
    const titleBlockY =
      t.titleY + t.titleH / 2 - ((titleLines.length - 1) * TITLE_LINE_H_RENDER) / 2;
    gTest
      .append("text")
      .attr("text-anchor", "middle")
      .attr("font-size", 16)
      .attr("font-weight", 600)
      .attr("fill", "#0f172a")
      .selectAll("tspan")
      .data(titleLines)
      .join("tspan")
        .attr("x", t.x + t.w / 2)
        .attr("y", (_, i) => titleBlockY + i * TITLE_LINE_H_RENDER)
        .attr("dominant-baseline", "middle")
        .text((d) => d);

    // Row labels: each test owns its Given / When / Then labels.
    const rowLabels = [
      { text: "Given", y: t.labels.given },
      { text: "When",  y: t.labels.when },
      { text: "Then",  y: t.labels.then },
    ];
    gTest
      .selectAll("text.row-label")
      .data(rowLabels)
      .join("text")
        .attr("class", "row-label")
        .attr("x", t.labels.x)
        .attr("y", (d) => d.y)
        .attr("dominant-baseline", "middle")
        .attr("font-size", 14)
        .attr("font-weight", 500)
        .attr("fill", "#374151")
        .text((d) => d.text);

    // Items in each row.
    for (const sectionKey of ["given", "when", "then"]) {
      for (const item of t.rows[sectionKey]) {
        drawItem(gTest, item);
      }
    }
  }
}

function drawItem(g, item) {
  const style = ITEM_STYLES[item.kind] || ITEM_STYLES.domainEvent;
  const node = g.append("g").attr("class", `item item-${item.kind}`);
  const hasFields = item.fields && item.fields.length > 0;

  // Item rect spans the full height (heading + optional fields section).
  node
    .append("rect")
    .attr("x", item.x)
    .attr("y", item.y)
    .attr("width", item.w)
    .attr("height", item.h)
    .attr("rx", style.rx)
    .attr("ry", style.rx)
    .attr("fill", style.fill)
    .attr("stroke", style.stroke)
    .attr("stroke-width", 1.5)
    .attr("stroke-dasharray", style.dash || null);

  // Label centered in the heading section (or the whole rect if no fields).
  const headH = hasFields ? ITEM_H_BASE_RENDER : item.h;
  const lines = wrapLabel(item.label, 14);
  const lineH = 14;
  const startY = item.y + headH / 2 - ((lines.length - 1) * lineH) / 2;
  const text = node
    .append("text")
    .attr("text-anchor", "middle")
    .attr("fill", "#0f172a")
    .attr("font-size", 12);
  text
    .selectAll("tspan")
    .data(lines)
    .join("tspan")
      .attr("x", item.x + item.w / 2)
      .attr("y", (_, i) => startY + i * lineH)
      .attr("dominant-baseline", "middle")
      .text((d) => d);

  if (!hasFields) return;

  // Divider between heading and fields.
  node
    .append("line")
    .attr("x1", item.x)
    .attr("y1", item.y + ITEM_H_BASE_RENDER)
    .attr("x2", item.x + item.w)
    .attr("y2", item.y + ITEM_H_BASE_RENDER)
    .attr("stroke", style.stroke)
    .attr("stroke-width", 1);

  // Field text lines.
  item.fields.forEach((f, i) => {
    node
      .append("text")
      .attr("x", item.x + 8)
      .attr("y", item.y + ITEM_H_BASE_RENDER + 4 + (i + 1) * FIELD_LINE_H_RENDER - 3)
      .attr("fill", "#374151")
      .attr("font-size", 10)
      .text(fieldLabel(f));
  });
}

function wrapLabel(text, maxChars) {
  const words = (text || "").split(/\s+/);
  const lines = [];
  let cur = "";
  for (const w of words) {
    if (!cur) cur = w;
    else if ((cur + " " + w).length <= maxChars) cur += " " + w;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}

export { parseSliceTests, layoutSliceTests };
