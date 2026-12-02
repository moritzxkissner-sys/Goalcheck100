import type { FollowUpTask } from "./follow-ups";

const MAX_BWS = 999_999_999;

/** Empty input is null; malformed or out-of-range input is undefined. */
export function parseBwsInput(value: unknown): number | null | undefined {
  if (value === null) return null;
  let normalized: string;
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) return undefined;
    normalized = String(value);
    if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return undefined;
  } else if (typeof value === "string") {
    const text = value.trim();
    if (!text) return null;
    if (!/^(?:\d+|[1-9]\d{0,2}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(text))
      return undefined;
    normalized = text.replace(/\./g, "").replace(",", ".");
  } else return undefined;
  const amount = Number(normalized);
  return Number.isFinite(amount) && amount <= MAX_BWS ? amount : undefined;
}

/** A status-only mutation never carries the original offer value. */
export function parseFollowUpCompletionInput(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (
    Object.keys(input).length !== 2 ||
    !Object.hasOwn(input, "status") ||
    !Object.hasOwn(input, "realized_bws")
  )
    return null;
  if (input.status === "pending" && input.realized_bws === null)
    return { status: "pending" as const, realized_bws: null };
  if (typeof input.realized_bws !== "number") return null;
  const realized = parseBwsInput(input.realized_bws);
  if (input.status !== "completed" || realized == null) return null;
  return { status: "completed" as const, realized_bws: realized };
}

const berlinDay = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Berlin",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Pass the complete loaded calendar data, before applying display filters. */
export function weeklyBwsTotals(
  tasks: ReadonlyArray<
    Pick<FollowUpTask, "start_time" | "status" | "offer_bws" | "realized_bws">
  >,
  weekStartDay: string,
): { possible: number; realized: number } {
  const start = new Date(`${weekStartDay}T00:00:00Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(weekStartDay) ||
    !Number.isFinite(start.getTime()) ||
    start.toISOString().slice(0, 10) !== weekStartDay
  )
    return { possible: 0, realized: 0 };
  // Calendar arithmetic on day labels stays correct across Berlin DST changes.
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  const firstDay = start.toISOString().slice(0, 10);
  start.setUTCDate(start.getUTCDate() + 7);
  const afterLastDay = start.toISOString().slice(0, 10);
  let possible = 0n;
  let realized = 0n;
  for (const task of tasks) {
    const date = new Date(task.start_time);
    if (!Number.isFinite(date.getTime())) continue;
    const day = berlinDay.format(date);
    if (day < firstDay || day >= afterLastDay) continue;
    const amount = parseBwsInput(
      task.status === "completed" ? task.realized_bws : task.offer_bws,
    );
    const cents = BigInt(amount == null ? 0 : Math.round(amount * 100));
    if (task.status === "completed") realized += cents;
    else if (task.status === "pending" || task.status === "rescheduled")
      possible += cents;
  }
  return { possible: Number(possible) / 100, realized: Number(realized) / 100 };
}
