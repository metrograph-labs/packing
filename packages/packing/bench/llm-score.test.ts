import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { freshInputs, heldOutSpecs, packScored, ratioOf } from "./gp-score.ts";
import { codeScore, codeSize, evolveCode, MAX_CODE_NODES, MAX_CODE_TEXT, MAX_PROGRAMS, parseCode, programsOf, promptOf, RULE_PROGRAMS, type Code } from "./llm-score.ts";

/** This function gives a reply with one fenced block for each program. */
const replyOf = (...programs: string[]): string => programs.map((p) => `An idea.\n\`\`\`\n${p}\n\`\`\``).join("\n\n");

describe("the language of the programs", () => {
  it("parses names, operations in their order, calls and choices", () => {
    expect(parseCode("return 1 + bw * 2 - y / 4;")).toEqual(["-", ["+", 1, ["*", "bw", 2]], ["/", "y", 4]]);
    expect(parseCode("a = min(lw, lh);\nreturn a < 0.5 ? (a + 1) * 2 : max(x, -1);")).toEqual(["if", ["min", "lw", "lh"], 0.5, ["*", ["+", ["min", "lw", "lh"], 1], 2], ["max", "x", -1]]);
    expect(parseCode("return -y")).toEqual(["-", 0, "y"]);
  });

  it.each([
    ["a name of JavaScript", "return process;", /no value/],
    ["a member", "return bw.constructor;", /not in the language/],
    ["a string", 'return "a";', /not in the language/],
    ["a call of another function", "return pow(bw, 2);", /no value/],
    ["a loop", "while (1) { }", /not in the language/],
    ["a second value of a name", "bw = 1; return bw;", /a value already/],
    ["a name of a function", "min = 1; return bw;", /a value already/],
    ["no return", "a = 1;", /not with "its end"/],
    ["text after the return", "return 1; return 2;", /after its return/],
    ["an open parenthesis", "return (1 + 2;", /needs "\)"/],
  ])("refuses %s", (_, text, message) => {
    expect(() => parseCode(text)).toThrow(SyntaxError);
    expect(() => parseCode(text)).toThrow(message);
  });

  it("refuses a long text, and a short text whose names double the size in each line", () => {
    expect(() => parseCode(`return ${"1 + ".repeat(MAX_CODE_TEXT / 4)}1;`)).toThrow(/characters/);
    const lines = Array.from({ length: 60 }, (_, i) => `a${i + 1} = a${i} + a${i};`);
    expect(() => parseCode(`a0 = bw;\n${lines.join("\n")}\nreturn a60;`)).toThrow(new RegExp(`more than ${MAX_CODE_NODES} nodes`));
  });

  it("scores with shares of the width, and gives the worst score to a value that is no number", () => {
    const score = codeScore(parseCode("return bw < bh ? top : lw / (x - x);"));
    expect(score(1, 2, 0, 0, 5, 0, 15, 10)).toBe(1.5);
    // The division by 0 gives 1.
    expect(score(2, 1, 5, 0, 5, 0, 15, 10)).toBe(1);
    expect(codeScore(parseCode("return lh - lh;"))(1, 1, 1, Infinity, 0, 0, 0, 10)).toBe(Infinity);
  });
});

describe("the loop", () => {
  /** A made-up fitness: the distance of the size from 7. */
  const fitness = (code: Code): number => Math.abs(codeSize(code) - 7);

  it("shows the best programs to the model, keeps each program one time, and records each refused program", async () => {
    const prompts: string[] = [];
    const replies = [replyOf("return bw + bh + lw + lh;", "return bw+bh+lw+lh;", "return eval;"), replyOf("return x;")];
    const { archive, rounds } = await evolveCode(async (prompt, round) => {
      prompts.push(prompt);
      return replies[round - 1];
    }, fitness);
    expect(archive[0]).toMatchObject({ text: "return bw + bh + lw + lh;", fitness: 0, round: 1 });
    expect(archive).toHaveLength(RULE_PROGRAMS.length + 2);
    expect(rounds[1]).toEqual({ round: 1, scored: 1, known: 1, refused: ['The name "eval" has no value.'], best: 0 });
    expect(prompts).toHaveLength(3);
    expect(prompts[0]).not.toContain("return bw + bh + lw + lh;");
    expect(prompts[1]).toContain("ratio 0.00000\n```\nreturn bw + bh + lw + lh;\n```");
  });

  it("reads the fenced blocks of a reply up to the limit", () => {
    expect(programsOf(`Text.\n\`\`\`js\nreturn 1;\n\`\`\`\nMore.`)).toEqual(["return 1;"]);
    expect(programsOf(replyOf(...Array.from({ length: MAX_PROGRAMS + 3 }, (_, i) => `return ${i};`)))).toHaveLength(MAX_PROGRAMS);
  });

  it("puts each limit of the language in the prompt", () => {
    expect(promptOf([])).toContain(`${MAX_CODE_NODES} nodes`);
    expect(promptOf([])).toContain(`${MAX_PROGRAMS} new programs`);
  });

  it("plays the recorded replies back: each program parses, and the best one is better than each fixed rule on fresh strips", { timeout: 60_000 }, async () => {
    const { replies } = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "llm-score.json"), "utf8")) as { replies: string[] };
    // The seeds are not seeds of the search, of the validation or of the corpus.
    const inputs = freshInputs(heldOutSpecs(), 9000, 60, 60);
    const mean = (code: Code): number => inputs.reduce((sum, input) => sum + ratioOf(input, packScored(input, codeScore(code))), 0) / inputs.length;
    const { archive, rounds } = await evolveCode(async (_, round) => replies[round - 1], mean);
    expect(rounds.flatMap((r) => r.refused)).toEqual([]);
    expect(rounds).toHaveLength(replies.length + 1);
    const rules = archive.filter((p) => p.round === 0).map((p) => p.fitness);
    expect(archive[0]!.fitness).toBeLessThan(Math.min(...rules));
  });
});
