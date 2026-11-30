import { describe, expect, it } from "vitest";
import {
  mixHex,
  renderAreaChart,
  renderBarChart,
  renderGanttChart,
  renderHeatmap,
  renderLineChart,
  renderPieChart,
  renderScatterChart,
  renderSeriesChart,
} from "@folio/render/chart";
import type { QueryResult } from "@folio/engine/query";

function result(rows: [string, number][]): QueryResult {
  return { columns: ["region", "growth"], rows };
}

/** Rect elements as [y, height] pairs, rounded. */
function rects(svg: string): [number, number][] {
  const out: [number, number][] = [];
  for (const m of svg.matchAll(/<rect [^>]*\/>/g) ?? []) {
    const y = Number(/y="([^"]+)"/.exec(m[0])?.[1]);
    const h = Number(/height="([^"]+)"/.exec(m[0])?.[1]);
    out.push([y, h]);
  }
  return out;
}

describe("renderBarChart", () => {
  it("positive-only charts keep a zero baseline at the bottom", () => {
    const svg = renderBarChart(
      result([
        ["a", 10],
        ["b", 20],
      ]),
    ).svg;
    expect(svg).not.toContain('stroke="#8b949e"'); // no separate zero line
    const bars = rects(svg);
    expect(bars.length).toBe(2);
    // The taller bar has a smaller y (further from the bottom).
    expect(bars[1]?.[0]).toBeLessThan(bars[0]?.[0] ?? 0);
  });

  it("negative values hang below a visible zero baseline", () => {
    const svg = renderBarChart(
      result([
        ["a", 20],
        ["b", -10],
      ]),
    ).svg;
    // The domain extends below zero: a negative axis label exists.
    expect(svg).toMatch(/>-1\d*</);
    // A zero baseline is drawn.
    expect(svg).toContain('stroke="#8b949e"');
    const bars = rects(svg);
    expect(bars.length).toBe(2);
    const [posY, posH] = bars[0] ?? [0, 0];
    const [negY, negH] = bars[1] ?? [0, 0];
    // The positive bar ends where the negative bar begins.
    expect(posY + posH).toBeCloseTo(negY, 5);
    expect(negH).toBeGreaterThan(0);
    expect(negY).toBeGreaterThan(posY);
  });

  it("all-negative charts still show bars with the zero line at top", () => {
    const svg = renderBarChart(
      result([
        ["a", -5],
        ["b", -12],
      ]),
    ).svg;
    const bars = rects(svg);
    expect(bars[1]?.[1]).toBeGreaterThan(bars[0]?.[1] ?? 0);
    expect(bars.every(([, h]) => h > 0)).toBe(true);
  });
});

describe("renderPieChart", () => {
  it("draws one slice per row with percentage labels", () => {
    const svg = renderPieChart(
      result([
        ["a", 1],
        ["b", 2],
        ["c", 3],
      ]),
    ).svg;
    expect((svg.match(/<path /g) ?? []).length).toBe(3);
    expect(svg).toContain("a 17%");
    expect(svg).toContain("c 50%");
  });

  it("punches out the center for donuts", () => {
    const svg = renderPieChart(result([["a", 1]]), true).svg;
    expect(svg).toContain('<circle cx="320" cy="150"');
  });

  it("negative values are an error, not a backwards slice", () => {
    expect(() =>
      renderPieChart(
        result([
          ["a", 1],
          ["b", -2],
        ]),
      ),
    ).toThrow(/non-negative/);
  });

  it("an empty or zero-total pie is an error", () => {
    expect(() => renderPieChart(result([]))).toThrow(/at least one row/);
    expect(() =>
      renderPieChart(
        result([
          ["a", 0],
          ["b", 0],
        ]),
      ),
    ).toThrow(/positive total/);
  });
});

describe("renderAreaChart", () => {
  it("fills the polygon down to the zero baseline", () => {
    const svg = renderAreaChart(
      result([
        ["a", 10],
        ["b", 20],
      ]),
    ).svg;
    expect(svg).toContain("<polygon");
    expect(svg).toContain("<polyline");
  });
});

describe("renderScatterChart", () => {
  it("draws a point per row on numeric axes", () => {
    const svg = renderScatterChart(
      result([
        [1, 10],
        [2, 20],
      ] as unknown as [string, number][]),
    ).svg;
    expect((svg.match(/<circle /g) ?? []).length).toBe(2);
  });

  it("non-numeric columns are an error", () => {
    expect(() =>
      renderScatterChart(
        result([
          ["a", 1],
          ["b", 2],
        ]),
      ),
    ).toThrow(/two numeric/);
  });
});

