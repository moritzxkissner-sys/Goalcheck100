"use client";
import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type FormEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  Calculator,
  Car,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Cross,
  ExternalLink,
  GraduationCap,
  HeartPulse,
  House,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Plus,
  Share2,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  Trophy,
  Umbrella,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  addCancellation,
  addEntry,
  updateEntry,
  removeCancellation,
  removeEntry,
  saveGoal,
  createTeamCalendarEntry,
  removeTeamCalendarEntry,
  loadTeamCalendarMonth,
} from "@/app/actions";
import { signOut } from "@/app/login/actions";
import {
  berlinDate,
  calculateMetrics,
  agencyMetrics,
  dailyWinners,
  rankDailyPartners,
  categories,
  historicalCategories,
  transactionTypes,
  currentMonth,
  initials,
  monthBounds,
  monthLabel,
  number,
  rankPartners,
  dailyShareText,
  type DashboardData,
  type Cancellation,
  type DailyPartner,
  type Entry,
  type Partner,
} from "@/lib/metrics";
import { cancellationSchema, entrySchema, goalSchema } from "@/lib/validation";
import { demoData } from "@/lib/demo";
import FixedCostsPanel from "@/components/fixed-costs";
import TeamCalendar from "@/components/team-calendar";
import InsureQuiz from "@/components/insure-quiz";
import TrainingDocuments from "@/components/training-documents";
import LearningDashboard from "@/components/learning-dashboard";
import InsurerDirectory from "@/components/insurer-directory";
import FollowUpCalendar from "@/components/follow-up-calendar";
import SaleSuccessModal from "./sale-success-modal";
import SaleSplitFields from "./sale-split-fields";
import Underwriting from "./underwriting";
import {
  splitBws,
  applyDemoSale,
  salePartnerOptions,
} from "@/lib/sale-sharing";
import OfferManager from "@/components/offer-manager";
import type { TeamCalendarEntry, TeamCalendarInput } from "@/lib/team-calendar";

const categoryIcons = {
  Rechtsschutz: ShieldCheck,
  Kfz: Car,
  Haftpflicht: Umbrella,
  Hausrat: House,
  Wohngebäude: House,
  Unfall: Cross,
  Krankenversicherung: HeartPulse,
  "Recht und Heim": House,
  "Reis Protect 365": ShieldCheck,
  "Top Schutzbrief": ShieldCheck,
  Lebensversicherung: HeartPulse,
  Sonstiges: Wallet,
};
const categoryColors = [
  "#428cff",
  "#a58aff",
  "#52b8ed",
  "#e8ad61",
  "#6bc6b0",
  "#ed8298",
  "#7286ee",
  "#969ba8",
];
type View =
  | "overview"
  | "entries"
  | "fixedCosts"
  | "team"
  | "commissions"
  | "offers"
  | "underwriting"
  | "cancellations"
  | "training"
  | "quiz";

const learnSpotUrl = "https://araglearnspot.avendoo.de/ui/index#/start";

function msUntilNextBerlinDay(now = new Date()) {
  const today = berlinDate(now);
  const current = now.getTime();
  let lower = current;
  let upper = current + 30 * 60 * 60 * 1000;
  while (upper - lower > 1000) {
    const middle = Math.floor((lower + upper) / 2);
    if (berlinDate(new Date(middle)) === today) lower = middle;
    else upper = middle;
  }
  return Math.max(1, upper - current + 250);
}

function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="modal glass"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      aria-labelledby="modal-title"
    >
      <div className="modal-header">
        <h2 id="modal-title">{title}</h2>
        <button
          className="icon-button"
          aria-label="Schließen"
          onClick={onClose}
        >
          <X size={21} />
        </button>
      </div>
      {children}
    </dialog>
  );
}

function ProgressChart({
  entries,
  cancellations,
  target,
  month,
}: {
  entries: Entry[];
  cancellations: Cancellation[];
  target: number;
  month: string;
}) {
  const { days } = monthBounds(month);
  const today = berlinDate();
  const lastDay =
    month === today.slice(0, 7)
      ? Number(today.slice(8))
      : month < today.slice(0, 7)
        ? days
        : 0;
  const cumulative = Array.from(
    { length: lastDay + 1 },
    (_, i) =>
      Math.round(
        (entries
          .filter((e) => Number(e.occurred_on.slice(8)) <= i)
          .reduce((s, e) => s + e.amount, 0) -
          cancellations
            .filter((c) => Number(c.occurred_on.slice(8)) <= i)
            .reduce((s, c) => s + c.amount, 0)) *
          100,
      ) / 100,
  );
  const scaleMin = Math.min(0, ...cumulative) * 1.15;
  const scaleMax = Math.max(target, 1, ...cumulative) * 1.15;
  const span = scaleMax - scaleMin;
  const y = (value: number) => 170 - ((value - scaleMin) / span) * 140;
  const zeroY = y(0);
  const points = cumulative.map((v, i) => `${40 + (i / days) * 620},${y(v)}`);
  const targetY = y(target);
  return (
    <div className="chart">
      <svg
        viewBox="0 0 690 215"
        role="img"
        aria-label={`Kumulierte BWS im ${monthLabel(month)}: ${number(cumulative.at(-1) ?? 0, 2)} von ${number(target, 2)} BWS`}
      >
        <defs>
          <linearGradient id="chart-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2b85ff" stopOpacity=".26" />
            <stop offset="100%" stopColor="#2b85ff" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3].map((i) => (
          <g key={i}>
            <line
              x1="40"
              x2="660"
              y1={30 + i * 47}
              y2={30 + i * 47}
              stroke="#ffffff"
              strokeOpacity=".055"
            />
            <text
              x="29"
              y={34 + i * 47}
              textAnchor="end"
              fill="#757c8c"
              fontSize="11"
            >
              {number((scaleMax - (span * i) / 3) / 1000, 1)}k
            </text>
          </g>
        ))}
        <line
          x1="40"
          x2="660"
          y1={targetY}
          y2={targetY}
          stroke="#62728b"
          strokeDasharray="5 6"
        />
        <text
          x="660"
          y={targetY - 9}
          textAnchor="end"
          fill="#8c97a9"
          fontSize="11"
        >
          Monatsziel
        </text>
        {points.length > 1 && (
          <>
            <path
              d={`M ${points.join(" L ")} L ${40 + (lastDay / days) * 620},${zeroY} L 40,${zeroY} Z`}
              fill="url(#chart-fill)"
            />
            <polyline
              points={points.join(" ")}
              fill="none"
              stroke="#428dff"
              strokeWidth="3"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <circle
              cx={40 + (lastDay / days) * 620}
              cy={y(cumulative.at(-1) ?? 0)}
              r="4.5"
              fill="#7ab0ff"
              stroke="#172a47"
              strokeWidth="4"
            />
          </>
        )}
        {[1, 5, 10, 15, 20, 25, days].map((d) => (
          <text
            key={d}
            x={40 + (d / days) * 620}
            y="202"
            textAnchor="middle"
            fill="#757c8c"
            fontSize="11"
          >
            {String(d).padStart(2, "0")}
          </text>
        ))}
      </svg>
    </div>
  );
}

function TeamChart({ partners }: { partners: Partner[] }) {
  const highest = Math.max(1, ...partners.flatMap((p) => [p.total, p.target]));
  const roughStep = highest / 4;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const step =
    [1, 2, 5, 10]
      .map((factor) => factor * magnitude)
      .find((value) => value >= roughStep) ?? magnitude * 10;
  const scale = step * 4;

  return (
    <article className="glass team-chart-card" data-testid="team-chart">
      <div className="section-heading">
        <div>
          <h2>Team im Vergleich</h2>
          <p>Erreichte BWS und persönliches Monatsziel</p>
        </div>
        <div className="team-chart-legend" aria-hidden="true">
          <span>
            <i className="achieved" /> Erreicht
          </span>
          <span>
            <i className="target" /> Ziel
          </span>
        </div>
      </div>
      <div className="team-chart-axis" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((tick) => (
          <span key={tick}>{number(tick * step)}</span>
        ))}
      </div>
      <div
        className="team-chart-members"
        role="list"
        aria-label="BWS-Vergleich nach Vertriebspartner"
      >
        {partners.map((partner) => (
          <div
            className="team-chart-member"
            role="listitem"
            key={partner.user_id}
            aria-label={`${partner.full_name}: ${number(partner.total, 2)} BWS erreicht, Monatsziel ${number(partner.target, 2)} BWS`}
          >
            <strong>{partner.full_name}</strong>
            <div className="team-chart-series" aria-hidden="true">
              <div className="team-chart-line">
                <span>Erreicht</span>
                <div className="team-chart-plot">
                  <i
                    className="team-chart-bar achieved"
                    style={{
                      width: `${Math.max(0, Math.min(100, (partner.total / scale) * 100))}%`,
                    }}
                  />
                </div>
                <span>{number(partner.total, 2)}</span>
              </div>
              <div className="team-chart-line">
                <span>Ziel</span>
                <div className="team-chart-plot">
                  <i
                    className="team-chart-bar target"
                    style={{
                      width: `${Math.min(100, (partner.target / scale) * 100)}%`,
                    }}
                  />
                </div>
                <span>{number(partner.target, 2)}</span>
              </div>
            </div>
          </div>
        ))}
        {partners.length === 0 && (
          <p className="empty-copy">Noch keine Vertriebspartner vorhanden.</p>
        )}
      </div>
      <p className="team-chart-footnote">
        Skala und Balken passen sich dem aktuellen Teamstand an · BWS
      </p>
    </article>
  );
}

