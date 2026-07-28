"use client";

import { Sparkles } from "lucide-react";

interface AIRecommendationsProps {
  recommendations: string[];
}

export function AIRecommendations({ recommendations }: AIRecommendationsProps) {
  if (recommendations.length === 0) return null;

  return (
    <div className="rounded-2xl border border-amber-500/20 bg-gradient-to-br from-amber-500/5 via-white/[0.02] to-purple-500/5 p-6 space-y-5">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 border border-amber-500/20">
          <Sparkles className="h-5 w-5 text-amber-400" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-white tracking-tight">AI-Powered Recommendations</h3>
          <p className="text-xs text-slate-400">Personalized insights to strengthen this profile</p>
        </div>
      </div>
      <div className="space-y-2.5">
        {recommendations.map((rec, idx) => (
          <div
            key={idx}
            className="flex items-start gap-3.5 rounded-xl bg-white/[0.03] border border-white/[0.04] px-4 py-3 transition-colors hover:bg-white/[0.05]"
          >
            <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-amber-500/10 shrink-0 mt-0.5">
              <span className="text-[11px] font-bold text-amber-400">{idx + 1}</span>
            </div>
            <span className="text-sm text-slate-300 leading-relaxed">{rec}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