describe("renderHeatmap", () => {
  const grid = (rows: [string, string, number][]): QueryResult => ({
    columns: ["hour", "dow", "posts"],
    rows,
  });
  const style = {
    paper: "#ffffff",
    accent: "#2b5d94",
    text: "#1f2328",
    textMuted: "#57606a",
    grid: "#e6e8eb",
    seriesName: "posts",
    xTitle: "hour",
    yTitle: "dow",
  };

  it("draws one cell per x/y combination; repeated pairs sum", () => {
    const svg = renderHeatmap(
      grid([
        ["0", "0", 2],
        ["0", "1", 5],
        ["1", "0", 3],
        ["1", "0", 4], // repeated pair sums to 7
      ]),
      style,
    ).svg;
    expect((svg.match(/class="heat-cell"/g) ?? []).length).toBe(3);
    // The whole matrix is drawn as gaps first: 2x2 cells.
    expect((svg.match(/class="heat-gap"/g) ?? []).length).toBe(4);
    // The summed cell's tooltip reads 7.
    expect(svg).toContain("1, 0: 7");
  });

  it("orders numeric axes numerically, text axes in first appearance", () => {
    const svg = renderHeatmap(
      grid([
        ["10", "b", 1],
        ["2", "a", 2],
        ["1", "b", 3],
      ]),
      style,
    ).svg;
    // x labels 1, 2, 10 appear in numeric order along the axis.
    const xTicks = [...svg.matchAll(/class="x-tick"[^>]*>([^<]*)</g)].map(
      (m) => m[1],
    );
    expect(xTicks).toEqual(["1", "2", "10"]);
    // y labels: first appearance (b before a).
    const yTicks = [...svg.matchAll(/class="tick-y"[^>]*>([^<]*)</g)]
      .map((m) => m[1])
      .filter((t) => t === "a" || t === "b");
    expect(yTicks).toEqual(["b", "a"]);
  });

  it("colors run the theme ramp: max cell is the accent, min is accent-18%-into-paper", () => {
    const svg = renderHeatmap(
      grid([
        ["0", "0", 1],
        ["1", "0", 9],
      ]),
      style,
    ).svg;
    expect(svg).toContain('fill="#2b5d94"'); // max = accent
    expect(svg).toContain(`fill="${mixHex("#ffffff", "#2b5d94", 0.18)}"`); // min
    // The legend names the value column and its extremes.
    expect(svg).toContain(">posts</text>");
    expect(svg).toContain(">1</text>");
    expect(svg).toContain(">9</text>");
  });

  it("labels cell values when they fit, omits them when the cells are small", () => {
    const few = renderHeatmap(
      grid([
        ["a", "x", 3],
        ["b", "x", 4],
      ]),
      style,
    ).svg;
    expect((few.match(/class="v-label"/g) ?? []).length).toBe(2);
    // 24 x 7 cells: too small for labels.
    const dense = renderHeatmap(
      grid(
        Array.from({ length: 24 }, (_, h) => [String(h), "0", h]) as [
          string,
          string,
          number,
        ][],
      ),
      style,
    ).svg;
    expect(dense).not.toContain('class="v-label"');
  });

  it("a blank value is a gap cell, never a zero", () => {
    const svg = renderHeatmap(
      grid([
        ["0", "0", 5],
        ["1", "0", Number.NaN as unknown as number],
      ]),
      style,
    ).svg;
    expect((svg.match(/class="heat-cell"/g) ?? []).length).toBe(1);
    expect((svg.match(/class="heat-gap"/g) ?? []).length).toBe(2);
  });

  it("percent values label as percentages, matching the table", () => {
    const svg = renderHeatmap(grid([["a", "x", 0.216]]), {
      ...style,
      valueFormat: "percent",
    }).svg;
    expect(svg).toContain("21.6%");
  });

  it("wrong column count is a visible error, not a broken render", () => {
    expect(() =>
      renderHeatmap({ columns: ["a", "b"], rows: [["a", 1]] }, style),
    ).toThrow(/three columns/);
  });

  it("axis titles name both category columns", () => {
    const svg = renderHeatmap(grid([["a", "x", 1]]), style).svg;
    expect(svg).toContain(">hour</text>");
    expect(svg).toContain(">dow</text>");
  });
});

