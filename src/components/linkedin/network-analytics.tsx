"use client";

import { Inbox, ArrowDownToLine, ArrowUpFromLine } from "lucide-react";

interface NetworkAnalyticsProps {
  invitations: any[];
}

export function NetworkAnalytics({ invitations }: NetworkAnalyticsProps) {
  const incoming = invitations.filter((i) => i.direction === "INCOMING").length;
  const outgoing = invitations.filter((i) => i.direction === "OUTGOING").length;

  const stats = [
    {
      label: "TOTAL INVITATIONS",
      value: invitations.length,
      icon: Inbox,
      accent: "text-white",
      glow: "from-white/10",
    },
    {
      label: "RECEIVED",
      value: incoming,
      icon: ArrowDownToLine,
      accent: "text-cyan-400",
      glow: "from-cyan-500/20",
    },
    {
      label: "SENT",
      value: outgoing,
      icon: ArrowUpFromLine,
      accent: "text-purple-400",
      glow: "from-purple-500/20",
    },
  ];

  return (
    <div className="grid sm:grid-cols-3 gap-3">
      {stats.map((stat) => {
        const Icon = stat.icon;
        return (
          <div
            key={stat.label}
            className="group relative overflow-hidden rounded-2xl border border-white/[0.06] bg-gradient-to-br from-white/[0.04] to-white/[0.01] p-5 transition-all duration-300 hover:border-white/[0.12] hover:shadow-lg hover:shadow-black/20 hover:-translate-y-0.5"
          >
            <div className={`absolute -top-12 -right-12 h-32 w-32 rounded-full bg-gradient-to-br ${stat.glow} to-transparent blur-2xl opacity-0 transition-opacity duration-500 group-hover:opacity-100`} />
            <div className="relative z-10 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] sm:text-[11px] font-bold tracking-[0.15em] text-slate-400 uppercase">
                  {stat.label}
                </span>
                <Icon className={`h-4 w-4 ${stat.accent} opacity-60`} />
              </div>
              <div className={`text-3xl font-extrabold tabular-nums leading-none ${stat.accent}`}>
                {stat.value.toLocaleString()}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
