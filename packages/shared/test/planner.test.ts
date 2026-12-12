import { describe, expect, it } from "vitest";
import { planTasks, urgency, type CciResult, type Task } from "../src";

const NOW = "2026-12-14T09:00:00Z";
const hoursFromNow = (h: number) => new Date(Date.parse(NOW) + h * 3_600_000).toISOString().replace(".000Z", "Z");

let n = 0;
function task(patch: Partial<Task> & Pick<Task, "id" | "cognitiveLoad">): Task {
  n += 1;
  return {
    title: patch.id,
    subject: "Demo",
    durationMin: 60,
    status: "todo",
    createdAt: `2026-12-01T08:${String(n % 60).padStart(2, "0")}:00Z`,
    updatedAt: "2026-12-01T08:00:00Z",
    ...patch,
  };
}
const energy = (cci: number): Pick<CciResult, "cci" | "state" | "recommendedBlockMin"> =>
  cci >= 70 ? { cci, state: "peak", recommendedBlockMin: 45 } : cci >= 40 ? { cci, state: "maintenance", recommendedBlockMin: 25 } : { cci, state: "recovery", recommendedBlockMin: 0 };
const ids = (plan: ReturnType<typeof planTasks>) => plan.items.map((i) => i.taskId);

describe("urgency", () => {
  it.each([
    ["sin deadline", undefined, 0],
    ["vencida", -5, 1],
    ["exactamente ahora", 0, 1],
    ["a 48 h", 48, 0.5],
    ["a 24 h", 24, 1 / 1.5],
  ])("%s", (_n, hours, expected) => {
    expect(urgency(hours)).toBeCloseTo(expected, 9);
  });

  it("decrece de forma monótona con las horas restantes", () => {
    let previous = urgency(0);
    for (let h = 1; h <= 500; h += 7) {
      const u = urgency(h);
      expect(u).toBeLessThan(previous);
      previous = u;
    }
  });
});

describe("planTasks · peak", () => {
  it("ordena por 0.5·carga + 0.5·urgencia y reparte bloques de hasta 45 min", () => {
    const tasks = [
      task({ id: "mech", cognitiveLoad: "mechanical", durationMin: 20 }),
      task({ id: "high-far", cognitiveLoad: "high", deadline: hoursFromNow(480), durationMin: 90 }),
      task({ id: "med-soon", cognitiveLoad: "medium", deadline: hoursFromNow(2) }),
    ];
    const plan = planTasks(tasks, energy(90), NOW);
    // prioridades: med-soon 0.3+0.5·0.96=0.78, high-far 0.5+0.5·0.09=0.545, mech 0.15
    expect(ids(plan)).toEqual(["med-soon", "high-far", "mech"]);
    expect(plan.items.map((i) => i.blockMin)).toEqual([45, 45, 20]);
    expect(plan.items.every((i) => !i.deferred)).toBe(true);
    expect(plan.items.map((i) => i.order)).toEqual([1, 2, 3]);
    expect(plan.recommendedBlockMin).toBe(45);
    expect(plan.recovery).toBeUndefined();
  });

  it("una tarea high sin urgencia supera a una media también sin urgencia", () => {
    const plan = planTasks([task({ id: "m", cognitiveLoad: "medium" }), task({ id: "h", cognitiveLoad: "high" })], energy(80), NOW);
    expect(ids(plan)).toEqual(["h", "m"]);
  });

  it("marca urgent a ≤ 24 h, incluidas las vencidas, y no a 24 h y un minuto", () => {
    const plan = planTasks(
      [
        task({ id: "overdue", cognitiveLoad: "high", deadline: hoursFromNow(-3) }),
        task({ id: "edge", cognitiveLoad: "high", deadline: hoursFromNow(24) }),
        task({ id: "after", cognitiveLoad: "high", deadline: new Date(Date.parse(NOW) + 24 * 3_600_000 + 60_000).toISOString().replace(".000Z", "Z") }),
        task({ id: "none", cognitiveLoad: "high" }),
      ],
      energy(80),
      NOW,
    );
    const urgent = Object.fromEntries(plan.items.map((i) => [i.taskId, i.urgent]));
    expect(urgent).toEqual({ overdue: true, edge: true, after: false, none: false });
  });

  it("excluye las tareas done y skipped", () => {
    const plan = planTasks(
      [task({ id: "a", cognitiveLoad: "high", status: "done" }), task({ id: "b", cognitiveLoad: "high", status: "skipped" }), task({ id: "c", cognitiveLoad: "high", status: "in_progress" })],
      energy(80),
      NOW,
    );
    expect(ids(plan)).toEqual(["c"]);
  });

  it("desempata por urgencia, luego createdAt y luego id; un empate total se resuelve por id", () => {
    const same = { cognitiveLoad: "medium" as const, createdAt: "2026-12-01T08:00:00Z" };
    const plan = planTasks([task({ id: "b", ...same }), task({ id: "c", ...same }), task({ id: "a", ...same })], energy(80), NOW);
    expect(ids(plan)).toEqual(["a", "b", "c"]);

    const older = planTasks(
      [task({ id: "new", cognitiveLoad: "medium", createdAt: "2026-12-05T08:00:00Z" }), task({ id: "old", cognitiveLoad: "medium", createdAt: "2026-12-01T08:00:00Z" })],
      energy(80),
      NOW,
    );
    expect(ids(older)).toEqual(["old", "new"]);
  });
});

