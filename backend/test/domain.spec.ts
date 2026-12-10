import { describe, test, expect } from "@jest/globals";
import {
  controlMetrics,
  cycles,
  exposure,
  propagate,
  safeCell,
  severity,
} from "../src/domain";
import { parseCsv } from "../src/modules/imports";
describe("Metodología ordinal", () => {
  for (let p = 1; p <= 5; p++)
    for (let i = 1; i <= 5; i++)
      test(`${p} × ${i}`, () => {
        const score = p * i;
        expect(exposure(p, i)).toBe(score);
        expect(severity(score)).toBe(
          score <= 4
            ? "Bajo"
            : score <= 9
              ? "Moderado"
              : score <= 15
                ? "Alto"
                : "Crítico",
        );
      });
  test("rechaza valores fuera de escala", () => {
    expect(() => exposure(0, 5)).toThrow();
    expect(() => exposure(2.5, 4)).toThrow();
  });
  test("umbrales configurables", () =>
    expect(severity(8, { low: 3, moderate: 7, high: 12 })).toBe("Alto"));
});
describe("Propagación y ciclos", () => {
  const edges = [
    { sourceId: "A", targetId: "B" },
    { sourceId: "B", targetId: "C" },
    { sourceId: "C", targetId: "A" },
    { sourceId: "A", targetId: "D" },
    { sourceId: "D", targetId: "C" },
  ];
  test("BFS termina ante ciclos y conserva distancia mínima", () => {
    expect(propagate("A", edges)).toEqual([
      { id: "B", distance: 1, path: ["A", "B"] },
      { id: "D", distance: 1, path: ["A", "D"] },
      { id: "C", distance: 2, path: ["A", "B", "C"] },
    ]);
  });
  test("no afecta nodos sin camino", () =>
    expect(propagate("X", edges)).toEqual([]));
  test("detecta ciclos cerrados", () =>
    expect(cycles(["A", "B", "C", "D"], edges)).toEqual([
      ["A", "B", "C", "A"],
    ]));
  test("grafo sin ciclos", () =>
    expect(cycles(["A", "B"], [{ sourceId: "A", targetId: "B" }])).toEqual([]));
});
describe("Controles", () => {
  test("sin denominador", () =>
    expect(controlMetrics([])).toMatchObject({
      effectiveness: null,
      coverage: null,
    }));
  test("excluye no evaluados del denominador de eficacia", () =>
    expect(
      controlMetrics(["Efectivo", "Inefectivo", undefined, "No evaluado"]),
    ).toMatchObject({ effectiveness: 50, coverage: 50 }));
});
describe("Intercambio de datos", () => {
  test("protege fórmulas", () => {
    for (const text of ["=SUM(A1:A2)", "+1", "-2", "@x"])
      expect(safeCell(text)).toBe("'" + text);
  });
  test("conserva comillas, saltos y separadores", () =>
    expect(parseCsv('Título;Causa\r\n"A; B";"línea 1\nlínea ""2"""')).toEqual([
      ["Título", "Causa"],
      ["A; B", 'línea 1\nlínea "2"'],
    ]));
  test("rechaza comillas sin cerrar", () =>
    expect(() => parseCsv('a;b\n"x;y')).toThrow());
});
