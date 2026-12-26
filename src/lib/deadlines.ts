import type { DeadlineInfo, GrantRecord } from "./types";

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function deadlineInfo(grant: GrantRecord, today = new Date()): DeadlineInfo {
  if (!grant.deadlineSort) {
    if (grant.rolling) {
      return { daysRemaining: null, countdownLabel: "Rolling window", urgency: "rolling" };
    }
    return {
      daysRemaining: null,
      countdownLabel: grant.deadlineConfirm ? "Date to confirm" : "No dated deadline",
      urgency: "none",
    };
  }

  const due = startOfDay(new Date(`${grant.deadlineSort}T00:00:00`));
  const now = startOfDay(today);
  const daysRemaining = Math.round((due.getTime() - now.getTime()) / 86400000);

  if (daysRemaining < 0) {
    const days = Math.abs(daysRemaining);
    return {
      daysRemaining,
      countdownLabel: `${days} day${days === 1 ? "" : "s"} past`,
      urgency: "overdue",
    };
  }
  if (daysRemaining === 0) {
    return { daysRemaining, countdownLabel: "Due today", urgency: "soon" };
  }
  if (daysRemaining <= 21) {
    return {
      daysRemaining,
      countdownLabel: `${daysRemaining} day${daysRemaining === 1 ? "" : "s"} left`,
      urgency: "soon",
    };
  }
  if (daysRemaining <= 60) {
    return {
      daysRemaining,
      countdownLabel: `${daysRemaining} days left`,
      urgency: "upcoming",
    };
  }
  return {
    daysRemaining,
    countdownLabel: `${daysRemaining} days left`,
    urgency: "later",
  };
}

export function deadlineText(grant: GrantRecord): string {
  if (!grant.deadlineConfirm) return grant.deadlineLabel;
  if (grant.deadlineLabel.toLowerCase().includes("to confirm")) return grant.deadlineLabel;
  return `${grant.deadlineLabel} (to confirm)`;
}

export function compareDeadlines(a: GrantRecord, b: GrantRecord): number {
  if (a.deadlineSort && b.deadlineSort) {
    if (a.deadlineSort !== b.deadlineSort) return a.deadlineSort.localeCompare(b.deadlineSort);
    return a.id.localeCompare(b.id);
  }
  if (a.deadlineSort) return -1;
  if (b.deadlineSort) return 1;
  if (a.rolling !== b.rolling) return a.rolling ? 1 : -1;
  return a.id.localeCompare(b.id);
}
