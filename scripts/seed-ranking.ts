// Adds fictitious athletes with PRs, WOD scores and profile photos so the
// rankings can be checked with a long board (more than the six visible rows).
//
// Usage (local only, writes straight to the dev Deno KV):
//   deno run -A --unstable-kv scripts/seed-ranking.ts <avatars.json>
//
// <avatars.json> is an array of PNG data URIs, one per athlete.

import { memberService } from "../services/memberService.ts";
import { prService } from "../services/prService.ts";
import { wodService } from "../services/wodService.ts";

const avatarsFile = Deno.args[0];
const avatars: string[] = avatarsFile
  ? JSON.parse(await Deno.readTextFile(avatarsFile))
  : [];

const NAMES = [
  "Álvaro Gil",
  "Beatriz Sanz",
  "Cristina Vega",
  "Daniel Cano",
  "Elena Ortiz",
  "Fernando Mora",
  "Gabriela Prieto",
  "Héctor Lozano",
  "Irene Campos",
  "Jorge Ramos",
  "Laura Medina",
  "Mario Crespo",
  "Natalia Soto",
  "Óscar Duran",
];

// Deterministic spread so each board has a clear order.
const rand = (seed: number) => {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
};

const ids: { id: string; name: string; email: string }[] = [];
for (const [i, name] of NAMES.entries()) {
  const email = `${
    name.normalize("NFD").replace(/[^\w ]/g, "").toLowerCase().replace(
      " ",
      ".",
    )
  }@example.com`;
  let member = await memberService.getByEmail(email);
  if (!member) {
    member = await memberService.create({
      name,
      email,
      level: i % 3 === 0 ? "advanced" : i % 3 === 1 ? "intermediate" : "beginner",
      goal: i % 2 === 0 ? "crossfit" : "hyrox",
      location: "Madrid",
      office: ["chamartin", "picasso", "otro"][i % 3],
      department: ["Audit", "Tax", "Consulting"][i % 3],
    });
  }
  await memberService.approve(member.id);
  if (avatars[i]) await memberService.update(member.id, { avatar: avatars[i] });
  ids.push({ id: member.id, name, email });
}
console.log(`✓ ${ids.length} athletes`);

const today = new Date().toISOString().slice(0, 10);
const boards: [string, number, number, number][] = [
  // movement, base, spread, how many athletes have a PR
  ["Deadlift", 90, 110, 14],
  ["Back Squat", 70, 100, 12],
  ["Clean & Jerk", 50, 70, 9],
  ["Fran", 170, 220, 12],
  ["5K Run", 1150, 520, 10],
];
let prCount = 0;
for (const [bi, [movement, base, spread, n]] of boards.entries()) {
  for (const [i, a] of ids.slice(0, n).entries()) {
    const pr = await prService.create({
      memberId: a.id,
      memberName: a.name,
      memberEmail: a.email,
      movement,
      weight: Math.round(base + rand(i + bi * 17) * spread),
      date: today,
    });
    await prService.approve(pr.id);
    prCount++;
  }
}
console.log(`✓ ${prCount} PRs`);

const board = await wodService.getBoard();
let scoreCount = 0;
for (const wod of board) {
  const isTime = wod.scoreType === "time";
  for (const [i, a] of ids.slice(0, 11).entries()) {
    const value = isTime
      ? Math.round(170 + rand(i + 3) * 260)
      : Math.round(12 + rand(i + 5) * 18);
    const score = await wodService.createScore({
      wodId: wod.id,
      memberId: a.id,
      memberName: a.name,
      memberEmail: a.email,
      value,
      scaled: i % 5 === 4,
    });
    if (score) {
      await wodService.approveScore(score.id);
      scoreCount++;
    }
  }
}
console.log(`✓ ${scoreCount} WOD scores`);
