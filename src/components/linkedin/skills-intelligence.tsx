"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

interface SkillsIntelligenceProps {
  skills: any[];
  endorsements: any[];
}

function SkillsTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { value?: number }[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-slate-900/95 backdrop-blur-md border border-white/10 p-3.5 rounded-xl shadow-2xl shadow-black/40 text-xs">
      <p className="font-bold text-white mb-1">{label}</p>
      <p className="text-slate-300">
        <span className="font-mono font-bold text-amber-400">{payload[0].value}</span> endorsements
      </p>
    </div>
  );
}

export function SkillsIntelligence({ skills, endorsements }: SkillsIntelligenceProps) {
  const skillCounts = endorsements.reduce((acc: any, e: any) => {
    acc[e.skill_name] = (acc[e.skill_name] || 0) + 1;
    return acc;
  }, {});

  const topSkills = Object.entries(skillCounts)
    .sort(([, a]: any, [, b]: any) => b - a)
    .slice(0, 10)
    .map(([name, count]) => ({ name, endorsements: count }));

  const avgPerSkill = skills.length > 0 ? Math.round(endorsements.length / skills.length) : 0;

  return (
    <div className="grid md:grid-cols-2 gap-4">
      {/* Chart */}
      <div className="rounded-2xl border border-white/[0.06] bg-gradient-to-br from-white/[0.04] to-white/[0.01] p-6 flex flex-col">
        <h3 className="text-sm font-bold text-white tracking-tight mb-4">Top Endorsed Skills</h3>
        <div className="flex-1 w-full min-h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={topSkills} margin={{ top: 4, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
              <XAxis
                dataKey="name"
                angle={-45}
                textAnchor="end"
                height={100}
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11, fill: "#94a3b8" }}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 12, fill: "#94a3b8" }}
                width={40}
              />
              <Tooltip content={<SkillsTooltip />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
              <Bar
                dataKey="endorsements"
                fill="#f59e0b"
                radius={[6, 6, 0, 0]}
                maxBarSize={40}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Stats */}
      <div className="rounded-2xl border border-white/[0.06] bg-gradient-to-br from-white/[0.04] to-white/[0.01] p-6 space-y-5">
        <h3 className="text-sm font-bold text-white tracking-tight">Skills Summary</h3>
        <div className="space-y-3">
          <div className="rounded-xl bg-white/[0.03] border border-white/[0.04] p-4 space-y-1">
            <div className="text-3xl font-extrabold text-purple-400 tabular-nums">{skills.length}</div>
            <div className="text-[11px] font-bold tracking-[0.15em] text-slate-500 uppercase">Total Skills</div>
          </div>
          <div className="rounded-xl bg-white/[0.03] border border-white/[0.04] p-4 space-y-1">
            <div className="text-3xl font-extrabold text-amber-400 tabular-nums">{endorsements.length}</div>
            <div className="text-[11px] font-bold tracking-[0.15em] text-slate-500 uppercase">Total Endorsements</div>
          </div>
          <div className="rounded-xl bg-white/[0.03] border border-white/[0.04] p-4 space-y-1">
            <div className="text-3xl font-extrabold text-teal-400 tabular-nums">{avgPerSkill}</div>
            <div className="text-[11px] font-bold tracking-[0.15em] text-slate-500 uppercase">Avg Endorsements / Skill</div>
          </div>
        </div>
      </div>
    </div>
  );
}
