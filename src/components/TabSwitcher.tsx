"use client";

import { useState, useRef, useEffect } from "react";

interface TabSwitcherProps {
  tabs: string[];
  activeTab: number;
  onChange: (index: number) => void;
}

const ICON_PATHS = [
  // 0: Pre-Meeting (clipboard with check)
  "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4",
  // 1: Post-Meeting (computer)
  "M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z",
  // 2: Comprehensive Recap (document with edit/sparkle — stylized)
  "M9 12h6m-6 4h4m1 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V12m-3 7l2 2 4-4",
  // 3: Weekly Digest (envelope)
  "M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z",
  // 4: Preferences (gear)
  "M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065zM15 12a3 3 0 11-6 0 3 3 0 016 0z",
];

export default function TabSwitcher({
  tabs,
  activeTab,
  onChange,
}: TabSwitcherProps) {
  const [indicatorStyle, setIndicatorStyle] = useState({ left: 0, width: 0 });
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    const el = tabRefs.current[activeTab];
    if (el) {
      setIndicatorStyle({
        left: el.offsetLeft,
        width: el.offsetWidth,
      });
    }
  }, [activeTab]);

  return (
    <div className="relative flex gap-1 p-1 rounded-xl bg-surface/60 backdrop-blur-sm border border-border overflow-x-auto">
      {tabs.map((tab, i) => (
        <button
          key={tab}
          ref={(el) => {
            tabRefs.current[i] = el;
          }}
          onClick={() => onChange(i)}
          className={`relative z-10 flex-1 min-w-[120px] px-4 sm:px-6 py-3 text-sm font-medium rounded-lg transition-colors duration-200 cursor-pointer whitespace-nowrap ${
            activeTab === i
              ? "text-foreground"
              : "text-muted hover:text-foreground/80"
          }`}
        >
          <span className="flex items-center justify-center gap-2">
            <svg
              className="w-4 h-4 shrink-0"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d={ICON_PATHS[i] ?? ICON_PATHS[0]}
              />
            </svg>
            {tab}
          </span>
        </button>
      ))}

      {/* Animated indicator */}
      <div
        className="absolute top-1 bottom-1 rounded-lg bg-gradient-to-r from-primary/20 to-accent/20 border border-primary/30 transition-all duration-300 ease-[cubic-bezier(0.4,0,0.2,1)]"
        style={{
          left: `${indicatorStyle.left}px`,
          width: `${indicatorStyle.width}px`,
        }}
      />
    </div>
  );
}