describe("dense-data rendering (the clumping fix)", () => {
  // 24 monthly points: the imported-data report case.
  const dense: QueryResult = {
    columns: ["month", "v"],
    rows: Array.from({ length: 24 }, (_, i) => [
      `2024-${String((i % 12) + 1).padStart(2, "0")}`,
      10 + i,
    ]),
  };

  it("x tick labels thin to at most eight (plus the last)", () => {
    const svg = renderLineChart(dense).svg;
    const ticks = svg.match(/class="x-tick"/g) ?? [];
    expect(ticks.length).toBeLessThanOrEqual(8);
    // The last point is always labeled.
    expect(svg).toContain("2024-12");
  });

  it("dense lines label only extremes and the last point", () => {
    const svg = renderLineChart(dense).svg;
    const labels = svg.match(/class="v-label"/g) ?? [];
    expect(labels.length).toBeLessThanOrEqual(3);
    // 33 is the maximum (the last point), labeled bold.
    expect(svg).toContain('font-weight="600"');
  });

  it("sparse series keep every label", () => {
    const svg = renderLineChart(
      result([
        ["a", 1],
        ["b", 2],
        ["c", 3],
      ]),
    ).svg;
    expect((svg.match(/class="v-label"/g) ?? []).length).toBe(3);
  });

  it("sparse series keep a marker on every point", () => {
    const svg = renderLineChart(
      result([
        ["a", 1],
        ["b", 2],
        ["c", 3],
      ]),
    ).svg;
    expect((svg.match(/<circle /g) ?? []).length).toBe(3);
  });

  it("dense series mark only their labelled points", () => {
    // 128 points: a marker per point is a bead necklace, not a
    // line. Markers land only where a value is labelled (<= 8).
    const many: QueryResult = {
      columns: ["n", "v"],
      rows: Array.from({ length: 128 }, (_, i) => [String(i), Math.sin(i / 8)]),
    };
    const svg = renderLineChart(many).svg;
    const markers = svg.match(/<circle /g) ?? [];
    expect(markers.length).toBeGreaterThan(0);
    expect(markers.length).toBeLessThanOrEqual(8);
    // The curve itself still covers every point.
    expect((svg.match(/<polyline /g) ?? []).length).toBe(1);
  });

  it("a dated axis reads in years (or months), never clipped ISO", () => {
    const monthly: QueryResult = {
      columns: ["date", "rate"],
      rows: Array.from({ length: 120 }, (_, i) => [
        `${String(2000 + Math.floor(i / 12))}-${String((i % 12) + 1).padStart(2, "0")}-01`,
        5 + Math.sin(i / 10),
      ]),
    };
    const svg = renderLineChart(monthly).svg;
    const ticks = [...svg.matchAll(/class="x-tick"[^>]*>([^<]*)</g)].map(
      (m) => m[1],
    );
    expect(ticks[0]).toBe("2000");
    expect(ticks.every((t) => /^\d{4}$/.test(t ?? ""))).toBe(true);
    // The last tick ends at its point instead of running off the edge.
    expect(svg).toMatch(/text-anchor="end" font-size="11"[^>]*>2009</);
    const year: QueryResult = {
      columns: ["date", "v"],
      rows: [
        ["2024-01-01", 1],
        ["2025-06-01", 2],
      ],
    };
    expect(renderLineChart(year).svg).toContain(">Jan 2024<");
  });

  it("axis titles name the columns, with the unit", () => {
    const svg = renderLineChart(dense, {
      xTitle: "month",
      yTitle: "revenue (£k)",
    }).svg;
    expect(svg).toContain('class="axis-title"');
    expect(svg).toContain("revenue (£k)");
  });

  it("the series color comes from the style", () => {
    const svg = renderLineChart(dense, { color: "#1c3f60" }).svg;
    expect(svg).toContain('stroke="#1c3f60"');
  });

  it("the line's gradient fill is unique per chart", () => {
    const a = renderLineChart(dense).svg;
    const b = renderLineChart(dense).svg;
    const idA = /id="(folio-grad-\d+)"/.exec(a)?.[1];
    const idB = /id="(folio-grad-\d+)"/.exec(b)?.[1];
    expect(idA).toBeTruthy();
    expect(idB).toBeTruthy();
    expect(idA).not.toBe(idB);
  });
});