function DailyChart({
  partners,
  date,
}: {
  partners: DailyPartner[];
  date: string;
}) {
  const ranked = rankDailyPartners(partners);
  const scale = Math.max(1, ...ranked.map((partner) => partner.total));
  const label = new Intl.DateTimeFormat("de-DE", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T12:00:00Z`));

  return (
    <article className="glass daily-chart-card" data-testid="daily-chart">
      <div className="section-heading">
        <div>
          <h2>Unsere Performance</h2>
          <p>{label} · BWS heute</p>
        </div>
        <Activity size={21} className="blue" aria-hidden="true" />
      </div>
      <div
        className="daily-chart-list"
        role="list"
        aria-label="Tages-BWS im Vergleich"
      >
        {ranked.map((partner) => (
          <div
            className="daily-chart-item"
            role="listitem"
            key={partner.user_id}
            aria-label={`${partner.full_name}: ${number(partner.total, 2)} BWS heute`}
          >
            <span>{partner.full_name}</span>
            <div className="daily-chart-track" aria-hidden="true">
              <i
                style={{
                  width: `${Math.max(0, Math.min(100, (partner.total / scale) * 100))}%`,
                }}
              />
            </div>
            <strong>{number(partner.total, 2)} BWS</strong>
          </div>
        ))}
      </div>
      <p className="team-chart-footnote">
        Netto-BWS nach Abschlüssen und Stornos.
      </p>
    </article>
  );
}

export default function Dashboard({
  initial,
  demo = false,
}: {
  initial: DashboardData;
  demo?: boolean;
}) {
  const router = useRouter();
  const [demoState, setData] = useState(initial);
  const data = demo ? demoState : initial;
  const [view, setView] = useState<View>("overview");
  const [modal, setModal] = useState<
    "entry" | "cancellation" | "goal" | "help" | "account" | null
  >(null);
  const [deleting, setDeleting] = useState<Entry | null>(null);
  const [deletingCancellation, setDeletingCancellation] =
    useState<Cancellation | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const [filter, setFilter] = useState("Alle");
  const [calendarOpenSignal, setCalendarOpenSignal] = useState(0);
  const demoCalendarEntries = useRef<TeamCalendarEntry[]>(
    initial.calendarEntries,
  );
  const [saleSuccess, setSaleSuccess] = useState(false);
  const [editingEntry, setEditingEntry] = useState<Entry | null>(null);
  const [saleAmount, setSaleAmount] = useState(0);
  const entrySaving = useRef(false);
  const entryId = useRef("");
  const cancellationId = useRef("");
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const resetToday = () => {
      if (!demo) {
        router.refresh();
        return;
      }
      const today = berlinDate();
      setData((old) =>
        old.daily.date === today
          ? old
          : {
              ...old,
              daily: {
                date: today,
                partners: old.daily.partners.map((partner) => ({
                  ...partner,
                  total: 0,
                })),
              },
            },
      );
    };
    const scheduleMidnight = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        resetToday();
        scheduleMidnight();
      }, msUntilNextBerlinDay());
    };
    const refreshAfterReturn = () => {
      if (document.visibilityState !== "visible") return;
      resetToday();
      scheduleMidnight();
    };
    scheduleMidnight();
    window.addEventListener("focus", refreshAfterReturn);
    document.addEventListener("visibilitychange", refreshAfterReturn);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", refreshAfterReturn);
      document.removeEventListener("visibilitychange", refreshAfterReturn);
    };
  }, [demo, router]);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 5000);
    return () => clearTimeout(timer);
  }, [message]);
  const metrics = calculateMetrics(
    data.entries,
    data.target,
    data.month,
    berlinDate(),
    data.cancellations,
  );
  const partners = rankPartners(
    data.partners.map((p) =>
      p.user_id === data.userId
        ? {
            ...p,
            total: metrics.total,
            target: data.target,
            entry_count: data.entries.filter((e) => e.user_id === data.userId)
              .length,
          }
        : p,
    ),
  );
  const agency = agencyMetrics(partners);
  const teamTotal = agency.total;
  const winners = dailyWinners(data.daily.partners);
  const dailyPartners = rankDailyPartners(data.daily.partners);
  const winnerIds = new Set(winners.map((p) => p.user_id));
  const visibleCategories = historicalCategories.filter(
    (c) => c !== "Kfz" || data.entries.some((e) => e.category === "Kfz"),
  );
  const rank = partners.findIndex((p) => p.user_id === data.userId) + 1;
  const shownEntries = data.entries.filter(
    (e) => filter === "Alle" || e.category === filter,
  );
  const grossBws = data.entries.reduce((sum, e) => sum + e.amount, 0);
  async function shareDaily() {
    const summary = dailyShareText(dailyPartners, data.daily.date, demo);
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: "Goal Track · Tagesrangliste",
          text: summary,
        });
        return;
      } catch (cause) {
        if (cause instanceof DOMException && cause.name === "AbortError")
          return;
      }
    }
    try {
      await navigator.clipboard.writeText(summary);
      setMessage("Tagesrangliste in die Zwischenablage kopiert.");
    } catch {
      setMessage("Teilen war nicht möglich. Bitte versuche es erneut.");
    }
  }
  const openEntry = () => {
    setEditingEntry(null);
    setSaleAmount(0);
    entryId.current = crypto.randomUUID();
    setError("");
    setModal("entry");
  };
  const openCancellation = () => {
    cancellationId.current = crypto.randomUUID();
    setError("");
    setModal("cancellation");
  };
  const close = () => {
    if (!pending) {
      setModal(null);
      setDeleting(null);
      setDeletingCancellation(null);
      setError("");
    }
  };
  const changeMonth = (direction: number) => {
    const d = new Date(`${data.month}-01T12:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + direction);
    const month = d.toISOString().slice(0, 7);
    if (demo) {
      setData((old) => ({
        ...demoData(month),
        fixedCosts: old.fixedCosts,
        calendarEntries: demoCalendarEntries.current,
      }));
      setMessage("Demo-Monat mit Beispieldaten geöffnet.");
    } else router.push(`/?month=${month}`, { scroll: false });
  };
  function handleEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (entrySaving.current) return;
    setError("");
    const form = new FormData(event.currentTarget);
    const input = {
      id: entryId.current,
      amount: Number(String(form.get("amount")).replace(",", ".")),
      category: form.get("category"),
      transaction_type: form.get("transaction_type"),
      occurred_on: form.get("occurred_on"),
      customer_name: form.get("customer_name"),
      partner_id: form.get("partner_id") || null,
      owner_percent: Number(form.get("owner_percent")),
    };
    const parsed = entrySchema.safeParse(input);
    if (!parsed.success || String(input.occurred_on) > berlinDate()) {
      setError(
        "Bitte prüfe Betrag und Datum. Zukünftige Einträge sind nicht möglich.",
      );
      return;
    }
    entrySaving.current = true;
    startTransition(async () => {
      try {
        let created = !editingEntry;
        if (!demo) {
          const result = editingEntry
            ? await updateEntry(parsed.data)
            : await addEntry(parsed.data);
          if (result.error) {
            setError(result.error);
            return;
          }
          if ("created" in result) created = !!result.created;
        }
        if (demo)
          setData((old) =>
            applyDemoSale(
              old,
              { ...parsed.data, note: "", user_id: old.userId },
              editingEntry,
            ),
          );
        setModal(null);
        if (created) setSaleSuccess(true);
        setMessage(
          "BWS gespeichert. Dein Fortschritt und die Teamwertung sind aktualisiert.",
        );
        if (!demo) router.refresh();
      } catch {
        setError("Keine Verbindung. Bitte versuche es erneut.");
      } finally {
        entrySaving.current = false;
      }
    });
  }
  function handleCancellation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const input = {
      id: cancellationId.current,
      amount: Number(String(form.get("amount")).replace(",", ".")),
      occurred_on: form.get("occurred_on"),
      reason: form.get("reason"),
    };
    const parsed = cancellationSchema.safeParse(input);
    if (!parsed.success || String(input.occurred_on) > berlinDate()) {
      setError("Bitte prüfe Storno-Betrag und Datum.");
      return;
    }
    startTransition(async () => {
      try {
        if (!demo) {
          const result = await addCancellation(parsed.data);
          if (result.error) {
            setError(result.error);
            return;
          }
        }
        if (demo)
          setData((old) => ({
            ...old,
            cancellations: parsed.data.occurred_on.startsWith(old.month)
              ? [
                  { ...parsed.data, user_id: old.userId },
                  ...old.cancellations,
                ].sort((a, b) => b.occurred_on.localeCompare(a.occurred_on))
              : old.cancellations,
            daily: {
              ...old.daily,
              partners: old.daily.partners.map((p) =>
                p.user_id === old.userId &&
                parsed.data.occurred_on === old.daily.date
                  ? {
                      ...p,
                      total:
                        Math.round((p.total - parsed.data.amount) * 100) / 100,
                    }
                  : p,
              ),
            },
          }));
        setModal(null);
        setMessage("Storno gespeichert. Die Netto-BWS wurden aktualisiert.");
        if (!demo) router.refresh();
      } catch {
        setError("Keine Verbindung. Bitte versuche es erneut.");
      }
    });
  }
  function handleGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const input = {
      month: data.month,
      target: Number(
        String(new FormData(event.currentTarget).get("target")).replace(
          ",",
          ".",
        ),
      ),
    };
    if (!goalSchema.safeParse(input).success) {
      setError("Bitte gib ein gültiges Ziel größer als 0 ein.");
      return;
    }
    startTransition(async () => {
      try {
        if (!demo) {
          const result = await saveGoal(input);
          if (result.error) {
            setError(result.error);
            return;
          }
        }
        if (demo) setData((old) => ({ ...old, target: input.target }));
        setModal(null);
        setMessage("Dein Monatsziel wurde gespeichert.");
        if (!demo) router.refresh();
      } catch {
        setError("Keine Verbindung. Bitte versuche es erneut.");
      }
    });
  }
  function handleDelete() {
    if (!deleting) return;
    const id = deleting.id;
    startTransition(async () => {
      try {
        if (!demo) {
          const result = await removeEntry(id);
          if (result.error) {
            setError(result.error);
            return;
          }
        }
        if (demo) setData((old) => applyDemoSale(old, null, deleting));
        setDeleting(null);
        setMessage("Eintrag gelöscht. Die BWS-Werte wurden aktualisiert.");
        if (!demo) router.refresh();
      } catch {
        setError("Keine Verbindung. Bitte versuche es erneut.");
      }
    });
  }
  function handleDeleteCancellation() {
    if (!deletingCancellation) return;
    const cancellation = deletingCancellation;
    startTransition(async () => {
      try {
        if (!demo) {
          const result = await removeCancellation(cancellation.id);
          if (result.error) {
            setError(result.error);
            return;
          }
        }
        if (demo)
          setData((old) => ({
            ...old,
            cancellations: old.cancellations.filter(
              (c) => c.id !== cancellation.id,
            ),
            daily: {
              ...old.daily,
              partners: old.daily.partners.map((p) =>
                p.user_id === old.userId &&
                cancellation.occurred_on === old.daily.date
                  ? {
                      ...p,
                      total:
                        Math.round((p.total + cancellation.amount) * 100) / 100,
                    }
                  : p,
              ),
            },
          }));
        setDeletingCancellation(null);
        setMessage("Storno gelöscht. Die Netto-BWS wurden aktualisiert.");
        if (!demo) router.refresh();
      } catch {
        setError("Keine Verbindung. Bitte versuche es erneut.");
      }
    });
  }
  const nav = [
    { id: "overview" as const, label: "Übersicht", icon: LayoutDashboard },
    { id: "entries" as const, label: "Meine Einträge", icon: Wallet },
    { id: "fixedCosts" as const, label: "Meine Fixkosten", icon: Calculator },
    { id: "team" as const, label: "Team", icon: Users },
    { id: "commissions" as const, label: "Provisionen", icon: TrendingUp },
    { id: "offers" as const, label: "Angebotsmanager", icon: ScrollText },
    { id: "underwriting" as const, label: "Underwriting", icon: ShieldCheck },
    { id: "cancellations" as const, label: "Kündigungen", icon: X },
    { id: "training" as const, label: "Weiterbildung", icon: GraduationCap },
    { id: "quiz" as const, label: "InsureQuiz", icon: ListChecks },
  ];
  const selectView = (next: View) => {
    setView(next);
    if (next === "fixedCosts" && data.month !== currentMonth()) {
      if (demo)
        setData((old) => ({
          ...demoData(currentMonth()),
          fixedCosts: old.fixedCosts,
          calendarEntries: demoCalendarEntries.current,
        }));
      else router.push("/", { scroll: false });
    }
  };
  const teamTable = (compact = false) => (
    <div className="team-table" role="table" aria-label="Team-Rangliste">
      <div className="team-row table-head" role="row">
        <span role="columnheader">Rang</span>
        <span role="columnheader">Vertriebspartner</span>
        <span role="columnheader">BWS gesamt</span>
        <span role="columnheader">Ziel erreicht</span>
      </div>
      {partners.slice(0, compact ? 4 : undefined).map((p, i) => (
        <div
          className={`team-row ${p.user_id === data.userId ? "is-you" : ""}`}
          role="row"
          key={p.user_id}
        >
          <span className={`rank rank-${i}`} role="cell">
            {i === 0 ? <Trophy size={16} /> : String(i + 1).padStart(2, "0")}
          </span>
          <div className="partner" role="cell">
            <span className={`avatar avatar-${i % 4}`}>
              {initials(p.full_name)}
            </span>
            <span>
              {p.full_name}
              {p.user_id === data.userId && <em>Du</em>}
            </span>
          </div>
          <strong role="cell">
            {number(p.total, 2)}
            <small> BWS</small>
          </strong>
          <div className="table-progress" role="cell">
            <span>{number((p.total / p.target) * 100, 1)} %</span>
            <div className="track">
              <i
                style={{
                  width: `${Math.max(0, Math.min(100, (p.total / p.target) * 100))}%`,
                }}
              />
            </div>
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href={demo ? "/demo" : "/"}>
          <span className="brand-mark">
            <Target size={27} strokeWidth={2.2} />
          </span>
          <span>
            Goal<span className="brand-light">Track</span>
            <small>SALES PERFORMANCE</small>
          </span>
        </a>
        <div className="workspace-label">DEIN WORKSPACE</div>
        <nav aria-label="Hauptnavigation">
          {nav
            .filter((item) => item.id !== "quiz")
            .map((item) => (
              <div key={item.id}>
                <button
                  className={`nav-item ${view === item.id ? "active" : ""}`}
                  onClick={() => selectView(item.id)}
                  aria-current={view === item.id ? "page" : undefined}
                >
                  <item.icon size={20} />
                  <span>{item.label}</span>
                  {item.id === "team" && (
                    <span className="nav-count">{partners.length}</span>
                  )}
                </button>
                {item.id === "cancellations" && (
                  <div className="sidebar-subnav">
                    <button
                      className={`sidebar-sublink ${view === "cancellations" ? "active" : ""}`}
                      onClick={() => selectView("cancellations")}
                      aria-current={
                        view === "cancellations" ? "page" : undefined
                      }
                    >
                      Vorversicherungen
                    </button>
                  </div>
                )}
              </div>
            ))}
          <div className="sidebar-subnav" aria-label="Weiterbildung">
            <a
              className="sidebar-sublink"
              href={learnSpotUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              ARAG LearnSpot <ExternalLink size={14} aria-hidden="true" />
            </a>
            <button
              className={`sidebar-sublink ${view === "quiz" ? "active" : ""}`}
              onClick={() => selectView("quiz")}
              aria-current={view === "quiz" ? "page" : undefined}
            >
              InsureQuiz <ListChecks size={14} aria-hidden="true" />
            </button>
          </div>
        </nav>
        <div className="sidebar-bottom">
          <div className="team-note">
            <span className="mini-target">
              <Target size={19} />
            </span>
            <strong>Gemeinsam mehr erreichen.</strong>
            <p>Jeder Abschluss zählt.</p>
          </div>
          <button className="nav-item" onClick={() => setModal("help")}>
            <CircleHelp size={19} />
            Hilfe & Informationen
          </button>
          <div className="account">
            <span className="avatar">{initials(data.name)}</span>
            <div>
              <strong>{data.name}</strong>
              <small>Vertriebspartner</small>
            </div>
            <form action={signOut}>
              <button
                className="icon-button"
                aria-label={demo ? "Zur Anmeldung" : "Abmelden"}
              >
                <LogOut size={17} />
              </button>
            </form>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar backdrop-blur-xl">
          <div className="breadcrumb">
            Workspace <ChevronRight size={14} />
            <strong>{nav.find((n) => n.id === view)?.label}</strong>
          </div>
          <a className="mobile-brand" href={demo ? "/demo" : "/"}>
            <Target size={24} />
            Goal Track
          </a>
          <div className="topbar-right">
            <span className="private-label">
              <ShieldCheck size={15} />
              Dein persönlicher Bereich
            </span>
            <button
              className="avatar small-avatar"
              aria-label="Mein Konto"
              onClick={() => setModal("account")}
            >
              {initials(data.name)}
            </button>
          </div>
        </header>
        <main>
          {demo && (
            <div className="demo-banner">
              <span>
                <Sparkles size={14} />
                <strong>Demo-Modus</strong>
                <span>
                  Beispieldaten · Änderungen gelten nur bis zum Neuladen.
                </span>
              </span>
              <a href="/login">
                Anmelden <ArrowUpRight size={14} />
              </a>
            </div>
          )}
          <section className="page-heading">
            <div>
              <div className="eyebrow">
                {view === "team"
                  ? "HEUTE IM TEAM"
                  : view === "training" || view === "quiz"
                    ? "DEINE WEITERBILDUNG"
                    : view === "cancellations"
                      ? "NACH VERTRAGSENDE"
                      : view === "commissions" ||
                          view === "offers" ||
                          view === "underwriting"
                        ? "DEINE VERTRIEBSWERKZEUGE"
                        : view === "fixedCosts"
                          ? "DEIN PRIVATER KOSTENPLAN"
                          : "DEINE PERFORMANCE IM BLICK"}
              </div>
              <h1>
                {view === "overview" ? (
                  <>
                    Auf Kurs, {data.name.split(" ")[0]}
                    <span className="blue">.</span>
                  </>
                ) : view === "entries" ? (
                  "Meine Einträge"
                ) : view === "fixedCosts" ? (
                  "Meine Fixkosten"
                ) : view === "training" ? (
                  "Weiterbildung"
                ) : view === "quiz" ? (
                  "InsureQuiz"
                ) : view === "commissions" ? (
                  "Provisionen"
                ) : view === "offers" ? (
                  "Angebotsmanager"
                ) : view === "underwriting" ? (
                  "Underwriting"
                ) : view === "cancellations" ? (
                  "Vorversicherungen"
                ) : (
                  "Unser Team"
                )}
              </h1>
              <p>
                {view === "overview"
                  ? "Deine Ziele. Dein Fortschritt. Jeder Abschluss zählt."
                  : view === "entries"
                    ? "Alle deine Abschlüsse, an einem Ort."
                    : view === "fixedCosts"
                      ? "Deine laufenden Kosten. Nur für dich sichtbar."
                      : view === "training"
                        ? "Dein Zugang zur ARAG Lernplattform."
                        : view === "quiz"
                          ? "Dein Lernbereich für Fachberater, SalesPower und Versicherungswissen."
                          : view === "commissions"
                            ? "Ein Platz für deine Provisionsübersicht."
                            : view === "offers"
                              ? "Angebote, Termine und Nachfassaktionen an einem Ort."
                              : view === "underwriting"
                                ? "Anfragen an die Fachabteilungen – Rechtsschutz und SHU."
                                : view === "cancellations"
                                  ? "Kontaktwege für Kündigungen bei Vorversicherern."
                                  : "Abwesenheiten und Verfügbarkeiten im Überblick."}
              </p>
            </div>
            <div className="heading-actions">
              {view !== "team" &&
                view !== "fixedCosts" &&
                view !== "training" &&
                view !== "quiz" &&
                view !== "commissions" &&
                view !== "underwriting" &&
                view !== "offers" &&
                view !== "cancellations" && (
                  <div className="month-switch">
                    <button
                      aria-label="Vorheriger Monat"
                      onClick={() => changeMonth(-1)}
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <span>
                      <CalendarDays size={15} />
                      {monthLabel(data.month)}
                    </span>
                    <button
                      aria-label="Nächster Monat"
                      disabled={data.month >= currentMonth()}
                      onClick={() => changeMonth(1)}
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                )}
              {view !== "fixedCosts" &&
                view !== "training" &&
                view !== "quiz" &&
                view !== "commissions" &&
                view !== "offers" &&
                view !== "underwriting" &&
                view !== "cancellations" && (
                  <>
                    <button
                      className="secondary storno-button"
                      onClick={openCancellation}
                    >
                      <ArrowDownLeft size={17} /> Storno eintragen
                    </button>
                    <button
                      className="primary add-button"
                      onClick={
                        view === "team"
                          ? () => setCalendarOpenSignal((value) => value + 1)
                          : openEntry
                      }
                    >
                      <Plus size={18} />{" "}
                      {view === "team"
                        ? "Abwesenheit eintragen"
                        : "BWS hinzufügen"}
                    </button>
                  </>
                )}
            </div>
          </section>

          {view === "training" && (
            <>
              <LearningDashboard demo={demo} />
              <div className="learning-grid">
                <section
                  className="glass training-card"
                  aria-labelledby="training-title"
                >
                  <span className="training-icon">
                    <GraduationCap size={27} />
                  </span>
                  <div>
                    <div className="eyebrow">LERNPLATTFORM</div>
                    <h2 id="training-title">ARAG LearnSpot</h2>
                    <p>
                      Öffne deine Weiterbildungen und Lerninhalte im ARAG
                      LearnSpot.
                    </p>
                    <a
                      className="primary training-link"
                      href={learnSpotUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      LearnSpot öffnen{" "}
                      <ExternalLink size={17} aria-hidden="true" />
                    </a>
                  </div>
                </section>
                <TrainingDocuments userId={data.userId} demo={demo} />
                <section
                  className="glass training-card"
                  aria-labelledby="quiz-title"
                >
                  <span className="training-icon">
                    <ListChecks size={27} />
                  </span>
                  <div>
                    <div className="eyebrow">WISSEN TESTEN</div>
                    <h2 id="quiz-title">InsureQuiz</h2>
                    <p>
                      Entdecke Fachberaterzertifizierungen und SalesPower,
                      bearbeite Lernmodule und verfolge deinen Fortschritt.
                    </p>
                    <button
                      className="primary training-link"
                      onClick={() => selectView("quiz")}
                    >
                      Lernbereich öffnen{" "}
                      <ChevronRight size={17} aria-hidden="true" />
                    </button>
                  </div>
                </section>
              </div>
            </>
          )}
          {view === "quiz" && <InsureQuiz demo={demo} userId={data.userId} />}
          {view === "cancellations" && <InsurerDirectory />}
          {view === "offers" && (
            <>
              <OfferManager
                userId={data.userId}
                ownerName={data.name}
                ownerEmail={data.email}
                demo={demo}
              />
              <FollowUpCalendar demo={demo} ownerName={data.name} />
            </>
          )}
          {view === "underwriting" && (
            <Underwriting
              demo={demo}
              customers={[
                ...new Set(
                  data.entries.map((e) => e.customer_name).filter(Boolean),
                ),
              ]}
            />
          )}
          {view === "commissions" && (
            <section
              className="glass workspace-placeholder"
              aria-labelledby="placeholder-title"
            >
              <span className="training-icon">
                <TrendingUp size={27} />
              </span>
              <div>
                <div className="eyebrow">IN VORBEREITUNG</div>
                <h2 id="placeholder-title">Provisionsübersicht</h2>
                <p>
                  Deine persönliche BWS-Grundlage im {monthLabel(data.month)}:{" "}
                  <strong>{number(metrics.total, 2)} BWS</strong>. Gemeinsame
                  Abschlüsse sind anteilig berücksichtigt. Provisionssätze und
                  Auszahlungen sind noch nicht hinterlegt.
                </p>
              </div>
            </section>
          )}
          {view === "overview" && (
            <>
              <section className="metrics-grid" aria-label="Monatskennzahlen">
                <article className="metric glass">
                  <div className="metric-label">
                    BWS Gesamt{" "}
                    <span className="metric-icon">
                      <Wallet size={18} />
                    </span>
                  </div>
                  <div className="metric-value" data-testid="total-bws">
                    {number(metrics.total, 2)}
                    <span>BWS</span>
                  </div>
                  <div className="metric-foot">
                    <span className="blue">
                      <ArrowUpRight size={14} />
                      {metrics.count} Abschlüsse
                    </span>
                    <span>− {number(metrics.storno, 2)} BWS Storno</span>
                  </div>
                </article>
                <article className="metric glass">
                  <div className="metric-label">
                    Monatsziel{" "}
                    <span className="metric-icon">
                      <Target size={18} />
                    </span>
                  </div>
                  <div className="metric-value">
                    {number(data.target, 2)}
                    <span>BWS</span>
                  </div>
                  <button
                    className="text-button metric-foot"
                    onClick={() => {
                      setError("");
                      setModal("goal");
                    }}
                  >
                    Monatsziel anpassen <ArrowUpRight size={14} />
                  </button>
                </article>
                <article className="metric glass">
                  <div className="metric-label">
                    Noch offen{" "}
                    <span className="metric-icon">
                      <ArrowDownLeft size={18} />
                    </span>
                  </div>
                  <div className="metric-value">
                    {number(metrics.remaining, 2)}
                    <span>BWS</span>
                  </div>
                  <div className="metric-foot">
                    {metrics.remaining === 0 ? (
                      <span className="green">Monatsziel erreicht!</span>
                    ) : (
                      <span>Bis zu deinem Monatsziel</span>
                    )}
                  </div>
                </article>
                <article className="metric glass forecast-metric">
                  <div className="metric-label">
                    Prognose{" "}
                    <span className="metric-icon">
                      <TrendingUp size={18} />
                    </span>
                  </div>
                  <div className="metric-value">
                    {number(metrics.forecastPercent, 1)}
                    <span>%</span>
                  </div>
                  <div className="metric-foot">
                    <span className="blue">{number(metrics.forecast)} BWS</span>
                    <span>zum Monatsende</span>
                  </div>
                </article>
              </section>
              <section className="performance-grid">
                <article className="glass goal-card">
                  <div className="section-heading">
                    <h2>Dein Monatsziel</h2>
                    <span className="pill">
                      {metrics.progress >= 100 ? "Ziel erreicht" : "In Arbeit"}
                    </span>
                  </div>
                  <div className="ring-wrap">
                    <svg
                      className="progress-ring"
                      viewBox="0 0 210 210"
                      aria-hidden="true"
                    >
                      <defs>
                        <linearGradient
                          id="ring-gradient"
                          x1="0"
                          y1="1"
                          x2="1"
                          y2="0"
                        >
                          <stop stopColor="#235eff" />
                          <stop offset="1" stopColor="#70bbff" />
                        </linearGradient>
                      </defs>
                      <circle
                        cx="105"
                        cy="105"
                        r="88"
                        fill="none"
                        stroke="#ffffff0b"
                        strokeWidth="12"
                      />
                      <circle
                        cx="105"
                        cy="105"
                        r="88"
                        fill="none"
                        stroke="url(#ring-gradient)"
                        strokeWidth="12"
                        strokeLinecap="round"
                        strokeDasharray={`${(Math.min(100, metrics.progress) / 100) * 553} 553`}
                        transform="rotate(-90 105 105)"
                      />
                    </svg>
                    <div className="ring-content">
                      <Target size={22} />
                      <strong>
                        {number(metrics.progress, 1)}
                        <span>%</span>
                      </strong>
                      <span>vom Ziel erreicht</span>
                    </div>
                  </div>
                  <div className="goal-summary">
                    <strong>
                      {number(metrics.total, 2)}{" "}
                      <span>/ {number(data.target, 2)} BWS</span>
                    </strong>
                    <div className="goal-message">
                      <span className="mini-target">
                        <Activity size={17} />
                      </span>
                      <p>
                        {metrics.remaining === 0 ? (
                          "Stark! Du hast dein Monatsziel erreicht."
                        ) : data.month < currentMonth() ? (
                          "Dieser Monat ist abgeschlossen."
                        ) : (
                          <>
                            Noch{" "}
                            <strong>{number(metrics.dailyNeeded)} BWS</strong>{" "}
                            {metrics.elapsed === metrics.days
                              ? "heute"
                              : "pro verbleibendem Tag"}{" "}
                            bis zum Ziel.
                          </>
                        )}
                      </p>
                    </div>
                  </div>
                </article>
                <article className="glass trend-card">
                  <div className="section-heading">
                    <div>
                      <h2>Deine Entwicklung</h2>
                      <p>Kumulierte BWS im Monatsverlauf</p>
                    </div>
                    <span className="chart-legend">
                      <i />
                      BWS Gesamt
                    </span>
                  </div>
                  <div className="chart-value">
                    {number(metrics.total, 2)} <span>BWS</span>
                    <span className="chart-badge">
                      {number(metrics.progress, 1)} % erreicht
                    </span>
                  </div>
                  <ProgressChart
                    entries={data.entries}
                    cancellations={data.cancellations}
                    target={data.target}
                    month={data.month}
                  />
                  <div className="chart-footer">
                    <span>
                      <span className="tiny-dot" />
                      {monthLabel(data.month)}
                    </span>
                    <span>Ziel: {number(data.target)} BWS</span>
                  </div>
                </article>
              </section>
              <section className="bottom-grid">
                <article className="glass team-card">
                  <div className="section-heading">
                    <div>
                      <h2>
                        Team Performance{" "}
                        <span className="count-pill">{partners.length}</span>
                      </h2>
                      <p>Gemeinsam auf Erfolgskurs.</p>
                    </div>
                    <button
                      className="text-button"
                      onClick={() => setView("team")}
                    >
                      Alle ansehen <ChevronRight size={15} />
                    </button>
                  </div>
                  {teamTable(true)}
                  <div className="team-footer">
                    <span>
                      <Trophy size={15} />
                      Deine Platzierung
                    </span>
                    <strong>
                      {rank > 0 ? (
                        <>
                          Platz {rank} <span>von {partners.length}</span>
                        </>
                      ) : (
                        "Nicht in Teamwertung"
                      )}
                    </strong>
                  </div>
                </article>
                <article className="glass category-card">
                  <div className="section-heading">
                    <div>
                      <h2>Dein Produktmix</h2>
                      <p>BWS nach Versicherung</p>
                    </div>
                    <ShieldCheck size={19} className="muted" />
                  </div>
                  <div className="category-stack">
                    {visibleCategories.map((c, i) => {
                      const value = data.entries
                        .filter((e) => e.category === c)
                        .reduce((s, e) => s + e.amount, 0);
                      return value > 0 ? (
                        <i
                          key={c}
                          style={{
                            width: `${grossBws > 0 ? (value / grossBws) * 100 : 0}%`,
                            background: categoryColors[i],
                          }}
                          title={`${c}: ${number(value)} BWS`}
                        />
                      ) : null;
                    })}
                  </div>
                  <div className="category-list">
                    {visibleCategories
                      .map((c, i) => ({
                        c,
                        i,
                        value: data.entries
                          .filter((e) => e.category === c)
                          .reduce((s, e) => s + e.amount, 0),
                      }))
                      .filter((c) => c.value > 0)
                      .sort((a, b) => b.value - a.value)
                      .map(({ c, i, value }) => (
                        <div key={c}>
                          <span>
                            <i style={{ background: categoryColors[i] }} />
                            {c}
                          </span>
                          <strong>
                            {number(value, 2)} <small>BWS</small>
                          </strong>
                        </div>
                      ))}
                    {grossBws === 0 && (
                      <p className="empty-copy">
                        Dein Produktmix erscheint nach deinem ersten Eintrag.
                      </p>
                    )}
                  </div>
                </article>
              </section>
            </>
          )}

          {view === "entries" && (
            <>
              <article className="glass entries-card">
                <div className="section-heading">
                  <div>
                    <h2>
                      Deine Abschlüsse{" "}
                      <span className="count-pill">{shownEntries.length}</span>
                    </h2>
                    <p>Nur du kannst deine einzelnen Einträge sehen.</p>
                  </div>
                  <select
                    aria-label="Nach Versicherung filtern"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  >
                    <option>Alle</option>
                    {visibleCategories.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div className="entry-list">
                  {shownEntries.map((entry) => {
                    const Icon = categoryIcons[entry.category];
                    return (
                      <div className="entry-row" key={entry.id}>
                        <span className="entry-icon">
                          <Icon size={21} />
                        </span>
                        <div className="entry-info">
                          <strong>{entry.category}</strong>
                          <span>
                            {entry.transaction_type ??
                              "Altbestand · Vertragsart nicht erfasst"}{" "}
                            ·{" "}
                            {new Intl.DateTimeFormat("de-DE", {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            }).format(
                              new Date(entry.occurred_on + "T12:00:00"),
                            )}
                            {entry.customer_name && (
                              <> · Kunde: {entry.customer_name}</>
                            )}
                            {entry.partner_id && (
                              <>
                                <br />
                                <strong>Gemeinsamer Abschluss</strong>
                                <br />
                                {entry.user_id === data.userId
                                  ? data.name
                                  : (salePartnerOptions(data, demo).find(
                                      (p) => p.id === entry.user_id,
                                    )?.full_name ?? "Ersteller")}{" "}
                                – {entry.owner_percent} % –{" "}
                                {number(
                                  splitBws(
                                    entry.total_amount ?? entry.amount,
                                    entry.owner_percent ?? 100,
                                  ).own,
                                  2,
                                )}{" "}
                                BWS
                                <br />
                                {salePartnerOptions(data, demo).find(
                                  (p) => p.id === entry.partner_id,
                                )?.full_name ?? "Partner"}{" "}
                                – {100 - (entry.owner_percent ?? 100)} % –{" "}
                                {number(
                                  splitBws(
                                    entry.total_amount ?? entry.amount,
                                    entry.owner_percent ?? 100,
                                  ).partner,
                                  2,
                                )}{" "}
                                BWS
                              </>
                            )}
                            {entry.note && <> · Notiz: {entry.note}</>}
                          </span>
                        </div>
                        {entry.user_id === data.userId &&
                          entry.category !== "Kfz" &&
                          entry.transaction_type !== null && (
                            <button
                              className="secondary"
                              onClick={() => {
                                setEditingEntry(entry);
                                entryId.current = entry.id;
                                setSaleAmount(
                                  entry.total_amount ?? entry.amount,
                                );
                                setError("");
                                setModal("entry");
                              }}
                            >
                              Bearbeiten
                            </button>
                          )}
                        <strong className="entry-amount">
                          +{number(entry.amount, 2)} <small>BWS</small>
                        </strong>
                        <button
                          className="icon-button delete-button"
                          disabled={entry.user_id !== data.userId}
                          aria-label={`${entry.category} vom ${entry.occurred_on} löschen`}
                          onClick={() => {
                            setError("");
                            setDeleting(entry);
                          }}
                        >
                          <Trash2 size={17} />
                        </button>
                      </div>
                    );
                  })}
                  {shownEntries.length === 0 && (
                    <div className="empty-state">
                      <Wallet size={34} />
                      <h3>Noch keine Einträge</h3>
                      <p>
                        {filter === "Alle"
                          ? "Erfasse deinen ersten Abschluss für diesen Monat."
                          : "Für diese Versicherung gibt es noch keine Einträge."}
                      </p>
                      <button className="primary" onClick={openEntry}>
                        <Plus size={17} />
                        BWS hinzufügen
                      </button>
                    </div>
                  )}
                </div>
              </article>
              <article className="glass entries-card storno-card">
                <div className="section-heading">
                  <div>
                    <h2>
                      Deine Stornos{" "}
                      <span className="count-pill">
                        {data.cancellations.length}
                      </span>
                    </h2>
                    <p>
                      Im Buchungsmonat abgezogen · nur für dich im Detail
                      sichtbar.
                    </p>
                  </div>
                  <button className="secondary" onClick={openCancellation}>
                    <ArrowDownLeft size={16} /> Storno eintragen
                  </button>
                </div>
                <div className="entry-list">
                  {data.cancellations.map((cancellation) => (
                    <div className="entry-row" key={cancellation.id}>
                      <span className="entry-icon storno-icon">
                        <ArrowDownLeft size={21} />
                      </span>
                      <div className="entry-info">
                        <strong>Storno</strong>
                        <span>
                          {new Intl.DateTimeFormat("de-DE", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          }).format(
                            new Date(cancellation.occurred_on + "T12:00:00"),
                          )}
                          {cancellation.reason && ` · ${cancellation.reason}`}
                        </span>
                      </div>
                      <strong className="entry-amount storno-amount">
                        −{number(cancellation.amount, 2)} <small>BWS</small>
                      </strong>
                      <button
                        className="icon-button delete-button"
                        aria-label={`Storno vom ${cancellation.occurred_on} löschen`}
                        onClick={() => {
                          setError("");
                          setDeletingCancellation(cancellation);
                        }}
                      >
                        <Trash2 size={17} />
                      </button>
                    </div>
                  ))}
                  {data.cancellations.length === 0 && (
                    <p className="empty-copy storno-empty">
                      Für {monthLabel(data.month)} sind keine Stornos erfasst.
                    </p>
                  )}
                </div>
              </article>
            </>
          )}

          {view === "fixedCosts" && (
            <FixedCostsPanel
              rows={data.fixedCosts}
              monthlyBws={metrics.total}
              userId={data.userId}
              demo={demo}
              onDemoChange={(next) =>
                setData((old) => ({ ...old, fixedCosts: next }))
              }
            />
          )}

          {view === "team" && (
            <>
              <TeamCalendar
                members={data.calendarMembers}
                entries={data.calendarEntries}
                entriesMonth={demo ? undefined : data.daily.date.slice(0, 7)}
                currentUserId={data.userId}
                canManageCalendar={data.canManageCalendar}
                openFormSignal={calendarOpenSignal}
                onCreate={async (input: TeamCalendarInput) => {
                  if (demo) {
                    const newEntry: TeamCalendarEntry = {
                      ...input,
                      id: crypto.randomUUID(),
                    };
                    demoCalendarEntries.current = [
                      ...demoCalendarEntries.current,
                      newEntry,
                    ];
                    setData((old) => ({
                      ...old,
                      calendarEntries: demoCalendarEntries.current,
                    }));
                    return { success: true };
                  }
                  return createTeamCalendarEntry(input);
                }}
                onDelete={async (id: string) => {
                  if (demo) {
                    const ownEntry = demoCalendarEntries.current.find(
                      (entry) =>
                        entry.id === id && entry.user_id === data.userId,
                    );
                    if (!ownEntry)
                      return {
                        error: "Der Termin konnte nicht gelöscht werden.",
                      };
                    demoCalendarEntries.current =
                      demoCalendarEntries.current.filter(
                        (entry) => entry.id !== id,
                      );
                    setData((old) => ({
                      ...old,
                      calendarEntries: demoCalendarEntries.current,
                    }));
                    return { success: true };
                  }
                  return removeTeamCalendarEntry(id);
                }}
                onLoadMonth={async (month: string) => {
                  if (demo) {
                    const first = `${month}-01`;
                    const [year, index] = month.split("-").map(Number);
                    const next = `${index === 12 ? year + 1 : year}-${String(
                      index === 12 ? 1 : index + 1,
                    ).padStart(2, "0")}-01`;
                    return demoCalendarEntries.current.filter(
                      (entry) =>
                        entry.starts_on < next && entry.ends_on >= first,
                    );
                  }
                  const result = await loadTeamCalendarMonth(month);
                  if (result.error) throw new Error(result.error);
                  return result.entries;
                }}
              />
              <article
                className="glass team-card daily-earnings-card"
                data-testid="daily-earnings"
              >
                <div className="section-heading">
                  <div>
                    <h2>Tagesbewertung</h2>
                    <p>
                      {new Intl.DateTimeFormat("de-DE", {
                        day: "2-digit",
                        month: "long",
                        year: "numeric",
                        timeZone: "UTC",
                      }).format(new Date(`${data.daily.date}T12:00:00Z`))}
                      {" · BWS · Berlin"}
                    </p>
                  </div>
                  <div className="team-table-actions">
                    <span className="pill">
                      {demo ? "Beispieldaten" : "Beim Öffnen aktualisiert"}
                    </span>
                    {!demo && (
                      <button
                        className="team-share-button"
                        type="button"
                        onClick={() => router.refresh()}
                      >
                        Aktualisieren
                      </button>
                    )}
                    <button
                      className="team-share-button"
                      type="button"
                      onClick={shareDaily}
                    >
                      <Share2 size={16} /> Tabelle teilen
                    </button>
                  </div>
                </div>
                {dailyPartners.every((partner) => partner.total === 0) && (
                  <p className="daily-empty">
                    Noch keine BWS heute. Jeder startet bei 0 BWS.
                  </p>
                )}
                {dailyPartners.some((partner) => partner.total < 0) &&
                  winners.length === 0 && (
                    <p className="daily-empty">
                      Stornos übersteigen heute die erfassten Abschlüsse.
                    </p>
                  )}
                <div
                  className="daily-earnings-table"
                  role="table"
                  aria-label="Tages-BWS der Vertriebspartner"
                >
                  <div
                    className="daily-earnings-row daily-earnings-head"
                    role="row"
                  >
                    <span role="columnheader">Rang</span>
                    <span role="columnheader">Vertriebspartner</span>
                    <span role="columnheader">BWS heute</span>
                  </div>
                  {dailyPartners.map((partner, index) => {
                    const isWinner = winnerIds.has(partner.user_id);
                    const rank =
                      dailyPartners.findIndex(
                        (item) => item.total === partner.total,
                      ) + 1;
                    return (
                      <div
                        className={`daily-earnings-row ${isWinner ? "daily-earnings-winner" : ""}`}
                        role="row"
                        key={partner.user_id}
                      >
                        <span className="daily-rank" role="cell">
                          {isWinner ? (
                            <Trophy size={17} aria-label="Platz 1" />
                          ) : partner.total === 0 ? (
                            "–"
                          ) : (
                            String(rank).padStart(2, "0")
                          )}
                        </span>
                        <span className="daily-partner" role="cell">
                          <span
                            className={`avatar avatar-${index % 4}`}
                            aria-hidden="true"
                          >
                            {initials(partner.full_name)}
                          </span>
                          <span className="daily-partner-name">
                            {partner.full_name}
                            {partner.user_id === data.userId && <em>Du</em>}
                            {isWinner && (
                              <span className="daily-winner-label">
                                Tagessieger
                              </span>
                            )}
                          </span>
                        </span>
                        <strong role="cell">
                          {number(partner.total, 2)} BWS
                        </strong>
                      </div>
                    );
                  })}
                </div>
              </article>
              <DailyChart partners={dailyPartners} date={data.daily.date} />
              <section
                className="team-performance-grid"
                aria-label="Teamziele und Tagessieg"
              >
                <article
                  className="glass performance-card agency-card"
                  data-testid="agency-goal"
                >
                  <div className="section-heading">
                    <div>
                      <h2>Monatsziel der Agentur</h2>
                      <p>
                        {monthLabel(data.month)} · {partners.length} aktive
                        Partner
                      </p>
                    </div>
                    <Target size={23} className="blue" />
                  </div>
                  <div className="performance-value">
                    {number(agency.total, 2)}{" "}
                    <span>/ {number(agency.target, 2)} BWS</span>
                  </div>
                  <div
                    className="track agency-progress"
                    role="progressbar"
                    aria-label="Agenturziel erreicht"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.min(100, agency.progress)}
                    aria-valuetext={`${number(agency.progress, 1)} Prozent erreicht`}
                  >
                    <i
                      style={{ width: `${Math.min(100, agency.progress)}%` }}
                    />
                  </div>
                  <div className="performance-caption">
                    <strong>{number(agency.progress, 1)} % erreicht</strong>
                    <span>
                      {agency.remaining === 0 && agency.target > 0
                        ? "Gemeinsam das Ziel erreicht!"
                        : `Noch ${number(agency.remaining, 2)} BWS`}
                    </span>
                  </div>
                  <p className="performance-note">
                    Summe aller persönlichen Monatsziele.
                  </p>
                </article>
                <article
                  className="glass performance-card daily-card"
                  data-testid="daily-winner"
                >
                  <div className="section-heading">
                    <div>
                      <h2>Tagessieg</h2>
                      <p>
                        {new Intl.DateTimeFormat("de-DE", {
                          day: "2-digit",
                          month: "long",
                          year: "numeric",
                          timeZone: "UTC",
                        }).format(
                          new Date(`${data.daily.date}T12:00:00Z`),
                        )}{" "}
                        · Berlin
                      </p>
                    </div>
                    <Trophy size={23} className="blue" />
                  </div>
                  {winners.length > 0 ? (
                    <>
                      <div className="daily-names">
                        {winners.map((p) => p.full_name).join(" · ")}
                      </div>
                      <div className="performance-value">
                        {number(winners[0].total, 2)} BWS{" "}
                        <span>
                          {winners.length > 1 ? "je Partner" : "heute"}
                        </span>
                      </div>
                      <p className="performance-note">
                        {winners.length > 1
                          ? "Gemeinsam auf Platz 1"
                          : "Heute auf Platz 1"}{" "}
                        · aktueller Stand
                      </p>
                    </>
                  ) : (
                    <>
                      <div className="daily-names">Heute ist alles offen.</div>
                      <p className="performance-note">
                        Noch kein positiver Tagesstand.
                      </p>
                    </>
                  )}
                  <p className="performance-note">
                    Abschlüsse und Stornos nach Buchungsdatum · täglich neu ab
                    00:00 Uhr.
                  </p>
                </article>
              </section>
              <section className="team-summary-grid">
                <article className="metric glass">
                  <div className="metric-label">
                    Team BWS Gesamt <Users size={18} />
                  </div>
                  <div className="metric-value">
                    {number(teamTotal, 2)}
                    <span>BWS</span>
                  </div>
                  <div className="metric-foot">{monthLabel(data.month)}</div>
                </article>
                <article className="metric glass">
                  <div className="metric-label">
                    Deine Platzierung <Trophy size={18} />
                  </div>
                  <div className="metric-value">
                    {rank > 0 ? rank : "–"}
                    <span>/ {partners.length}</span>
                  </div>
                  <div className="metric-foot">
                    {rank > 0
                      ? "Sortiert nach erzielten BWS"
                      : "Nicht in der Teamwertung"}
                  </div>
                </article>
                <article className="metric glass">
                  <div className="metric-label">
                    Team Abschlüsse im Monat <ShieldCheck size={18} />
                  </div>
                  <div className="metric-value">
                    {partners.reduce((s, p) => s + p.entry_count, 0)}
                  </div>
                  <div className="metric-foot">Jeder Abschluss zählt.</div>
                </article>
              </section>
              <TeamChart partners={partners} />
              <article className="glass team-card full-team">
                <div className="section-heading">
                  <div>
                    <h2>
                      Vertriebspartner{" "}
                      <span className="count-pill">{partners.length}</span>
                    </h2>
                    <p>Unsere Performance im {monthLabel(data.month)}.</p>
                  </div>
                </div>
                {teamTable()}
              </article>
            </>
          )}
          <footer className="page-footer">
            <span>
              <Target size={14} />
              Goal Track <span className="footer-divider">/</span> Gemeinsam
              Ziele erreichen.
            </span>
            <span>
              {demo
                ? "Interaktive Vorschau"
                : "Teamwerte beim Öffnen und nach eigenen Änderungen aktualisiert"}
            </span>
          </footer>
        </main>
      </div>
      <nav
        className="mobile-nav backdrop-blur-xl"
        aria-label="Mobile Navigation"
      >
        {nav.slice(0, 4).map((item) => (
          <button
            key={item.id}
            className={view === item.id ? "active" : ""}
            onClick={() => selectView(item.id)}
            aria-current={view === item.id ? "page" : undefined}
          >
            <item.icon size={21} />
            <span>{item.label}</span>
          </button>
        ))}
        <button onClick={openEntry}>
          <Plus size={23} />
          <span>Erfassen</span>
        </button>
        {nav.slice(4).map((item) => (
          <button
            key={item.id}
            className={view === item.id ? "active" : ""}
            onClick={() => selectView(item.id)}
            aria-current={view === item.id ? "page" : undefined}
          >
            <item.icon size={21} />
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
      {message && (
        <div className="toast glass" role="status">
          <Check size={19} />
          {message}
          <button
            className="icon-button"
            aria-label="Meldung schließen"
            onClick={() => setMessage("")}
          >
            <X size={16} />
          </button>
        </div>
      )}
      {saleSuccess && (
        <SaleSuccessModal
          name={data.name}
          onClose={() => setSaleSuccess(false)}
        />
      )}
      {modal === "entry" && (
        <Modal
          title={editingEntry ? "Abschluss bearbeiten" : "BWS hinzufügen"}
          onClose={close}
        >
          <p className="modal-description">
            Ein neuer Abschluss. Ein Schritt näher an dein Ziel.
          </p>
          <form onSubmit={handleEntry} className="form">
            <label>
              Versicherung
              <select
                name="category"
                defaultValue={editingEntry?.category ?? "Rechtsschutz"}
              >
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Vertragsart
              <select
                name="transaction_type"
                defaultValue={editingEntry?.transaction_type ?? "Neuvertrag"}
                required
              >
                {transactionTypes.map((type) => (
                  <option key={type}>{type}</option>
                ))}
              </select>
            </label>
            <div className="form-grid">
              <label>
                BWS
                <input
                  autoFocus
                  name="amount"
                  defaultValue={
                    editingEntry?.total_amount ?? editingEntry?.amount ?? ""
                  }
                  onChange={(e) =>
                    setSaleAmount(Number(e.target.value.replace(",", ".")))
                  }
                  type="text"
                  inputMode="decimal"
                  required
                  placeholder="z. B. 1250"
                  pattern="[0-9]+([.,][0-9]{1,2})?"
                  title="Betrag ohne Tausenderpunkte, z. B. 1250 oder 1250,50"
                />
              </label>
              <label>
                Abschlussdatum
                <input
                  name="occurred_on"
                  type="date"
                  required
                  min="2000-01-01"
                  max={berlinDate()}
                  defaultValue={editingEntry?.occurred_on ?? berlinDate()}
                />
              </label>
            </div>
            <SaleSplitFields
              amount={saleAmount}
              selected={editingEntry?.partner_id}
              percent={
                editingEntry?.partner_id ? editingEntry.owner_percent : 50
              }
              partners={salePartnerOptions(data, demo).filter(
                (p) => p.id !== data.userId && p.full_name !== data.name,
              )}
            />
            <label>
              Kundenname <span className="optional">optional</span>
              <input
                name="customer_name"
                defaultValue={editingEntry?.customer_name ?? ""}
                maxLength={120}
                autoComplete="off"
                placeholder="Name des Kunden"
              />
            </label>
            <p className="form-hint">
              <ShieldCheck size={14} />
              Bei gemeinsamen Abschlüssen sieht auch der beteiligte Partner den
              Kundennamen. Bitte keine weiteren Kundendaten eintragen.
            </p>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button className="primary full-width" disabled={pending}>
              {pending ? (
                "Wird gespeichert …"
              ) : (
                <>
                  <Plus size={18} />
                  BWS hinzufügen
                </>
              )}
            </button>
          </form>
        </Modal>
      )}
      {modal === "cancellation" && (
        <Modal title="Storno eintragen" onClose={close}>
          <p className="modal-description">
            Gib den positiven BWS-Betrag ein. Er wird am Buchungstag als Storno
            abgezogen, auch wenn der Abschluss aus einem früheren Monat stammt.
          </p>
          <form onSubmit={handleCancellation} className="form">
            <div className="form-grid">
              <label>
                Storno in BWS
                <input
                  autoFocus
                  name="amount"
                  type="text"
                  inputMode="decimal"
                  required
                  placeholder="z. B. 1000"
                  pattern="[0-9]+([.,][0-9]{1,2})?"
                  title="Positiven Betrag ohne Tausenderpunkte eingeben"
                />
              </label>
              <label>
                Buchungsdatum
                <input
                  name="occurred_on"
                  type="date"
                  required
                  min="2000-01-01"
                  max={berlinDate()}
                  defaultValue={berlinDate()}
                />
              </label>
            </div>
            <label>
              Grund <span className="optional">optional</span>
              <input
                name="reason"
                maxLength={120}
                autoComplete="off"
                placeholder="z. B. Widerruf oder Nichtzahlung"
              />
            </label>
            <p className="form-hint">
              <ShieldCheck size={14} />
              Der Grund ist nur in deinen eigenen Storno-Einträgen sichtbar.
            </p>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button className="primary full-width" disabled={pending}>
              {pending ? "Wird gespeichert …" : "Storno speichern"}
            </button>
          </form>
        </Modal>
      )}
      {modal === "goal" && (
        <Modal title="Dein Monatsziel" onClose={close}>
          <p className="modal-description">
            Setze dein BWS-Ziel für {monthLabel(data.month)}.
          </p>
          <form className="form" onSubmit={handleGoal}>
            <label>
              Monatsziel in BWS
              <input
                autoFocus
                name="target"
                inputMode="decimal"
                required
                defaultValue={data.target}
                pattern="[0-9]+([.,][0-9]{1,2})?"
              />
            </label>
            <div className="goal-presets">
              {[10000, 15000, 25000].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={(e) => {
                    const input = e.currentTarget.form?.elements.namedItem(
                      "target",
                    ) as HTMLInputElement;
                    if (input) input.value = String(v);
                  }}
                >
                  {number(v)}
                </button>
              ))}
            </div>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button className="primary full-width" disabled={pending}>
              {pending ? "Wird gespeichert …" : "Monatsziel speichern"}
            </button>
          </form>
        </Modal>
      )}
      {modal === "help" && (
        <Modal title="Gut zu wissen" onClose={close}>
          <div className="help-content">
            <h3>Dein Fortschritt</h3>
            <p>
              Erzielte BWS geteilt durch dein Monatsziel. „Noch offen“ wird bei
              Übererfüllung 0.
            </p>
            <h3>Deine Prognose</h3>
            <p>
              BWS pro vergangenem Kalendertag × Tage im Monat. Die Prozentzahl
              zeigt die erwartete Zielerreichung. Maßgeblich ist die Zeitzone
              Europe/Berlin.
            </p>
            <h3>Dein Team</h3>
            <p>
              Deine Einzelabschlüsse bleiben privat. Das Team sieht Namen,
              Monatsziele und aggregierte BWS. Die Rangliste aktualisiert sich
              nach deinen Änderungen und wenn du zur App zurückkehrst. Du kannst
              sie auch mit „Aktualisieren“ neu laden.
            </p>
            <h3>Agenturziel & Tagessieg</h3>
            <p>
              Das Agenturziel ist die Summe der Monatsziele aller aktiven
              Partner. Ohne eigenes Monatsziel zählen pro Partner 10.000 BWS.
              Tages-BWS und Tagessieg zeigen die erfassten BWS mit dem heutigen
              Abschlussdatum in Berlin, unabhängig vom ausgewählten Monat. Bei
              Gleichstand teilen sich die Führenden den Tagessieg. Der Stand
              wird nach Einträgen, beim Zurückkehren zur App und über
              „Aktualisieren“ neu geladen.
            </p>
            <h3>Dein Zugang</h3>
            <p>
              Deine Teamleitung richtet deinen Zugang ein und gibt dir ein
              Startpasswort. Nach der Anmeldung kannst du es unter „Mein Konto“
              ändern. Wenn du es vergessen hast, wende dich an deine
              Teamleitung.
            </p>
            {demo && (
              <p className="blue">
                Du nutzt Beispieldaten. Demo-Änderungen werden nicht dauerhaft
                gespeichert.
              </p>
            )}
          </div>
        </Modal>
      )}
      {modal === "account" && (
        <Modal title="Mein Konto" onClose={close}>
          <div className="help-content">
            <h3>{data.name}</h3>
            <p>{data.email}</p>
            <button className="secondary" onClick={() => setModal("help")}>
              Hilfe & Informationen
            </button>
            {!demo && (
              <a className="secondary" href="/account/password">
                Passwort ändern
              </a>
            )}
            <form action={signOut}>
              <button className="primary full-width">
                <LogOut size={17} />
                {demo ? "Zur Anmeldung" : "Abmelden"}
              </button>
            </form>
          </div>
        </Modal>
      )}
      {deleting && (
        <Modal title="Eintrag löschen?" onClose={close}>
          <p className="modal-description">
            {deleting.category} · {number(deleting.amount, 2)} BWS. Dieser
            Eintrag wird dauerhaft entfernt und deine BWS-Werte werden neu
            berechnet.
          </p>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="modal-actions">
            <button className="secondary" disabled={pending} onClick={close}>
              Abbrechen
            </button>
            <button
              className="danger"
              disabled={pending}
              onClick={handleDelete}
            >
              {pending ? "Wird gelöscht …" : "Eintrag löschen"}
            </button>
          </div>
        </Modal>
      )}
      {deletingCancellation && (
        <Modal title="Storno löschen?" onClose={close}>
          <p className="modal-description">
            −{number(deletingCancellation.amount, 2)} BWS vom{" "}
            {new Intl.DateTimeFormat("de-DE").format(
              new Date(deletingCancellation.occurred_on + "T12:00:00"),
            )}
            . Der Abzug wird entfernt und die Netto-BWS neu berechnet.
          </p>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="modal-actions">
            <button className="secondary" disabled={pending} onClick={close}>
              Abbrechen
            </button>
            <button
              className="danger"
              disabled={pending}
              onClick={handleDeleteCancellation}
            >
              {pending ? "Wird gelöscht …" : "Storno löschen"}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
