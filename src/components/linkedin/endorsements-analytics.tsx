"use client";

import { Award, TrendingUp } from "lucide-react";

interface EndorsementsAnalyticsProps {
  endorsements: any[];
}

export function EndorsementsAnalytics({ endorsements }: EndorsementsAnalyticsProps) {
  const skillCounts = endorsements.reduce((acc: any, e: any) => {
    acc[e.skill_name] = (acc[e.skill_name] || 0) + 1;
    return acc;
  }, {});

  const topEndorsed = Object.entries(skillCounts)
    .sort(([, a]: any, [, b]: any) => b - a)
    .slice(0, 5);

  const maxCount = topEndorsed.length > 0 ? (topEndorsed[0][1] as number) : 1;

  return (
    <div className="rounded-2xl border border-white/[0.06] bg-gradient-to-br from-white/[0.04] to-white/[0.01] p-6">
      <div className="grid md:grid-cols-2 gap-8">
        {/* Leaderboard */}
        <div className="space-y-4">
          <h3 className="text-sm font-bold text-white tracking-tight flex items-center gap-2">
            <Award className="h-4 w-4 text-amber-400" />
            Most Endorsed Skills
          </h3>
          <div className="space-y-3">
            {topEndorsed.map(([skill, count]: any, idx) => {
              const pct = Math.round(((count as number) / maxCount) * 100);
              return (
                <div key={skill} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className={`flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold shrink-0 ${
                        idx === 0 ? "bg-amber-500/15 text-amber-400" :
                        idx === 1 ? "bg-slate-400/10 text-slate-300" :
                        idx === 2 ? "bg-orange-500/10 text-orange-400" :
                        "bg-white/[0.04] text-slate-500"
                      }`}>
                        {idx + 1}
                      </span>
                      <span className="text-sm font-medium text-slate-300">{skill}</span>
                    </div>
                    <span className="text-sm font-mono font-bold text-white tabular-nums">{count as number}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/[0.04] overflow-hidden ml-10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-400 transition-all duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Stats */}
        <div className="space-y-4">
          <h3 className="text-sm font-bold text-white tracking-tight flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-teal-400" />
            Endorsement Stats
          </h3>
          <div className="space-y-3">
            <div className="rounded-xl bg-white/[0.03] border border-white/[0.04] p-5 space-y-1">
              <div className="text-3xl font-extrabold text-amber-400 tabular-nums">{endorsements.length}</div>
              <div className="text-[11px] font-bold tracking-[0.15em] text-slate-500 uppercase">Total Endorsements</div>
            </div>
            <div className="rounded-xl bg-white/[0.03] border border-white/[0.04] p-5 space-y-1">
              <div className="text-3xl font-extrabold text-cyan-400 tabular-nums">{Object.keys(skillCounts).length}</div>
              <div className="text-[11px] font-bold tracking-[0.15em] text-slate-500 uppercase">Unique Skills Endorsed</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
