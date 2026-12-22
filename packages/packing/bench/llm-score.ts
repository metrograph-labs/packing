// The loop where a language model evolves the place score of `maxrects` (Romera-Paredes 2024, Liu 2024a, `docs/BENCH.md`, "The score that a language model writes").
// It is a separate program, and no part of it goes into the package.
//
//   node bench/llm-score.ts --replies <file.json> --out <file.json> [--ask <prompt.txt>] [--train 600] [--validation 600] [--held-out] [--fresh 1000]
//
// Each round shows the best programs to the model, and the model replies with new programs. The bench scores each program on strips with fresh seeds.
// The file of the replies holds one text for each round. The program plays them back, so a run needs no model, no key and no network.
// With `--ask`, the program writes the prompt of the next round. A person or an agent gives it to a model, and adds the reply to the file.
//
// A program is text in a small language with no loop, no call and no name of JavaScript. The parser makes a tree of it, and no text runs as code.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import { mean } from "@mark1russell7/rigor-statistics";
import { evolvedProgramScore, evolvedTreeScore, type MaxRectsScore, type PackInput } from "../src/index.ts";
import { bestRule, freshInputs, gainOf, heldOutInputs, heldOutSpecs, packScored, ratioOf, reportOn, ruleRatios, TERMINALS, type Op, type Terminal } from "./gp-score.ts";

/** A parsed program: a number, a named value, an operation on two parts, or the choice `a < b ? c : d` as `["if", a, b, c, d]`. */
export type Code = number | Terminal | readonly [Op, Code, Code] | readonly ["if", Code, Code, Code, Code];

/** The most nodes of a program, with each name replaced by its value. */
export const MAX_CODE_NODES = 200;

/** The longest text of a program. */
export const MAX_CODE_TEXT = 4000;

/** The most programs that one reply gives. The loop does not read the others. */
export const MAX_PROGRAMS = 16;

/** The count of the best programs that a prompt shows. */
const SHOWN = 4;

/** One token of a program: a number, a word or a sign. */
interface Token {
  readonly kind: "number" | "word" | "sign";
  readonly text: string;
}

/** This function gives the tokens of a program. It throws a `SyntaxError` for a character outside the language. */
function tokensOf(text: string): Token[] {
  const out: Token[] = [];
  const pattern = /\s+|(\d+(?:\.\d+)?(?:e-?\d+)?)|([a-z][a-zA-Z0-9]*)|([-+*/(),<?:=;])/y;
  while (pattern.lastIndex < text.length) {
    const from = pattern.lastIndex;
    const m = pattern.exec(text);
    if (m === null) throw new SyntaxError(`The character "${text[from]}" at ${from} is not in the language.`);
    if (m[1] !== undefined) out.push({ kind: "number", text: m[1] });
    else if (m[2] !== undefined) out.push({ kind: "word", text: m[2] });
    else if (m[3] !== undefined) out.push({ kind: "sign", text: m[3] });
  }
  return out;
}

/** This function gives the count of the nodes of a program. */
export function codeSize(code: Code): number {
  return typeof code === "object" ? code.slice(1).reduce<number>((sum, part) => sum + codeSize(part as Code), 1) : 1;
}

/**
 * This function parses a program. It throws a `SyntaxError` for a text outside the language or above its limits.
 *
 * A program is a list of lines `name = value;` and one last line `return value;`. A value has numbers, the names of `TERMINALS`, earlier names,
 * `+`, `-`, `*`, `/`, `min(a, b)`, `max(a, b)`, parentheses and the choice `a < b ? c : d`.
 */
