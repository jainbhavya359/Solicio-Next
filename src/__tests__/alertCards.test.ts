import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import AlertCard from "@/src/features/alerts/AlertCard";
import { analyse, DAY } from "@/src/lib/alerts/analyse";

describe("Dashboard alert cards", () => {
  it("renders next steps and evidence controls for each open action", () => {
    const now = new Date("2026-12-22T07:00:00Z");
    const { alerts } = analyse({
      lines: [],
      parties: [{ name: "A & B", type: "Customer", totalSales: 54580 }],
      stock: [{ name: "Laptop", unit: "pcs", price: 90000, quantity: 1, since: new Date(+now - 40 * DAY) }],
    }, now);
    const html = alerts.map(signal => renderToStaticMarkup(createElement(AlertCard, {
      signal, busy: false, onNavigate: () => {}, save: () => {},
    }))).join("");
    expect(html).toContain("A &amp; B");
    expect(html).toContain("Draft message");
    expect(html).toContain("Check discount");
    expect(html).toContain("View stock");
    expect(html).toContain("View party");
    expect(html).not.toContain("days overdue");
    expect(html.match(/Why this alert/g)).toHaveLength(2);
  });
});
