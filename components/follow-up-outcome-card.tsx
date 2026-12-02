"use client";

import { CalendarX2, CalendarClock, Heart } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import type { FollowUpOutcome, FollowUpTask } from "@/lib/follow-ups";
import styles from "./follow-up-calendar.module.css";

const outcomes = [
  {
    value: "no_show",
    label: "Interessent Termin nicht eingehalten",
    short: "Nicht erschienen",
    name: "Nicht erschienen",
    Icon: CalendarX2,
  },
  {
    value: "reschedule_requested",
    label: "Interessent möchte Termin verschieben",
    short: "Verschieben",
    name: "Verschiebung gewünscht",
    Icon: CalendarClock,
  },
  { value: "sale", label: "Sale", short: "Sale", name: "Sale", Icon: Heart },
] as const;

export default function FollowUpOutcomeCard({
  task,
  children,
  className,
  style,
  title,
  onClick,
  onOutcome,
  onComplete,
  disabled,
  pending,
  list = false,
  actionsOnly = false,
}: {
  task: FollowUpTask;
  children: ReactNode;
  className: string;
  style?: CSSProperties;
  title?: string;
  onClick: () => void;
  onOutcome: (task: FollowUpTask, outcome: FollowUpOutcome | null) => void;
  onComplete?: (task: FollowUpTask) => void;
  disabled: boolean;
  pending: boolean;
  list?: boolean;
  actionsOnly?: boolean;
}) {
  const result = outcomes.find(
    (outcome) => outcome.value === task.outcome_status,
  );
  return (
    <div
      role="group"
      aria-label={`Termin ${task.customer_name}`}
      className={list ? styles.outcomeListCard : styles.outcomeCard}
      style={style}
      data-outcome={task.outcome_status ?? "none"}
      data-type={task.appointment_type ?? "unknown"}
    >
      {!actionsOnly && (
        <button
          type="button"
          data-status={task.status}
          data-type={task.appointment_type ?? "unknown"}
          className={className}
          title={title}
          onClick={onClick}
          disabled={pending}
        >
          {children}
          {result && (
            <small className={styles.eventStatus}>
              Ergebnis: {result.name}
            </small>
          )}
        </button>
      )}
      {!actionsOnly && onComplete && task.status !== "completed" && (
        <button
          type="button"
          className={styles.quickComplete}
          disabled={disabled || pending}
          title={`${new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 }).format(task.offer_bws ?? 0)} BWS als umgesetzt übernehmen`}
          onClick={() => onComplete(task)}
        >
          {pending ? "Wird abgeschlossen …" : "Angebot abgeschlossen"}
        </button>
      )}
      {actionsOnly && (
        <div className={styles.outcomeFooter} aria-busy={pending}>
          <span className={styles.outcomeLabel}>
            {pending
              ? "Ergebnis wird gespeichert …"
              : result
                ? `Ergebnis: ${result.name}`
                : "Kein Ergebnisstatus"}
          </span>
          <div className={styles.outcomeActions}>
            {outcomes.map(({ value, label, short, Icon }) => {
              const selected = task.outcome_status === value;
              return (
                <button
                  key={value}
                  type="button"
                  data-outcome={value}
                  aria-label={label}
                  aria-pressed={selected}
                  title={
                    selected ? `${label} – erneut klicken zum Entfernen` : label
                  }
                  disabled={disabled || pending}
                  onClick={() => onOutcome(task, selected ? null : value)}
                >
                  <Icon size={13} aria-hidden="true" />
                  <span className={styles.outcomeShort}>{short}</span>
                  <span className={styles.outcomeFull}>{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