export function parseCode(text: string): Code {
  if (text.length > MAX_CODE_TEXT) throw new SyntaxError(`The program has more than ${MAX_CODE_TEXT} characters.`);
  const tokens = tokensOf(text);
  const names = new Map<string, Code>(TERMINALS.map((name) => [name, name]));
  let at = 0;
  const peek = (sign: string): boolean => tokens[at]?.kind === "sign" && tokens[at]!.text === sign;
  const take = (sign: string): void => {
    if (!peek(sign)) throw new SyntaxError(`The program needs "${sign}" and not "${tokens[at]?.text ?? "its end"}".`);
    at++;
  };
  // The limit also holds inside the parser, because a name can double the size of a program in each line.
  const small = (code: Code): Code => {
    if (codeSize(code) > MAX_CODE_NODES) throw new SyntaxError(`The program has more than ${MAX_CODE_NODES} nodes.`);
    return code;
  };
  const atom = (): Code => {
    const token = tokens[at++];
    if (token?.kind === "number") return Number(token.text);
    if (token?.kind === "word") {
      if (token.text === "min" || token.text === "max") {
        take("(");
        const a = value();
        take(",");
        const b = value();
        take(")");
        return small([token.text, a, b]);
      }
      const known = names.get(token.text);
      if (known === undefined) throw new SyntaxError(`The name "${token.text}" has no value.`);
      return known;
    }
    if (token?.text === "(") {
      const inner = value();
      take(")");
      return inner;
    }
    if (token?.text === "-") {
      const inner = atom();
      return typeof inner === "number" ? -inner : small(["-", 0, inner]);
    }
    throw new SyntaxError(`The program needs a value and not "${token?.text ?? "its end"}".`);
  };
  const chain = (signs: readonly Op[], next: () => Code): Code => {
    let left = next();
    for (;;) {
      const sign = signs.find(peek);
      if (sign === undefined) return left;
      at++;
      left = small([sign, left, next()]);
    }
  };
  const sum = (): Code => chain(["+", "-"], () => chain(["*", "/"], atom));
  const value = (): Code => {
    const a = sum();
    if (!peek("<")) return a;
    at++;
    const b = sum();
    take("?");
    const yes = value();
    take(":");
    return small(["if", a, b, yes, value()]);
  };
  for (;;) {
    const word = tokens[at++];
    if (word?.kind !== "word") throw new SyntaxError(`A line starts with a name or with "return", not with "${word?.text ?? "its end"}".`);
    if (word.text === "return") {
      const code = value();
      if (peek(";")) at++;
      if (at < tokens.length) throw new SyntaxError("The program has text after its return.");
      return code;
    }
    if (names.has(word.text) || word.text === "min" || word.text === "max") throw new SyntaxError(`The name "${word.text}" has a value already.`);
    take("=");
    names.set(word.text, value());
    take(";");
  }
}

/** This function gives a function that evaluates a program. The array holds the values of `TERMINALS`. */
function compileCode(code: Code): (values: Float64Array) => number {
  if (typeof code === "number") return () => code;
  if (typeof code === "string") {
    const at = TERMINALS.indexOf(code);
    return (values) => values[at]!;
  }
  const [a, b, c, d] = code.slice(1).map((part) => compileCode(part as Code));
  if (code[0] === "if") return (v) => (a!(v) < b!(v) ? c!(v) : d!(v));
  const op: Op = code[0];
  switch (op) {
    case "+":
      return (v) => a!(v) + b!(v);
    case "-":
      return (v) => a!(v) - b!(v);
    case "*":
      return (v) => a!(v) * b!(v);
    case "/":
      return (v) => {
        const by = b!(v);
        return Math.abs(by) < 1e-9 ? 1 : a!(v) / by;
      };
    case "min":
      return (v) => Math.min(a!(v), b!(v));
    case "max":
      return (v) => Math.max(a!(v), b!(v));
  }
}

/** This function gives the place score of a program. Each length is a share of the strip width. A value that is not a number is the worst score. */
export function codeScore(code: Code): MaxRectsScore {
  const run = compileCode(code);
  const values = new Float64Array(TERMINALS.length);
  return (bw, bh, lw, lh, x, y, top, width) => {
    values.set([bw / width, bh / width, lw / width, lh / width, x / width, y / width, top / width]);
    const score = run(values);
    return Number.isNaN(score) ? Infinity : score;
  };
}

