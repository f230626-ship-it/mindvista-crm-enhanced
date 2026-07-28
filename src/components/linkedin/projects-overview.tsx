"use client";

import { Folder, CheckCircle2, Clock } from "lucide-react";

interface ProjectsOverviewProps {
  projects: any[];
}

export function ProjectsOverview({ projects }: ProjectsOverviewProps) {
  const activeProjects = projects.filter((p) => p.is_current);
  const completedProjects = projects.filter((p) => !p.is_current);

  return (
    <div className="space-y-4">
      {/* Summary chips */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl border border-white/[0.06] bg-gradient-to-br from-white/[0.04] to-white/[0.01] p-5 space-y-1">
          <div className="text-2xl font-extrabold text-white tabular-nums">{projects.length}</div>
          <div className="text-[11px] font-bold tracking-[0.15em] text-slate-500 uppercase">Total Projects</div>
        </div>
        <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-5 space-y-1">
          <div className="text-2xl font-extrabold text-emerald-400 tabular-nums">{activeProjects.length}</div>
          <div className="text-[11px] font-bold tracking-[0.15em] text-emerald-400/60 uppercase">Active</div>
        </div>
        <div className="rounded-2xl border border-white/[0.06] bg-gradient-to-br from-white/[0.04] to-white/[0.01] p-5 space-y-1">
          <div className="text-2xl font-extrabold text-slate-400 tabular-nums">{completedProjects.length}</div>
          <div className="text-[11px] font-bold tracking-[0.15em] text-slate-500 uppercase">Completed</div>
        </div>
      </div>

      {/* Project list */}
      <div className="rounded-2xl border border-white/[0.06] bg-gradient-to-br from-white/[0.04] to-white/[0.01] divide-y divide-white/[0.04] overflow-hidden">
        {projects.slice(0, 8).map((project) => (
          <div key={project.id} className="flex items-start gap-4 px-6 py-4 hover:bg-white/[0.02] transition-colors">
            <div className={`flex h-9 w-9 items-center justify-center rounded-xl shrink-0 mt-0.5 ${
              project.is_current
                ? "bg-emerald-500/10 border border-emerald-500/20"
                : "bg-white/[0.04] border border-white/[0.06]"
            }`}>
              {project.is_current ? (
                <Clock className="h-4 w-4 text-emerald-400" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-slate-500" />
              )}
            </div>
            <div className="flex-1 min-w-0 space-y-1">
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-bold text-white truncate">{project.title}</h4>
                {project.is_current && (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-400 uppercase tracking-wider shrink-0">
                    Active
                  </span>
                )}
              </div>
              {project.description && (
                <p className="text-sm text-slate-400 line-clamp-2 leading-relaxed">{project.description}</p>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