describe("planTasks · maintenance", () => {
  const tasks = [
    task({ id: "high-urgent", cognitiveLoad: "high", deadline: hoursFromNow(3), durationMin: 120 }),
    task({ id: "high-far", cognitiveLoad: "high", deadline: hoursFromNow(300) }),
    task({ id: "med", cognitiveLoad: "medium", durationMin: 60 }),
    task({ id: "mech", cognitiveLoad: "mechanical", durationMin: 10 }),
    task({ id: "done", cognitiveLoad: "medium", status: "done" }),
  ];

  it("pone medium y mechanical primero y las high al final, aplazadas, sin descartar ninguna pendiente", () => {
    const plan = planTasks(tasks, energy(55), NOW);
    expect(ids(plan)).toEqual(["mech", "med", "high-urgent", "high-far"]);
    expect(plan.items.map((i) => i.deferred)).toEqual([false, false, true, true]);
    expect(plan.items.map((i) => i.blockMin)).toEqual([10, 25, 0, 0]);
    expect([...ids(plan)].sort()).toEqual(["high-far", "high-urgent", "mech", "med"]);
    expect(plan.recommendedBlockMin).toBe(25);
  });

  it("las high aplazadas siguen marcando urgent y se ordenan por urgencia", () => {
    const plan = planTasks(tasks, energy(55), NOW);
    const heavy = plan.items.filter((i) => i.deferred);
    expect(heavy.map((i) => i.taskId)).toEqual(["high-urgent", "high-far"]);
    expect(heavy.map((i) => i.urgent)).toEqual([true, false]);
  });

  it("mantiene las pendientes aunque todas sean high", () => {
    const plan = planTasks([task({ id: "h1", cognitiveLoad: "high" }), task({ id: "h2", cognitiveLoad: "high" })], energy(45), NOW);
    expect(plan.items).toHaveLength(2);
    expect(plan.items.every((i) => i.deferred && i.blockMin === 0)).toBe(true);
  });
});

describe("planTasks · recovery", () => {
  const tasks = [task({ id: "a", cognitiveLoad: "mechanical" }), task({ id: "b", cognitiveLoad: "high", deadline: hoursFromNow(5) })];

  it("no asigna ningún bloque y conserva todas las pendientes ordenadas por urgencia", () => {
    const plan = planTasks(tasks, energy(30), NOW);
    expect(ids(plan)).toEqual(["b", "a"]);
    expect(plan.items.every((i) => i.deferred && i.blockMin === 0)).toBe(true);
    expect(plan.recommendedBlockMin).toBe(0);
  });

  it.each([
    [39, { action: "rest", minutes: 15 }],
    [20, { action: "rest", minutes: 15 }],
    [19, { action: "guided_breathing", minutes: 5 }],
    [0, { action: "guided_breathing", minutes: 5 }],
  ])("CCI %i → %j", (value, expected) => {
    expect(planTasks(tasks, energy(value), NOW).recovery).toEqual(expected);
  });
});

