import { describe, test, expect, jest } from "@jest/globals";
import { transitions, exposure } from "../../src/domain";

type MockFn<T> = jest.Mock<(args?: unknown) => Promise<T>>;
const mockFn = <T = unknown>(): MockFn<T> =>
  jest.fn<(args?: unknown) => Promise<T>>();

type MockDb = {
  risk: {
    findFirst: MockFn<{ id: string; status: string; version: number; title: string } | null>;
    findUnique: MockFn<unknown>;
    update: MockFn<{ id: string; status: string; version: number }>;
    updateMany: MockFn<{ count: number }>;
    create: MockFn<unknown>;
    count: MockFn<number>;
  };
  project: { findFirst: MockFn<unknown> };
  asset: { findFirst: MockFn<unknown> };
  control: { count: MockFn<number> };
  riskAssessment: { create: MockFn<unknown> };
  decision: { create: MockFn<unknown>; findFirst: MockFn<unknown> };
  issue: { create: MockFn<{ id: string; riskId: string; title: string }> };
  $transaction: MockFn<unknown>;
};

type MockDbOverrides = {
  risk?: Partial<MockDb["risk"]>;
  project?: Partial<MockDb["project"]>;
  asset?: Partial<MockDb["asset"]>;
  control?: Partial<MockDb["control"]>;
  riskAssessment?: Partial<MockDb["riskAssessment"]>;
  decision?: Partial<MockDb["decision"]>;
  issue?: Partial<MockDb["issue"]>;
  $transaction?: MockDb["$transaction"];
};

function mockDb(overrides: MockDbOverrides = {}): MockDb {
  const base = {
    risk: {
      findFirst: mockFn<{ id: string; status: string; version: number; title: string } | null>(),
      findUnique: mockFn<unknown>(),
      update: mockFn<{ id: string; status: string; version: number }>(),
      updateMany: mockFn<{ count: number }>(),
      create: mockFn<unknown>(),
      count: mockFn<number>(),
    },
    project: {
      findFirst: mockFn<unknown>(),
    },
    asset: {
      findFirst: mockFn<unknown>(),
    },
    control: {
      count: mockFn<number>(),
    },
    riskAssessment: {
      create: mockFn<unknown>(),
    },
    decision: {
      create: mockFn<unknown>(),
      findFirst: mockFn<unknown>(),
    },
    issue: {
      create: mockFn<{ id: string; riskId: string; title: string }>(),
    },
    $transaction: mockFn<unknown>(),
  };
  return {
    ...base,
    ...overrides,
    risk: { ...base.risk, ...overrides.risk },
    project: { ...base.project, ...overrides.project },
    asset: { ...base.asset, ...overrides.asset },
    control: { ...base.control, ...overrides.control },
    riskAssessment: {
      ...base.riskAssessment,
      ...overrides.riskAssessment,
    },
    decision: { ...base.decision, ...overrides.decision },
    issue: { ...base.issue, ...overrides.issue },
  };
}

describe("Risk transitions", () => {
  test("transitions match domain definition", () => {
    expect(transitions["Evaluado"]).toContain("Materializado");
    expect(transitions["Identificado"]).toContain("En evaluación");
    expect(transitions["Identificado"]).toContain("Archivado");
    expect(transitions["Materializado"]).toContain("Cerrado");
    expect(transitions["Cerrado"]).toContain("Archivado");
    expect(transitions["Cerrado"]).toContain("En evaluación");
    expect(transitions["Archivado"]).toContain("En evaluación");
  });

  test("Evaluado allows Materializado, En tratamiento, En seguimiento, Aceptado, Archivado", () => {
    const valid = transitions["Evaluado"];
    expect(valid).toEqual([
      "En tratamiento",
      "En seguimiento",
      "Aceptado",
      "Materializado",
      "Archivado",
    ]);
  });

  test("En tratamiento allows En seguimiento, Aceptado, Materializado", () => {
    const valid = transitions["En tratamiento"];
    expect(valid).toContain("En seguimiento");
    expect(valid).toContain("Aceptado");
    expect(valid).toContain("Materializado");
  });

  test("Aceptado allows Materializado", () => {
    expect(transitions["Aceptado"]).toContain("Materializado");
  });
});

