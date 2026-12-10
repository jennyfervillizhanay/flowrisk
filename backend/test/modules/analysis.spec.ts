import { describe, test, expect } from "@jest/globals";
import { propagate, cycles } from "../../src/domain";

function edge(sourceId: string, targetId: string) {
  return { sourceId, targetId };
}

describe("Analysis propagation", () => {
  test("propagate follows outgoing edges and excludes origin", () => {
    const edges = [
      edge("as-1", "as-2"),
      edge("as-2", "as-3"),
      edge("as-3", "as-4"),
    ];
    const result = propagate("as-1", edges);
    expect(result.map((r) => r.id)).toEqual(["as-2", "as-3", "as-4"]);
    expect(result[0].distance).toBe(1);
    expect(result[1].distance).toBe(2);
    expect(result[2].distance).toBe(3);
    expect(result.some((r) => r.id === "as-1")).toBe(false);
  });

  test("propagate handles diamond-shaped dependencies", () => {
    const edges = [
      edge("as-1", "as-2"),
      edge("as-1", "as-3"),
      edge("as-2", "as-4"),
      edge("as-3", "as-4"),
    ];
    const result = propagate("as-1", edges);
    expect(result.map((r) => r.id).sort()).toEqual(["as-2", "as-3", "as-4"]);
    const node4 = result.find((r) => r.id === "as-4");
    expect(node4?.distance).toBe(2);
  });

  test("propagate returns empty for isolated origin", () => {
    const edges = [edge("as-2", "as-3")];
    const result = propagate("as-1", edges);
    expect(result).toEqual([]);
  });

  test("propagate terminates on cycles", () => {
    const edges = [
      edge("as-1", "as-2"),
      edge("as-2", "as-3"),
      edge("as-3", "as-1"),
    ];
    const result = propagate("as-1", edges);
    expect(result.map((r) => r.id).sort()).toEqual(["as-2", "as-3"]);
  });
});

describe("Analysis cycle detection", () => {
  test("detects closed cycle A → B → C → A", () => {
    const nodes = ["as-1", "as-2", "as-3"];
    const edges = [
      edge("as-1", "as-2"),
      edge("as-2", "as-3"),
      edge("as-3", "as-1"),
    ];
    const result = cycles(nodes, edges);
    expect(result.length).toBe(1);
    expect(result[0]).toEqual(["as-1", "as-2", "as-3", "as-1"]);
  });

  test("detects self-loop as cycle", () => {
    const nodes = ["as-1"];
    const edges = [edge("as-1", "as-1")];
    const result = cycles(nodes, edges);
    expect(result.length).toBe(1);
    expect(result[0]).toEqual(["as-1", "as-1"]);
  });

  test("no cycle in directed acyclic graph", () => {
    const nodes = ["as-1", "as-2", "as-3"];
    const edges = [edge("as-1", "as-2"), edge("as-2", "as-3")];
    const result = cycles(nodes, edges);
    expect(result).toEqual([]);
  });

  test("multiple independent cycles are detected", () => {
    const nodes = ["as-1", "as-2", "as-3", "as-4", "as-5"];
    const edges = [
      edge("as-1", "as-2"),
      edge("as-2", "as-1"),
      edge("as-3", "as-4"),
      edge("as-4", "as-3"),
      edge("as-4", "as-5"),
    ];
    const result = cycles(nodes, edges);
    expect(result.length).toBe(2);
  });
});

describe("Scenario deterministic calculation", () => {
  test("propagation result excludes origin and computes minimum distance", () => {
    const edges = [
      edge("as-28", "as-29"),
      edge("as-29", "as-30"),
    ];
    const result = propagate("as-28", edges);
    expect(result.map((r) => [r.id, r.distance])).toEqual([
      ["as-29", 1],
      ["as-30", 2],
    ]);
    expect(result.some((r) => r.id === "as-28")).toBe(false);
  });
});