describe("planTasks · límites, errores y propiedades", () => {
  it("una lista vacía, o solo con tareas cerradas, da un plan vacío sin error", () => {
    for (const value of [90, 55, 10]) {
      expect(planTasks([], energy(value), NOW).items).toEqual([]);
      expect(planTasks([task({ id: "x", cognitiveLoad: "high", status: "done" })], energy(value), NOW).items).toEqual([]);
    }
  });

  it("rechaza ids duplicados, nombrando el id", () => {
    expect(() => planTasks([task({ id: "dup", cognitiveLoad: "high" }), task({ id: "dup", cognitiveLoad: "medium" })], energy(80), NOW)).toThrowError(/duplicado "dup"/);
  });

  it.each(["mañana", "", "2026-12-14", "2026-13-40T00:00:00Z"])("rechaza nowIso no parseable (%j)", (bad) => {
    expect(() => planTasks([], energy(80), bad)).toThrowError(/nowIso/);
  });

  it("rechaza tareas inválidas nombrando el campo y un CCI inválido", () => {
    expect(() => planTasks([{ ...task({ id: "x", cognitiveLoad: "high" }), durationMin: 4 }], energy(80), NOW)).toThrowError(/durationMin/);
    expect(() => planTasks([], { cci: 101, state: "peak", recommendedBlockMin: 45 }, NOW)).toThrowError(/cci/);
  });

  it("es determinista y no muta tareas ni CCI", () => {
    const tasks = Object.freeze([
      Object.freeze(task({ id: "a", cognitiveLoad: "high", deadline: hoursFromNow(10) })),
      Object.freeze(task({ id: "b", cognitiveLoad: "mechanical" })),
    ]);
    const e = Object.freeze(energy(55));
    expect(planTasks(tasks, e, NOW)).toEqual(planTasks(tasks, e, NOW));
    expect(tasks.map((t) => t.id)).toEqual(["a", "b"]);
  });

  it("no depende del reloj del sistema", () => {
    const tasks = [task({ id: "a", cognitiveLoad: "high", deadline: hoursFromNow(10) })];
    const first = planTasks(tasks, energy(80), NOW);
    const realNow = Date.now;
    Date.now = () => 0;
    try {
      expect(planTasks(tasks, energy(80), NOW)).toEqual(first);
    } finally {
      Date.now = realNow;
    }
  });
});

describe("tareas marcadas urgentes (CAD-003)", () => {
  it("urgent sin deadline marca el ítem como urgente y sube su prioridad", () => {
    const plan = planTasks(
      [task({ id: "a", cognitiveLoad: "medium" }), task({ id: "b", cognitiveLoad: "medium", urgent: true })],
      energy(90),
      NOW,
    );
    expect(ids(plan)).toEqual(["b", "a"]);
    expect(plan.items.map((i) => i.urgent)).toEqual([true, false]);
  });

  it("urgent: false o ausente se comporta como antes (solo manda el deadline)", () => {
    const plan = planTasks([task({ id: "a", cognitiveLoad: "medium", urgent: false, deadline: hoursFromNow(100) })], energy(90), NOW);
    expect(plan.items[0]?.urgent).toBe(false);
  });

  it("urgent con deadline lejano sigue siendo urgente en el plan", () => {
    const plan = planTasks([task({ id: "a", cognitiveLoad: "high", urgent: true, deadline: hoursFromNow(200) })], energy(90), NOW);
    expect(plan.items[0]?.urgent).toBe(true);
  });

  it("difficulty no cambia el orden: solo cuenta la carga", () => {
    const base = [task({ id: "a", cognitiveLoad: "high" }), task({ id: "b", cognitiveLoad: "medium" })];
    const withDifficulty = [{ ...base[0]!, difficulty: 1 }, { ...base[1]!, difficulty: 10 }];
    expect(planTasks(withDifficulty, energy(90), NOW)).toEqual(planTasks(base, energy(90), NOW));
  });
});