/** One program of the archive, with its fitness. A lower fitness is better. */
export interface Program {
  readonly text: string;
  readonly code: Code;
  readonly fitness: number;
  /** The round that gave the program. The first programs have the round 0. */
  readonly round: number;
}

/** What one round did. */
export interface RoundRead {
  readonly round: number;
  /** The count of the programs of the reply that the bench scored. */
  readonly scored: number;
  /** The count of the programs that the archive had. */
  readonly known: number;
  /** The reason of each program that the parser refused. */
  readonly refused: readonly string[];
  /** The best fitness after the round. */
  readonly best: number;
}

/** The fixed rules as programs. They are the first programs of the archive. */
export const RULE_PROGRAMS: readonly string[] = ["return min(lw, lh);", "return max(lw, lh);", "return (lw + bw) * (lh + bh) - bw * bh;", "return y + bh;"];

/** This function gives the programs of a reply: the text of each fenced block. */
export function programsOf(reply: string): string[] {
  return [...reply.matchAll(/```[a-z]*\n([\s\S]*?)```/g)].map((m) => m[1]!.trim()).slice(0, MAX_PROGRAMS);
}

/** This function gives the prompt of the next round. It shows the best programs of the archive from the worst to the best. */
export function promptOf(archive: readonly Program[]): string {
  const best = archive.slice(0, SHOWN).toReversed();
  return [
    "A strip packer puts rectangles into a strip of a fixed width, one at a time, the highest first. The strip grows down, and y is 0 at the top.",
    "The packer keeps a list of free rectangles. For each box, it tests the top left corner of each free rectangle that has room, and it takes the place with the lowest score.",
    "Write a better score. The goal is the least height of the strip, as a ratio to a lower bound. A ratio of 1 is perfect.",
    "",
    "Each value is a share of the strip width:",
    "- bw, bh: the width and the height of the box",
    "- lw, lh: the free width and the free height that the box leaves in the free rectangle",
    "- x, y: the place of the box",
    "- top: the largest bottom edge of the boxes so far. The free rectangle of the open end of the strip has a large lh.",
    "",
    "The language has lines `name = value;` and one last line `return value;`. A value has numbers, names, + - * /, min(a, b), max(a, b), parentheses and `a < b ? c : d`.",
    `It has no other function and no loop. A program has at most ${MAX_CODE_NODES} nodes after each name is replaced by its value.`,
    "",
    `The best programs so far, from the worst to the best:`,
    ...best.flatMap((p) => ["", `ratio ${p.fitness.toFixed(5)}`, "```", p.text, "```"]),
    "",
    `Give at most ${MAX_PROGRAMS} new programs, each in its own fenced block. Try different ideas, and also small changes of the best program.`,
    "",
  ].join("\n");
}

/** The archive after some rounds, from the best program to the worst. */
export interface Loop {
  readonly archive: readonly Program[];
  readonly rounds: readonly RoundRead[];
}

/**
 * This function does the rounds of the loop. `propose` gets the prompt of a round and gives the reply of the model, or `undefined` to stop.
 * The archive keeps each program one time: two texts with the same tree are one program.
 */
export async function evolveCode(propose: (prompt: string, round: number) => Promise<string | undefined>, fitness: (code: Code) => number): Promise<Loop> {
  const known = new Set<string>();
  const archive: Program[] = [];
  const rounds: RoundRead[] = [];
  const add = (texts: readonly string[], round: number): RoundRead => {
    const refused: string[] = [];
    let scored = 0;
    let same = 0;
    for (const text of texts) {
      let code: Code;
      try {
        code = parseCode(text);
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
        refused.push(error.message);
        continue;
      }
      const key = JSON.stringify(code);
      if (known.has(key)) {
        same++;
        continue;
      }
      known.add(key);
      scored++;
      archive.push({ text, code, fitness: fitness(code), round });
    }
    archive.sort((a, b) => a.fitness - b.fitness || codeSize(a.code) - codeSize(b.code) || a.round - b.round);
    return { round, scored, known: same, refused, best: archive[0]?.fitness ?? Infinity };
  };
  rounds.push(add(RULE_PROGRAMS, 0));
  for (let round = 1; ; round++) {
    const reply = await propose(promptOf(archive), round);
    if (reply === undefined) return { archive, rounds };
    rounds.push(add(programsOf(reply), round));
  }
}

