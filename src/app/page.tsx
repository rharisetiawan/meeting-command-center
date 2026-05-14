"use client";

import { useState } from "react";
import TabSwitcher from "@/components/TabSwitcher";
import PreMeetingTab from "@/components/PreMeetingTab";
import PostMeetingTab from "@/components/PostMeetingTab";

const TABS = ["Pre-Meeting", "Post-Meeting"];

export default function Home() {
  const [activeTab, setActiveTab] = useState(0);

  return (
    <div className="flex-1 flex flex-col">
      {/* Background Gradient Effects */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-primary/5 rounded-full blur-[120px]" />
        <div className="absolute bottom-0 right-1/4 w-[400px] h-[400px] bg-accent/5 rounded-full blur-[100px]" />
      </div>

      <div className="relative z-10 flex-1 flex flex-col w-full max-w-[900px] mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {/* Header */}
        <header className="text-center mb-10">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-surface border border-border text-xs font-medium text-muted mb-5">
            <span className="w-2 h-2 rounded-full bg-success pulse-dot" />
            Internal Tool
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight mb-3">
            <span className="gradient-text">Meeting</span>{" "}
            <span className="text-foreground">Command Center</span>
          </h1>
          <p className="text-muted text-sm sm:text-base max-w-md mx-auto">
            Automate your meeting workflow — from agendas to summaries, action
            items, and Google Workspace sync.
          </p>
        </header>

        {/* Tabs */}
        <div className="mb-8">
          <TabSwitcher
            tabs={TABS}
            activeTab={activeTab}
            onChange={setActiveTab}
          />
        </div>

        {/* Tab Content */}
        <main className="flex-1">
          <div key={activeTab}>
            {activeTab === 0 ? <PreMeetingTab /> : <PostMeetingTab />}
          </div>
        </main>

        {/* Footer */}
        <footer className="mt-12 pb-4 text-center">
          <p className="text-xs text-muted/40">
            Meeting Command Center ·{" "}
            <span className="text-muted/30">
              Powered by Claude & Google Workspace
            </span>
          </p>
        </footer>
      </div>
    </div>
  );
}