/** The y tick label values, top to bottom. */
function yTicks(svg: string): string[] {
  return [...svg.matchAll(/class="tick-y"[^>]*>([^<]*)</g)].map(
    (m) => m[1] ?? "",
  );
}

describe("readable axes and labels (report-quality fixes)", () => {
  it("y ticks fall on nice steps, not quarters of the range", () => {
    const svg = renderBarChart(
      result([
        ["North", 0.22],
        ["South", 0.02],
        ["East", -0.15],
      ]),
    ).svg;
    // Before: 0.30 / 0.18 / 0.05 / -0.07 / -0.20.
    for (const t of yTicks(svg)) {
      expect(Number(t) * 20, t).toBeCloseTo(Math.round(Number(t) * 20), 6);
    }
    expect(yTicks(svg)).toContain("0");
  });

  it("percent value columns label as percentages", () => {
    const svg = renderBarChart(
      result([
        ["North", 0.22],
        ["East", -0.15],
      ]),
      { valueFormat: "percent" },
    ).svg;
    expect(svg).toContain(">22.0%<");
    expect(svg).toContain(">-15.0%<");
    expect(yTicks(svg).every((t) => t.endsWith("%"))).toBe(true);
  });

  it("a negative bar's label clears the x tick labels", () => {
    const svg = renderBarChart(
      result([
        ["Apr", 120],
        ["May", -40],
        ["Jun", 95],
      ]),
      { xTitle: "month" },
    ).svg;
    const vY = Number(
      /class="v-label"[^>]*y="([^"]+)"[^>]*>-40</.exec(svg)?.[1],
    );
    const tickY = Number(
      /class="x-tick"[^>]*y="([^"]+)"[^>]*>May</.exec(svg)?.[1],
    );
    expect(tickY - vY).toBeGreaterThanOrEqual(14);
  });

  it("a line chart's fill hangs BELOW the curve, down to the axis", () => {
    const svg = renderLineChart(
      result([
        ["a", 41],
        ["b", 45],
        ["c", 55],
      ]),
    ).svg;
    const pts = /<polygon points="([^"]+)"/.exec(svg)?.[1]?.split(" ") ?? [];
    const firstY = Number(pts[0]?.split(",")[1]);
    const curveYs = pts.slice(1, -1).map((p) => Number(p.split(",")[1]));
    // SVG y grows downward: the base must be below every point.
    expect(firstY).toBeGreaterThanOrEqual(Math.max(...curveYs));
  });

  it("dense value labels never overlap each other", () => {
    // The report's North series: the max is the second-to-last
    // point, right next to the always-labeled last point.
    const vals = [
      41.3, 40.2, 43.4, 43.6, 43.3, 43.4, 44.5, 42.9, 44.2, 43.6, 48.9, 50.2,
      44.9, 45.7, 49.9, 50.0, 47.3, 48.8, 50.0, 48.1, 50.9, 51.0, 55.6, 55.5,
    ];
    const svg = renderLineChart({
      columns: ["month", "revenue"],
      rows: vals.map((v, i) => [`m${String(i)}`, v]),
    }).svg;
    const labels = [
      ...svg.matchAll(/class="v-label" x="([^"]+)" y="([^"]+)"/g),
    ].map((m) => [Number(m[1]), Number(m[2])] as const);
    for (const [i, a] of labels.entries()) {
      for (const b of labels.slice(i + 1)) {
        const apart =
          Math.abs(a[0] - b[0]) >= 40 || Math.abs(a[1] - b[1]) >= 14;
        expect(apart, `${String(a)} vs ${String(b)}`).toBe(true);
      }
    }
  });
});

describe("a minimum on the plot floor", () => {
  it("labels beside the point, clear of the x ticks", () => {
    // The report's Midlands growth: the minimum is the first point
    // and lands on the floor gridline.
    const vals = [
      -0.378, 0, 0.07, 0.01, -0.02, 0.06, 0, 0.02, -0.01, 0.05, 0.08, 0.03,
      -0.04, 0, 0.06, 0.02, -0.02, 0.01, -0.02, 0.01, 0.04, 0.02, 0.114, 0.062,
    ];
    const svg = renderLineChart(
      { columns: ["m", "g"], rows: vals.map((v, i) => [`m${String(i)}`, v]) },
      { valueFormat: "percent", xTitle: "month" },
    ).svg;
    const m =
      /class="v-label" x="[^"]+" y="([^"]+)" text-anchor="([^"]+)"[^>]*>-37\.8%</.exec(
        svg,
      );
    const tickY = Number(/class="x-tick"[^>]*y="([^"]+)"/.exec(svg)?.[1]);
    expect(m?.[2]).toBe("start");
    expect(tickY - Number(m?.[1])).toBeGreaterThanOrEqual(14);
  });
});

