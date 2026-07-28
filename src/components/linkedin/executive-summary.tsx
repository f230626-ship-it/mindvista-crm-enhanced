"use client";

import { Briefcase, Award, Target, Users, GraduationCap, TrendingUp, User, MapPin, Building2 } from "lucide-react";

interface ExecutiveSummaryProps {
  summary: any;
  profile: any;
}

const STAT_DEFS = [
  { key: "years_of_experience", label: "YEARS EXPERIENCE", icon: TrendingUp, accent: "text-cyan-400", glow: "from-cyan-500/20" },
  { key: "total_positions", label: "POSITIONS", icon: Briefcase, accent: "text-purple-400", glow: "from-purple-500/20" },
  { key: "total_skills", label: "SKILLS", icon: Target, accent: "text-emerald-400", glow: "from-emerald-500/20" },
  { key: "total_endorsements", label: "ENDORSEMENTS", icon: Award, accent: "text-amber-400", glow: "from-amber-500/20" },
  { key: "total_projects", label: "PROJECTS", icon: Users, accent: "text-teal-400", glow: "from-teal-500/20" },
  { key: "total_certifications", label: "CERTIFICATIONS", icon: GraduationCap, accent: "text-rose-400", glow: "from-rose-500/20" },
];

export function ExecutiveSummary({ summary, profile }: ExecutiveSummaryProps) {
  return (
    <div className="space-y-4">
      {/* Profile Card */}
      {profile && (
        <div className="rounded-2xl border border-white/[0.06] bg-gradient-to-br from-white/[0.04] to-white/[0.01] p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/10 shrink-0">
              <User className="h-6 w-6 text-amber-400" />
            </div>
            <div className="space-y-1 min-w-0">
              <h3 className="text-lg font-bold text-white tracking-tight">
                {profile.first_name} {profile.last_name}
              </h3>
              {profile.headline && (
                <p className="text-sm text-slate-400 leading-snug">{profile.headline}</p>
              )}
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                {profile.location && (
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3 w-3" />
                    {profile.location}
                  </span>
                )}
              </div>
            </div>
          </div>

          {(summary.current_company || summary.current_title) && (
            <div className="flex flex-wrap gap-3">
              {summary.current_title && (
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.04] border border-white/[0.06] px-3 py-1.5 text-xs font-medium text-slate-300">
                  <Briefcase className="h-3 w-3 text-purple-400" />
                  {summary.current_title}
                </span>
              )}
              {summary.current_company && (
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.04] border border-white/[0.06] px-3 py-1.5 text-xs font-medium text-slate-300">
                  <Building2 className="h-3 w-3 text-cyan-400" />
                  {summary.current_company}
                </span>
              )}
            </div>
          )}

          {summary.strongest_expertise && summary.strongest_expertise.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-bold tracking-[0.15em] text-slate-500 uppercase">Strongest Expertise</p>
              <div className="flex flex-wrap gap-2">
                {summary.strongest_expertise.map((skill: string) => (
                  <span key={skill} className="rounded-lg bg-amber-500/10 border border-amber-500/20 px-3 py-1 text-xs font-semibold text-amber-400">
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Stats Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {STAT_DEFS.map((stat) => {
          const Icon = stat.icon;
          const value = summary[stat.key] || 0;
          return (
            <div
              key={stat.key}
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
                <div className={`text-2xl sm:text-3xl font-extrabold tabular-nums leading-none ${stat.accent}`}>
                  {value.toLocaleString()}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
