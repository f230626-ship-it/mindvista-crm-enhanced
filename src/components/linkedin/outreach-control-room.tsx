"use client";

import { useMemo, useState, useTransition } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import {
  OutreachDashboardData,
  OutreachProfile,
  getLinkedInOutreachData,
} from "@/actions/linkedin-outreach";
import type { PeriodMetric } from "@/actions/linkedin-outreach";
import { useOutreachTheme } from "@/hooks/use-outreach-theme";
import {
  computeCountAxis,
  computePercentAxis,
  maxOfKeys,
  maxStackTotal,
} from "@/lib/linkedin/outreach-chart-utils";
import { LinkedInUploadButton } from "./upload-button";

interface OutreachControlRoomProps {
  initialData: OutreachDashboardData;
  employeeId?: string;
}

type Granularity = "weekly" | "monthly" | "quarterly";

const GRANULARITY_OPTIONS: Granularity[] = ["weekly", "monthly", "quarterly"];

const GRANULARITY_LABELS: Record<Granularity, string> = {
  weekly: "Weekly",
  monthly: "Monthly",
  quarterly: "Quarterly",
};

const KPI_DEFS = [
  { key: "invitesSent" as const, label: "INVITES SENT", suffix: false },
  { key: "connectionsMade" as const, label: "CONNECTIONS MADE", suffix: false },
  { key: "acceptanceRate" as const, label: "ACCEPTANCE RATE", suffix: "%" },
  { key: "messagesSent" as const, label: "MESSAGES SENT", suffix: false },
  { key: "followUpsSent" as const, label: "FOLLOW-UPS SENT", suffix: false },
  { key: "repliesReceived" as const, label: "REPLIES RECEIVED", suffix: false },
  { key: "replyRate" as const, label: "REPLY RATE", suffix: "%" },
];

// ---------------------------------------------------------------------------
// Shared tiny helpers
// ---------------------------------------------------------------------------

function EmptyFallback({ value }: { value: number | string }) {
  return <>{value === 0 || value === "0" ? "—" : value}</>;
}

// ---------------------------------------------------------------------------
// Tooltips – dark glass style, consistent across all charts
// ---------------------------------------------------------------------------

function CountTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { name?: string; value?: number; color?: string; fill?: string }[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-white/10 bg-slate-900/95 px-4 py-3 text-xs shadow-2xl shadow-black/40 backdrop-blur-md">
      <p className="mb-2 font-bold text-white">{label}</p>
      {payload.map((item, idx) => (
        <div key={idx} className="flex items-center justify-between gap-6 py-0.5">
          <span className="flex items-center gap-2 text-slate-300">
            <span
              className="inline-block h-2 w-2 rounded-sm"
              style={{ backgroundColor: item.color || item.fill }}
            />
            {item.name}
          </span>
          <span className="font-mono font-bold tabular-nums text-white">
            {item.value?.toLocaleString()}
          </span>
        </div>
      ))}
    </div>
  );
}

function PercentTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { name?: string; value?: number; color?: string; stroke?: string }[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-white/10 bg-slate-900/95 px-4 py-3 text-xs shadow-2xl shadow-black/40 backdrop-blur-md">
      <p className="mb-2 font-bold text-white">{label}</p>
      {payload.map((item, idx) => (
        <div key={idx} className="flex items-center justify-between gap-6 py-0.5">
          <span className="flex items-center gap-2 text-slate-300">
            <span
              className="inline-block h-2 w-2 rounded-sm"
              style={{ backgroundColor: item.color || item.stroke }}
            />
            {item.name}
          </span>
          <span className="font-mono font-bold tabular-nums text-white">
            {Number(item.value).toFixed(1)}%
          </span>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Chart wrapper – uniform card look
// ---------------------------------------------------------------------------

function ChartCard({
  title,
  description,
  legend,
  children,
}: {
  title: string;
  description: string;
  legend?: { color: string; label: string }[];
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-[340px] flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/[0.06] dark:bg-gradient-to-br dark:from-white/[0.04] dark:to-white/[0.01]">
      <div className="shrink-0 pb-4">
        <h3 className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
          {title}
        </h3>
        <p className="mt-0.5 text-xs leading-snug text-slate-500 dark:text-slate-400">
          {description}
        </p>
        {legend && legend.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            {legend.map((item) => (
              <span key={item.label} className="flex items-center gap-1.5">
                <span
                  className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm"
                  style={{ backgroundColor: item.color }}
                />
                {item.label}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Shared axis/grid config
// ---------------------------------------------------------------------------

function axisProps(fill = "#94a3b8") {
  return {
    tickLine: false as const,
    axisLine: false as const,
    tick: { fontSize: 12, fill },
  };
}

function gridProps() {
  return (
    <CartesianGrid
      strokeDasharray="3 3"
      vertical={false}
      stroke="rgba(148,163,184,0.12)"
    />
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function OutreachControlRoom({
  initialData,
  employeeId,
}: OutreachControlRoomProps) {
  const colors = useOutreachTheme();
  const [data, setData] = useState<OutreachDashboardData>(initialData);
  const [selectedProfileId, setSelectedProfileId] = useState<string>(
    initialData.selectedProfileId
  );
  const [granularity, setGranularity] = useState<Granularity>(
    initialData.granularity
  );
  const [isPending, startTransition] = useTransition();

  const handleProfileChange = (profileId: string) => {
    setSelectedProfileId(profileId);
    startTransition(async () => {
      const updated = await getLinkedInOutreachData(profileId, granularity);
      setData(updated);
    });
  };

  const handleGranularityChange = (newGranularity: Granularity) => {
    setGranularity(newGranularity);
    startTransition(async () => {
      const updated = await getLinkedInOutreachData(
        selectedProfileId,
        newGranularity
      );
      setData(updated);
    });
  };

  const currentProfile =
    data.profiles.find((p) => p.id === selectedProfileId) || data.profiles[0];

  const chartData = data.chartData;

  const invitesAxis = useMemo(
    () =>
      computeCountAxis(
        maxOfKeys(chartData, ["invitesSent", "connectionsMade"])
      ),
    [chartData]
  );

  const messagesAxis = useMemo(
    () =>
      computeCountAxis(
        maxStackTotal(chartData, ["initialMessages", "followUpsSent"])
      ),
    [chartData]
  );

  const repliesAxis = useMemo(
    () => computeCountAxis(maxOfKeys(chartData, ["repliesReceived"])),
    [chartData]
  );

  const acceptanceAxis = useMemo(
    () => computePercentAxis(maxOfKeys(chartData, ["acceptanceRate"])),
    [chartData]
  );

  const acceptanceGradientId = "chart-acceptance-grad";
  const repliesGradientId = "chart-replies-grad";

  // --- Empty state ----------------------------------------------------------
  if (data.profiles.length === 0) {
    return (
      <div className="mx-auto max-w-[1280px] px-8 pb-12 pt-6">
        <div className="space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-600 dark:text-amber-400/80">
            LinkedIn Outreach
          </span>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Outreach Control Room
          </h1>
          <p className="max-w-2xl text-sm text-slate-500 dark:text-slate-400">
            Connection requests, acceptance rate, messaging and follow-up
            analytics generated from LinkedIn export.
          </p>
        </div>
        <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-12 text-center dark:border-white/10 dark:bg-white/[0.02]">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No LinkedIn profiles configured yet. Add profiles under Sales →
            Profiles, then log daily activity or upload a LinkedIn Data Export.
          </p>
          {employeeId && (
            <div className="mt-4">
              <LinkedInUploadButton employeeId={employeeId} />
            </div>
          )}
        </div>
      </div>
    );
  }

  // --- Main dashboard -------------------------------------------------------
  return (
    <div className="mx-auto max-w-[1280px] px-8 pb-12 pt-6 space-y-6">
      {/* ── 1. HEADER ── */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-600 dark:text-amber-400/80">
            LinkedIn Outreach
          </span>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Outreach Control Room
          </h1>
          <p className="max-w-2xl text-sm text-slate-500 dark:text-slate-400">
            Connection requests, acceptance rate, messaging and follow-up
            analytics generated from LinkedIn export.
          </p>
        </div>
        <div className="flex shrink-0 items-start gap-3 self-start pt-1">
          {employeeId && <LinkedInUploadButton employeeId={employeeId} />}
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-sm dark:border-white/[0.06] dark:bg-white/[0.04]">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Reporting Window
            </span>
            <span className="mt-0.5 block whitespace-nowrap font-mono text-sm font-semibold tracking-tight text-slate-800 dark:text-white">
              {data.reportingWindow.startDate} → {data.reportingWindow.endDate}
            </span>
          </div>
        </div>
      </div>

      {/* ── 2. PROFILE SELECTOR ── */}
      <div className="flex flex-wrap gap-2">
        {data.profiles.map((profile: OutreachProfile) => {
          const isSelected = profile.id === selectedProfileId;
          return (
            <button
              key={profile.id}
              type="button"
              onClick={() => handleProfileChange(profile.id)}
              disabled={isPending}
              className={`flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-all duration-150 disabled:opacity-50 ${
                isSelected
                  ? "border-amber-500/40 bg-amber-500/10 text-amber-700 ring-1 ring-amber-500/20 dark:text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 dark:border-white/[0.06] dark:bg-white/[0.03] dark:text-slate-400 dark:hover:border-white/[0.12] dark:hover:text-white"
              }`}
            >
              <span
                className={`inline-block h-2 w-2 rounded-full shrink-0 ${
                  isSelected
                    ? "bg-amber-500"
                    : "bg-slate-300 dark:bg-slate-600"
                }`}
              />
              {profile.name}
              {profile.isPartialData && (
                <span className="rounded-full border border-red-200 bg-red-50 px-1.5 py-px text-[10px] font-medium text-red-600 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-400">
                  Partial Data
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ── 3. SHOWING + TIME FILTERS ── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Showing:{" "}
          <span className="font-semibold text-slate-900 dark:text-white">
            {currentProfile?.name}
          </span>
        </p>
        <div
          className="inline-flex h-9 self-start overflow-hidden rounded-lg border border-slate-200 bg-slate-100 p-0.5 sm:self-auto dark:border-white/[0.06] dark:bg-white/[0.04]"
          role="group"
          aria-label="Time granularity"
        >
          {GRANULARITY_OPTIONS.map((g) => {
            const isActive = granularity === g;
            return (
              <button
                key={g}
                type="button"
                onClick={() => handleGranularityChange(g)}
                disabled={isPending}
                className={`flex-1 px-4 text-xs font-semibold transition-all duration-150 disabled:opacity-50 ${
                  isActive
                    ? "rounded-md bg-amber-500 text-white shadow-sm dark:bg-amber-500"
                    : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                {GRANULARITY_LABELS[g]}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── 4. KPI CARDS ── */}
      <div className="grid grid-cols-7 gap-4">
        {KPI_DEFS.map((kpi) => {
          const raw = data.kpis[kpi.key];
          const display = kpi.suffix
            ? `${(raw as number).toFixed(1)}%`
            : (raw as number).toLocaleString();
          return (
            <div
              key={kpi.key}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/[0.06] dark:bg-gradient-to-br dark:from-white/[0.04] dark:to-white/[0.01]"
            >
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
                {kpi.label}
              </span>
              <span className="mt-3 text-2xl font-extrabold tabular-nums leading-none text-slate-900 dark:text-white">
                <EmptyFallback value={display} />
              </span>
              <span className="mt-2 text-[11px] text-slate-400 dark:text-slate-500">
                Over selected window
              </span>
            </div>
          );
        })}
      </div>

      {/* ── 5. CHARTS  2 × 2 ── */}
      <div className="grid grid-cols-2 gap-5">
        {/* Chart 1 – Invites Sent vs Connections Made (Grouped Bar) */}
        <ChartCard
          title="Invites Sent vs Connections Made"
          description="New connection requests sent, and new 1st-degree connections formed, per period"
          legend={[
            { color: colors.accent, label: "Invites Sent" },
            { color: colors.teal, label: "Connections Made" },
          ]}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 4, right: 12, left: 0, bottom: 0 }}
              barCategoryGap="20%"
              barGap={6}
            >
              {gridProps()}
              <XAxis dataKey="period" {...axisProps()} dy={8} />
              <YAxis
                {...axisProps()}
                ticks={invitesAxis.ticks}
                domain={invitesAxis.domain}
                tickFormatter={(v) => v.toLocaleString()}
                width={48}
              />
              <Tooltip
                content={<CountTooltip />}
                cursor={{ fill: "rgba(148,163,184,0.06)" }}
              />
              <Bar
                dataKey="invitesSent"
                name="Invites Sent"
                fill={colors.accent}
                radius={[4, 4, 0, 0]}
                maxBarSize={36}
              />
              <Bar
                dataKey="connectionsMade"
                name="Connections Made"
                fill={colors.teal}
                radius={[4, 4, 0, 0]}
                maxBarSize={36}
              />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* Chart 2 – Acceptance Rate (Smooth Line / Area) */}
        <ChartCard
          title="Acceptance Rate"
          description="Connections made ÷ invites sent, per period"
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={chartData}
              margin={{ top: 4, right: 12, left: 0, bottom: 0 }}
            >
              <defs>
                <linearGradient
                  id={acceptanceGradientId}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="5%" stopColor={colors.teal} stopOpacity={0.25} />
                  <stop offset="95%" stopColor={colors.teal} stopOpacity={0} />
                </linearGradient>
              </defs>
              {gridProps()}
              <XAxis dataKey="period" {...axisProps()} dy={8} />
              <YAxis
                {...axisProps()}
                ticks={acceptanceAxis.ticks}
                domain={acceptanceAxis.domain}
                tickFormatter={(v) => `${v}%`}
                width={48}
              />
              <Tooltip content={<PercentTooltip />} />
              <Area
                type="monotone"
                dataKey="acceptanceRate"
                name="Acceptance Rate"
                stroke={colors.teal}
                strokeWidth={2}
                fill={`url(#${acceptanceGradientId})`}
                dot={{
                  r: 3,
                  fill: colors.teal,
                  strokeWidth: 2,
                  stroke: "#fff",
                }}
                activeDot={{
                  r: 6,
                  fill: colors.teal,
                  stroke: "#fff",
                  strokeWidth: 2,
                }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* Chart 3 – Messages: Initial vs Follow-Ups (Stacked Bar) */}
        <ChartCard
          title="Messages"
          description="Initial outreach messages vs. follow-up messages sent per period"
          legend={[
            { color: colors.purple, label: "Initial Message" },
            { color: colors.accent, label: "Follow-ups" },
          ]}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 4, right: 12, left: 0, bottom: 0 }}
              barCategoryGap="25%"
            >
              {gridProps()}
              <XAxis dataKey="period" {...axisProps()} dy={8} />
              <YAxis
                {...axisProps()}
                ticks={messagesAxis.ticks}
                domain={messagesAxis.domain}
                tickFormatter={(v) => v.toLocaleString()}
                width={48}
              />
              <Tooltip
                content={<CountTooltip />}
                cursor={{ fill: "rgba(148,163,184,0.06)" }}
              />
              <Bar
                dataKey="initialMessages"
                name="Initial Message"
                stackId="messages"
                fill={colors.purple}
                maxBarSize={48}
              />
              <Bar
                dataKey="followUpsSent"
                name="Follow-ups"
                stackId="messages"
                fill={colors.accent}
                radius={[4, 4, 0, 0]}
                maxBarSize={48}
              />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* Chart 4 – Replies Received (Bar) */}
        <ChartCard
          title="Replies Received"
          description="Inbound messages from prospects per period"
          legend={[
            { color: colors.rose, label: "Replies Received" },
          ]}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 4, right: 12, left: 0, bottom: 0 }}
              barCategoryGap="25%"
            >
              <defs>
                <linearGradient
                  id={repliesGradientId}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="5%" stopColor={colors.rose} stopOpacity={0.3} />
                  <stop offset="95%" stopColor={colors.rose} stopOpacity={0} />
                </linearGradient>
              </defs>
              {gridProps()}
              <XAxis dataKey="period" {...axisProps()} dy={8} />
              <YAxis
                {...axisProps()}
                ticks={repliesAxis.ticks}
                domain={repliesAxis.domain}
                tickFormatter={(v) => v.toLocaleString()}
                width={48}
              />
              <Tooltip
                content={<CountTooltip />}
                cursor={{ fill: "rgba(148,163,184,0.06)" }}
              />
              <Bar
                dataKey="repliesReceived"
                name="Replies Received"
                fill={`url(#${repliesGradientId})`}
                stroke={colors.rose}
                strokeWidth={1}
                radius={[4, 4, 0, 0]}
                maxBarSize={48}
              />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* ── 6. FOOTER ── */}
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/[0.06] dark:bg-white/[0.02]">
        <h4 className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
          How these numbers are computed
        </h4>
        <div className="space-y-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          <p>
            <strong className="font-semibold text-slate-700 dark:text-slate-200">
              Invites Sent
            </strong>{" "}
            — Total connection requests sent from the profile during the selected
            period. Sourced from daily activity logs and LinkedIn
            Invitations.csv export.
          </p>
          <p>
            <strong className="font-semibold text-slate-700 dark:text-slate-200">
              Connections Made
            </strong>{" "}
            — New 1st-degree connections formed. Counted from daily logs
            (connections_accepted) and LinkedIn Connections.csv.
          </p>
          <p>
            <strong className="font-semibold text-slate-700 dark:text-slate-200">
              Acceptance Rate
            </strong>{" "}
            — Connections made ÷ invites sent within the same period.
            LinkedIn&apos;s export doesn&apos;t link a specific invite to the
            connection it produced, and acceptances can land in a later period
            than the invite, so treat this as a directional trend rather than an
            exact per-invite rate.
          </p>
          <p>
            <strong className="font-semibold text-slate-700 dark:text-slate-200">
              Messages Sent
            </strong>{" "}
            — Total messages sent including initial outreach and follow-ups.
            Initial messages are first-contact outreach; follow-ups are
            subsequent messages in the same conversation thread.
          </p>
          <p>
            <strong className="font-semibold text-slate-700 dark:text-slate-200">
              Reply Rate
            </strong>{" "}
            — Replies received ÷ total messages sent. Measures how effectively
            your outreach generates responses.
          </p>
          <p className="pt-2 text-[11px] text-slate-400 dark:text-slate-500">
            All calculations are generated from LinkedIn Data Export files and
            daily sales activity logs. Data is aggregated per the selected time
            period and profile.
          </p>
        </div>
      </div>
    </div>
  );
}
