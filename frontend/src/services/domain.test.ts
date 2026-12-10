import { describe, it, expect } from "vitest";
import { active, latest, score } from "./domain";
import { Risk } from "./types";
describe("Evaluaciones del registro", () => {
  const risk = {
    status: "En tratamiento",
    assessments: [
      { kind: "target", probability: 1, impact: 5 },
      { kind: "residual", probability: 4, impact: 5 },
      { kind: "residual", probability: 5, impact: 5 },
      { kind: "inherent", probability: 5, impact: 5 },
    ],
  } as Risk;
  it("selecciona la evaluación más reciente del tipo solicitado", () => {
    expect(score(risk)).toBe(20);
    expect(score(risk, "target")).toBe(5);
    expect(latest(risk, "inherent")?.probability).toBe(5);
  });
  it("no inventa exposición cuando no hay evaluación", () =>
    expect(score({ ...risk, assessments: [] })).toBeNull());
  it("excluye materializados, cerrados y archivados del activo", () => {
    expect(active(risk)).toBe(true);
    for (const status of ["Materializado", "Cerrado", "Archivado"])
      expect(active({ ...risk, status })).toBe(false);
  });
});