/** This function gives the mean ratio of a score on a set of strips. */
const meanOn = (inputs: readonly PackInput[], score: MaxRectsScore): number => mean(inputs.map((input) => ratioOf(input, packScored(input, score))));

/** This function plays the replies back and writes the report. It gives the exit code. */
async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      replies: { type: "string" },
      out: { type: "string" },
      ask: { type: "string" },
      train: { type: "string", default: "600" },
      validation: { type: "string", default: "600" },
      "max-items": { type: "string", default: "200" },
      finalists: { type: "string", default: "8" },
      "held-out": { type: "boolean", default: false },
      fresh: { type: "string", default: "0" },
    },
  });
  if (values.replies === undefined || values.out === undefined) throw new RangeError("The bench needs --replies and --out.");
  const replies = JSON.parse(readFileSync(values.replies, "utf8")) as { replies: readonly string[] };
  const specs = heldOutSpecs();
  const maxItems = Number(values["max-items"]);
  const train = freshInputs(specs, 1000, Number(values.train), maxItems);
  let next = "";
  const { archive, rounds } = await evolveCode(
    async (prompt, round) => {
      next = prompt;
      return replies.replies[round - 1];
    },
    (code) => meanOn(train, codeScore(code)),
  );
  if (values.ask !== undefined) writeFileSync(values.ask, next);
  // The validation strips choose one program from the best ones of the search. The search did not read these strips.
  const validation = freshInputs(specs, 2000, Number(values.validation), maxItems);
  const finalists = archive.slice(0, Number(values.finalists)).map((p) => ({ ...p, validation: meanOn(validation, codeScore(p.code)) }));
  const chosen = finalists.reduce((a, b) => (b.validation < a.validation ? b : a));
  const rule = bestRule(ruleRatios(validation));
  // These strips are not in the corpus, and no search and no choice read them. They compare the two scores of the package.
  const fresh = Number(values.fresh) > 0 ? freshInputs(specs, 5000, Number(values.fresh), maxItems) : [];
  const report = {
    inputs: { train: train.length, validation: validation.length },
    rounds,
    finalists,
    chosen: { text: chosen.text, round: chosen.round, nodes: codeSize(chosen.code) },
    validation: { chosen: chosen.validation, rule, gain: gainOf(chosen.validation, rule.mean) },
    heldOut: values["held-out"] ? reportOn(heldOutInputs(specs), codeScore(chosen.code)) : null,
    fresh: fresh.length > 0 ? { program: reportOn(fresh, evolvedProgramScore), tree: reportOn(fresh, evolvedTreeScore) } : null,
  };
  mkdirSync(dirname(values.out), { recursive: true });
  writeFileSync(values.out, `${JSON.stringify(report, null, 2)}\n`);
  for (const r of rounds) console.log(`round ${r.round}: ${r.scored} scored, ${r.known} known, ${r.refused.length} refused, best ${r.best.toFixed(5)}`);
  for (const p of finalists) console.log(`${p.fitness.toFixed(5)} ${p.validation.toFixed(5)} round ${p.round}: ${p.text.replaceAll("\n", " ")}`);
  console.log(`validation: ${chosen.validation.toFixed(5)} against ${rule.method} ${rule.mean.toFixed(5)}, gain ${report.validation.gain.toFixed(2)} %`);
  console.log(`held out: ${JSON.stringify(report.heldOut)}`);
  console.log(`fresh: ${JSON.stringify(report.fresh)}`);
  return 0;
}

if (process.argv[1]?.endsWith("llm-score.ts")) process.exitCode = await main();
