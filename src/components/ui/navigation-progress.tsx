"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

function NavigationProgressBar() {
  const pathname = usePathname();
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];

    setProgress(0);
    setVisible(true);

    timers.current.push(setTimeout(() => setProgress(60), 100));
    timers.current.push(setTimeout(() => setProgress(90), 300));
    timers.current.push(
      setTimeout(() => {
        setProgress(100);
        timers.current.push(setTimeout(() => setVisible(false), 300));
      }, 500)
    );

    return () => {
      timers.current.forEach(clearTimeout);
      timers.current = [];
    };
  }, [pathname]);

  if (!visible) return null;

  return (
    <div className="fixed top-0 left-0 right-0 z-[100] h-0.5 bg-transparent">
      <div
        className="h-full bg-primary transition-all duration-300 ease-out glow-brand"
        style={{ width: `${progress}%` }}
      />
    </div>
  );
}

export function NavigationProgress() {
  return (
    <Suspense fallback={null}>
      <NavigationProgressBar />
    </Suspense>
  );
}