describe("pie colors belong to categories", () => {
  // Regression (first-contact eval): slices were colored by their
  // position in the SORTED result, so editing a value that reordered
  // the slices swapped their colors.
  const fills = (svg: string): string[] =>
    [...svg.matchAll(/<path [^>]*fill="([^"]+)"/g)].map((m) => m[1] ?? "");
  it("a category keeps its color when the sort order changes", () => {
    const style = {
      colors: ["#111111", "#222222", "#333333"],
      colorKeys: ["Engineering", "Design", "Marketing"],
    };
    const before = renderPieChart(
      result([
        ["Engineering", 30],
        ["Design", 12],
        ["Marketing", 9],
      ]),
      true,
      style,
    ).svg;
    const after = renderPieChart(
      result([
        ["Design", 40],
        ["Engineering", 30],
        ["Marketing", 9],
      ]),
      true,
      style,
    ).svg;
    expect(fills(before)).toEqual(["#111111", "#222222", "#333333"]);
    expect(fills(after)).toEqual(["#222222", "#111111", "#333333"]);
  });
});

describe("several series", () => {
  const data = {
    categories: ["Jan", "Feb", "Mar"],
    series: [
      { name: "revenue", values: [10, 12, 14] },
      { name: "cost", values: [4, 5, 6] },
    ],
  };
  const style = { colors: ["#111111", "#222222", "#333333"] };
  const rectsOf = (svg: string, i: number): [number, number][] =>
    [...svg.matchAll(new RegExp(`<rect class="series-${i}" [^>]*/>`, "g"))].map(
      (m) => [
        Number(/ y="([^"]+)"/.exec(m[0])?.[1]),
        Number(/height="([^"]+)"/.exec(m[0])?.[1]),
      ],
    );

  it("grouped bars: one bar per series per category, a legend each", () => {
    const r = renderSeriesChart(data, "bar", false, style);
    expect(rectsOf(r.svg, 0)).toHaveLength(3);
    expect(rectsOf(r.svg, 1)).toHaveLength(3);
    expect(r.legend).toEqual([
      { name: "revenue", color: "#111111" },
      { name: "cost", color: "#222222" },
    ]);
  });

  it("stacked bars: each series sits on the one below; totals fit the axis", () => {
    const r = renderSeriesChart(data, "bar", true, style);
    const [a] = rectsOf(r.svg, 0);
    const [b] = rectsOf(r.svg, 1);
    // cost's bottom edge is revenue's top edge.
    expect((b?.[0] ?? 0) + (b?.[1] ?? 0)).toBeCloseTo(a?.[0] ?? -1, 0);
    // The axis reaches the largest stack (14 + 6 = 20).
    const ticks = [...r.svg.matchAll(/class="tick-y"[^>]*>([^<]*)</g)].map(
      (m) => Number(m[1]),
    );
    expect(Math.max(...ticks)).toBeGreaterThanOrEqual(20);
    expect(r.svg).toContain(">20<"); // a total label
  });

  it("lines: one line per series, broken at a gap", () => {
    const gap = {
      categories: ["a", "b", "c", "d"],
      series: [
        { name: "x", values: [1, 2, null, 4] as (number | null)[] },
        { name: "y", values: [2, 3, 4, 5] },
      ],
    };
    const r = renderSeriesChart(gap, "line", false, style);
    const lines = r.svg.match(/<polyline class="series-0"/g) ?? [];
    // [1,2] then [4] (a single point draws no line).
    expect(lines).toHaveLength(1);
    expect(r.svg.match(/<polyline class="series-1"/g)).toHaveLength(1);
  });

  it("stacked areas: a filled band per series", () => {
    const r = renderSeriesChart(data, "area", true, style);
    expect(r.svg.match(/<polygon class="series-\d"/g)).toHaveLength(2);
  });
});

