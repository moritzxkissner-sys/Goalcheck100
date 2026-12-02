import { isoToBerlinLocal, type FollowUpTask } from "./follow-ups";
import { CALENDAR_START_HOUR } from "./calendar-hours";

export const CALENDAR_HOUR_HEIGHT = 44;
export const CALENDAR_EVENT_MIN_HEIGHT = 68;
export const CALENDAR_DAY_MIN_WIDTH = 128;

// Reserve the wrapped text height at the narrowest lane, including whole words.
// A wider viewport can add space; every lane retains this minimum width.
function textLines(text: string) {
  const capacity = 15;
  let lines = 1;
  let used = 0;
  for (const word of text.split(/\s+/)) {
    const length = Array.from(word).length;
    if (used && used + 1 + length > capacity) {
      lines++;
      used = 0;
    }
    const total = used + (used ? 1 : 0) + length;
    lines += Math.max(0, Math.ceil(total / capacity) - 1);
    used = total ? ((total - 1) % capacity) + 1 : 0;
  }
  return lines;
}

/** Keep the shared time axis fixed; cards never push later hours down. */
export function layoutCalendarDay(tasks: FollowUpTask[]) {
  const minute = (iso: string) => {
    const local = isoToBerlinLocal(iso);
    return Number(local.slice(11, 13)) * 60 + Number(local.slice(14, 16));
  };
  const sorted = tasks
    .map((task) => {
      const start = minute(task.start_time);
      const end = minute(task.end_time);
      const top =
        ((start - CALENDAR_START_HOUR * 60) * CALENDAR_HOUR_HEIGHT) / 60;
      const height = Math.max(
        CALENDAR_EVENT_MIN_HEIGHT,
        32 +
          (textLines(task.customer_name) + textLines(task.offer_subject)) * 14 +
          (task.outcome_status ? 42 : 0) +
          (task.status !== "completed" ? 30 : 0) +
          (task.status !== "pending" ? 16 : 0),
        ((end - start) * CALENDAR_HOUR_HEIGHT) / 60,
      );
      return { task, top, height, lane: 0, lanes: 1 };
    })
    .sort((a, b) => a.top - b.top || a.task.id.localeCompare(b.task.id));
  let group: typeof sorted = [];
  let laneEnds: number[] = [];
  let groupEnd = -Infinity;
  const finish = () => {
    for (const entry of group) entry.lanes = laneEnds.length;
    group = [];
    laneEnds = [];
  };
  for (const entry of sorted) {
    if (entry.top >= groupEnd) finish();
    let lane = laneEnds.findIndex((end) => end <= entry.top);
    if (lane === -1) lane = laneEnds.length;
    entry.lane = lane;
    laneEnds[lane] = entry.top + entry.height;
    groupEnd = Math.max(...laneEnds);
    group.push(entry);
  }
  finish();
  return sorted;
}
