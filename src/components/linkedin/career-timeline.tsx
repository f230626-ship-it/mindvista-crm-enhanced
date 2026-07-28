"use client";

import { format } from "date-fns";
import { Briefcase, MapPin, Calendar } from "lucide-react";

interface CareerTimelineProps {
  positions: any[];
}

export function CareerTimeline({ positions }: CareerTimelineProps) {
  return (
    <div className="rounded-2xl border border-white/[0.06] bg-gradient-to-br from-white/[0.04] to-white/[0.01] p-6">
      <div className="space-y-0">
        {positions.map((position, index) => {
          const startDate = position.started_on ? new Date(position.started_on) : null;
          const endDate = position.finished_on ? new Date(position.finished_on) : null;
          const isLast = index === positions.length - 1;

          return (
            <div key={position.id} className="relative flex gap-5">
              {/* Timeline spine */}
              <div className="flex flex-col items-center shrink-0">
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-xl shrink-0 ${
                    position.is_current
                      ? "bg-amber-500/15 border border-amber-500/30"
                      : "bg-white/[0.06] border border-white/[0.08]"
                  }`}
                >
                  <Briefcase
                    className={`h-3.5 w-3.5 ${
                      position.is_current ? "text-amber-400" : "text-slate-500"
                    }`}
                  />
                </div>
                {!isLast && (
                  <div className="w-px flex-1 bg-white/[0.06] my-2" />
                )}
              </div>

              {/* Content */}
              <div className={`flex-1 ${isLast ? "pb-0" : "pb-6"}`}>
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                  <div className="space-y-1">
                    <h4 className="text-sm font-bold text-white">{position.title}</h4>
                    <p className="text-sm text-slate-400">{position.company_name}</p>
                  </div>
                  {position.is_current && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-400 uppercase tracking-wider shrink-0 self-start">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      Current
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-slate-500">
                  <span className="flex items-center gap-1">
                    <Calendar className="h-3 w-3" />
                    {startDate && format(startDate, "MMM yyyy")}
                    {" — "}
                    {endDate ? format(endDate, "MMM yyyy") : "Present"}
                  </span>
                  {position.location && (
                    <span className="flex items-center gap-1">
                      <MapPin className="h-3 w-3" />
                      {position.location}
                    </span>
                  )}
                </div>

                {position.description && (
                  <p className="text-sm text-slate-400 mt-3 line-clamp-3 leading-relaxed">
                    {position.description}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