describe("blanks in charts (a gap, never a zero)", () => {
  it("a line breaks at blanks and labels only real points", () => {
    const withGap: QueryResult = {
      columns: ["m", "v"],
      rows: [
        ["a", 5],
        ["b", 6],
        ["c", ""],
        ["d", ""],
        ["e", 7],
        ["f", 8],
      ],
    };
    const svg = renderLineChart(withGap).svg;
    expect((svg.match(/<polyline /g) ?? []).length).toBe(2);
    // Four real points get markers; the blanks get none.
    expect((svg.match(/<circle /g) ?? []).length).toBe(4);
  });

  it("a bar chart draws no bar for a blank", () => {
    const svg = renderBarChart({
      columns: ["m", "v"],
      rows: [
        ["a", 5],
        ["b", ""],
        ["c", 7],
      ],
    }).svg;
    expect((svg.match(/<rect /g) ?? []).length).toBe(2);
  });
});

describe("bar chart x labels", () => {
  it("long category labels rotate -45° instead of merging, truncate to fit, and keep the full text in a tooltip", () => {
    const titles = [
      "everyone is talking about the new climate spiral chart",
      "The NASA climate spiral visualization, explained",
      "One meeting completely changed how I read dashboards",
      "World Cup Favorites: an animated bracket explorer",
      "Animating how phylogenetic trees are actually built",
      "I found a web site which can transform data to video report",
      "A tag team trolled my video upvote in my side project",
      "Visualizing Shohei Ohtani's season with heatmaps",
    ];
    const svg = renderBarChart(
      result(titles.map((t, i) => [t, 60 - i * 5])),
    ).svg;
    const ticks = [
      ...svg.matchAll(/<text class="x-tick"[\s\S]*?<\/text>/g),
    ].map((m) => m[0]);
    expect(ticks.length).toBeGreaterThan(0);
    for (const t of ticks) {
      expect(t).toContain("rotate(-45");
      expect(t).toContain("<title>"); // full label in the tooltip
    }
    // rotated labels are truncated with an ellipsis
    expect(svg).toContain("…");
  });

  it("short labels stay horizontal", () => {
    const svg = renderBarChart(
      result([
        ["a", 10],
        ["b", 20],
        ["c", 15],
      ]),
    ).svg;
    expect(svg).not.toContain("rotate(-45");
    expect(svg).toContain(">a<");
  });
});