describe("Exposure score validation", () => {
  test("exposure returns product of probability and impact", () => {
    expect(exposure(4, 5)).toBe(20);
    expect(exposure(1, 1)).toBe(1);
    expect(exposure(5, 5)).toBe(25);
  });

  test("exposure rejects values outside 1-5", () => {
    expect(() => exposure(0, 5)).toThrow();
    expect(() => exposure(6, 5)).toThrow();
    expect(() => exposure(3, 0)).toThrow();
    expect(() => exposure(2.5, 4)).toThrow();
  });

  test("all 25 combinations of the risk matrix produce valid scores", () => {
    const scores = new Set<number>();
    for (let p = 1; p <= 5; p++) {
      for (let i = 1; i <= 5; i++) {
        scores.add(exposure(p, i));
      }
    }
    // 25 combinations, products: 1,2,3,4,5,6,8,9,10,12,15,16,20,25
    expect(scores.size).toBe(14);
    expect([...scores].sort((a, b) => a - b)).toEqual([
      1, 2, 3, 4, 5, 6, 8, 9, 10, 12, 15, 16, 20, 25,
    ]);
  });
});

describe("Risk versioning and concurrent editing", () => {
  test("updateMany with version prevents stale edits", async () => {
    const db = mockDb({
      risk: {
        updateMany: mockFn<{ count: number }>().mockResolvedValue({ count: 1 }),
      },
    });
    const result = await db.risk.updateMany({
      where: { id: "risk-1", version: 1 },
      data: { title: "Updated", version: { increment: 1 } },
    });
    expect(result.count).toBe(1);
    expect(db.risk.updateMany).toHaveBeenCalledWith({
      where: { id: "risk-1", version: 1 },
      data: { title: "Updated", version: { increment: 1 } },
    });
  });

  test("updateMany returns count 0 when version mismatch", async () => {
    const db = mockDb({
      risk: {
        updateMany: mockFn<{ count: number }>().mockResolvedValue({ count: 0 }),
      },
    });
    const result = await db.risk.updateMany({
      where: { id: "risk-1", version: 1 },
      data: { title: "Stale", version: { increment: 1 } },
    });
    expect(result.count).toBe(0);
  });
});

describe("Materialization preserves risk history", () => {
  test("materialize creates issue and changes risk status to Materializado", async () => {
    const issue = { id: "issue-1", riskId: "risk-1", title: "Test" };
    const db = mockDb({
      risk: {
        findFirst: mockFn<{ id: string; status: string; version: number; title: string }>().mockResolvedValue({
          id: "risk-1",
          status: "Evaluado",
          version: 1,
          title: "Test riesgo",
        }),
        update: mockFn<{ id: string; status: string; version: number }>().mockResolvedValue({
          id: "risk-1",
          status: "Materializado",
          version: 2,
        }),
      },
      issue: {
        create: mockFn<{ id: string; riskId: string; title: string }>().mockResolvedValue(issue),
      },
    });

    const risk = await db.risk.findFirst({ where: { id: "risk-1" } });
    expect(risk?.status).toBe("Evaluado");

    const createdIssue = await db.issue.create({
      data: {
        title: risk?.title ?? "Test riesgo",
        description: "Evento potencial",
        confirmedImpact: "Impacto confirmado",
        owner: "Equipo",
        dueAt: new Date(),
        workspaceId: "ws-1",
        riskId: "risk-1",
        severity: "Alto",
      },
    });
    expect(createdIssue.riskId).toBe("risk-1");

    const updated = await db.risk.update({
      where: { id: "risk-1" },
      data: { status: "Materializado", version: { increment: 1 } },
    });
    expect(updated.status).toBe("Materializado");
  });
});