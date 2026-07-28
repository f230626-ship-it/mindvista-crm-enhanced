"use client";

import { BookOpen, Award, GraduationCap } from "lucide-react";

interface LearningProgressProps {
  learning: any[];
  certifications: any[];
  education: any[];
}

export function LearningProgress({ learning, certifications, education }: LearningProgressProps) {
  const stats = [
    {
      label: "COURSES COMPLETED",
      value: learning.length,
      icon: BookOpen,
      accent: "text-purple-400",
      glow: "from-purple-500/20",
    },
    {
      label: "CERTIFICATIONS",
      value: certifications.length,
      icon: Award,
      accent: "text-amber-400",
      glow: "from-amber-500/20",
    },
    {
      label: "EDUCATION HISTORY",
      value: education.length,
      icon: GraduationCap,
      accent: "text-cyan-400",
      glow: "from-cyan-500/20",
    },
  ];

  return (
    <div className="grid sm:grid-cols-3 gap-3">
      {stats.map((stat) => {
        const Icon = stat.icon;
        return (
          <div
            key={stat.label}
            className="group relative overflow-hidden rounded-2xl border border-white/[0.06] bg-gradient-to-br from-white/[0.04] to-white/[0.01] p-6 text-center transition-all duration-300 hover:border-white/[0.12] hover:shadow-lg hover:shadow-black/20 hover:-translate-y-0.5"
          >
            <div className={`absolute -top-12 -right-12 h-32 w-32 rounded-full bg-gradient-to-br ${stat.glow} to-transparent blur-2xl opacity-0 transition-opacity duration-500 group-hover:opacity-100`} />
            <div className="relative z-10 flex flex-col items-center gap-3">
              <div className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${stat.glow} to-transparent border border-white/[0.06]`}>
                <Icon className={`h-5 w-5 ${stat.accent}`} />
              </div>
              <div className={`text-3xl font-extrabold tabular-nums leading-none ${stat.accent}`}>
                {stat.value}
              </div>
              <div className="text-[11px] font-bold tracking-[0.15em] text-slate-500 uppercase">
                {stat.label}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