describe("renderGanttChart", () => {
  const plan = (
    rows: [string, string, string][],
    rowIndexes?: number[],
  ): QueryResult => ({
    columns: ["task", "start", "end"],
    rows,
    ...(rowIndexes ? { rowIndexes } : {}),
  });

  it("draws one bar per timed row, later tasks further along the time axis", () => {
    const svg = renderGanttChart(
      plan([
        ["Write", "2026-01-05", "2026-01-20"],
        ["Print", "2026-02-01", "2026-02-14"],
      ]),
      { color: "#2b5d94", yTitle: "task" },
    ).svg;
    const bars = [
      ...svg.matchAll(
        /<rect class="gantt-bar" x="([^"]+)"[^>]*width="([^"]+)"/g,
      ),
    ];
    expect(bars.length).toBe(2);
    expect(Number(bars[0]?.[1])).toBeLessThan(Number(bars[1]?.[1]));
    // The tooltip reads the span: "task: start → end".
    expect(svg).toContain("Write: 2026-01-05 → 2026-01-20");
    // The axis names the task column; the time axis reads itself.
    expect(svg).toContain('class="axis-title"');
    expect(svg).toContain("task");
  });

  it("passes the source row through for the drag (write-back)", () => {
    const svg = renderGanttChart(
      plan(
        [
          ["Write", "2026-01-05", "2026-01-20"],
          ["Print", "2026-02-01", "2026-02-14"],
        ],
        [4, 1],
      ),
      {},
    ).svg;
    expect(svg).toContain('data-source-row="4"');
    expect(svg).toContain('data-source-row="1"');
    // The drag scale rides the root: day numbers at the plot's ends.
    expect(svg).toMatch(/data-dmin="-?\d+"/);
    expect(svg).toMatch(/data-dmax="-?\d+"/);
    expect(svg).toMatch(/data-x0="[0-9.]+"/);
    expect(svg).toMatch(/data-x1="[0-9.]+"/);
    // Without the mapping (a grouped query) no bar claims a row.
    const grouped = renderGanttChart(
      plan([["Write", "2026-01-05", "2026-01-20"]]),
      {},
    ).svg;
    expect(grouped).not.toContain("data-source-row");
  });

  it("a blank end is a milestone diamond; a blank start is a gap", () => {
    const svg = renderGanttChart(
      plan([
        ["Ship", "2026-03-01", ""],
        ["Void", "", "2026-03-10"],
        ["Print", "2026-02-01", "2026-02-14"],
      ]),
      {},
    ).svg;
    expect((svg.match(/class="gantt-bar gantt-milestone"/g) ?? []).length).toBe(
      1,
    );
    expect(svg).toContain("Ship: 2026-03-01 (milestone)");
    // The blank-start row draws no bar and no milestone - only the
    // Print row's rect exists.
    expect((svg.match(/<rect class="gantt-bar"/g) ?? []).length).toBe(1);
  });

  it("an inverted span draws as a sliver at its start", () => {
    const svg = renderGanttChart(
      plan([["Odd", "2026-02-10", "2026-01-01"]]),
      {},
    ).svg;
    const m =
      /<rect class="gantt-bar" x="([^"]+)" y="[^"]+" width="([^"]+)"/.exec(svg);
    expect(m).not.toBeNull();
    expect(Number(m?.[2])).toBeLessThanOrEqual(2.1);
  });

  it("thins a long span to at most eight ticks on year boundaries", () => {
    const svg = renderGanttChart(
      plan([
        ["A", "2019-03-01", "2021-06-01"],
        ["B", "2024-01-01", "2026-11-30"],
      ]),
      {},
    ).svg;
    const ticks = [...svg.matchAll(/class="x-tick"[^>]*>([^<]*)</g)].map(
      (t) => t[1],
    );
    expect(ticks.length).toBeLessThanOrEqual(8);
    for (const t of ticks) expect(t).toMatch(/^\d{4}$/);
  });

  it("marks today when it falls inside the span", () => {
    const today = new Date().toISOString().slice(0, 10);
    const inside = renderGanttChart(
      plan([
        ["A", "2025-01-01", today],
        ["B", "2026-01-01", "2030-01-01"],
      ]),
      {},
    ).svg;
    expect(inside).toContain('class="gantt-today"');
    const outside = renderGanttChart(
      plan([["A", "2020-01-01", "2021-01-01"]]),
      {},
    ).svg;
    expect(outside).not.toContain("gantt-today");
  });

  it("wrong columns and unreadable dates are the chart's visible errors", () => {
    expect(() =>
      renderGanttChart({ columns: ["a", "b"], rows: [["x", "y"]] }, {}),
    ).toThrowError(
      "gantt charts plot three columns: task, start and end dates",
    );
    expect(() =>
      renderGanttChart(plan([["A", "soon", "later"]]), {}),
    ).toThrowError(/start date/);
  });
});

describe("gantt duration", () => {
  const plan = (rows: [string, string, string][]): QueryResult => ({
    columns: ["task", "start", "end"],
    rows,
  });

  it("a bar wide enough wears its duration; the tooltip counts the days", () => {
    const svg = renderGanttChart(
      plan([["Write", "2026-01-05", "2026-01-20"]]),
      { color: "#2b5d94" },
    ).svg;
    expect(svg).toContain('class="gantt-dur"');
    expect(svg).toContain(">15d<");
    expect(svg).toContain("Write: 2026-01-05 → 2026-01-20 (15 days)");
  });

  it("a sliver of a bar in a long span keeps quiet - the tooltip still counts", () => {
    const svg = renderGanttChart(
      plan([
        ["Blip", "2026-01-05", "2026-01-06"],
        ["Long", "2024-01-01", "2027-12-31"],
      ]),
      {},
    ).svg;
    // Only the wide Long bar wears a label; the Blip bar is a few
    // px wide in a four-year span.
    expect((svg.match(/class="gantt-dur"/g) ?? []).length).toBe(1);
    expect(svg).toContain(">1460d<");
    expect(svg).not.toContain(">1d<");
    expect(svg).toContain("Blip: 2026-01-05 → 2026-01-06 (1 day)");
  });

  it("a milestone has no duration", () => {
    const svg = renderGanttChart(
      plan([
        ["Ship", "2026-03-01", ""],
        ["Long", "2026-01-01", "2027-12-31"],
      ]),
      {},
    ).svg;
    // Only the Long bar wears one; the milestone never does.
    expect((svg.match(/class="gantt-dur"/g) ?? []).length).toBe(1);
    expect(svg).not.toContain(">0d<");
    expect(svg).toContain("Ship: 2026-03-01 (milestone)");
  });
});
