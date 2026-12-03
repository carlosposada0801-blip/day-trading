import { describe, expect, it } from "vitest";
import * as B from "./bio";
import { BANK, LEVEL_CHECKS, STUDY_QUESTIONS, byId } from "./content/questions";
import { generate, letters, mutationMC, sameProtein } from "./levels/Exam";

describe("question bank", () => {
  it("covers every study question", () => {
    const covered = new Set(BANK.flatMap((q) => q.sq));
    for (const k of Object.keys(STUDY_QUESTIONS)) expect(covered.has(k), k).toBe(true);
  });
  it("level checks exist and are multiple choice with a valid answer", () => {
    for (const ids of Object.values(LEVEL_CHECKS)) for (const id of ids) {
      const q = byId(id);
      expect(q.kind).toBe("mc");
      if (q.kind === "mc") expect(q.answer).toBeLessThan(q.choices.length);
    }
  });
  it("ids are unique", () => {
    const ids = BANK.map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("exam generators", () => {
  it("accept their own answers and reject a wrong one", () => {
    const r = B.rng(7);
    for (let i = 0; i < 300; i++) {
      const q = generate(r);
      const ans = q.answerText.replace(/\s*\(mRNA.*\)$/, "");
      expect(q.check(ans), q.answerText).toBe(true);
      expect(q.check("zzz")).toBe(false);
    }
  });
  it("normalizes answers", () => {
    expect(letters("5′-aug ccu-3′")).toBe("AUGCCU");
    expect(sameProtein("met pro lys", ["Met", "Pro", "Lys", "stop"])).toBe(true);
    expect(sameProtein("Met-Pro-Lys-Stop", ["Met", "Pro", "Lys", "stop"])).toBe(true);
    expect(sameProtein("Met-Lys", ["Met", "Pro", "Lys", "stop"])).toBe(false);
  });
  it("mutation questions are labeled correctly", () => {
    const r = B.rng(3);
    for (let i = 0; i < 100; i++) {
      const q = mutationMC(r);
      const m = q.q.match(/before: ([AUGC ]+) — after: ([AUGC ]+)/)!;
      const t = B.classifyMutation(m[1].replace(/ /g, ""), m[2].replace(/ /g, "")).type;
      expect(q.choices[q.answer].toLowerCase()).toBe(t);
    }
  });
});
