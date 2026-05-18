"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import TabSwitcher from "@/components/TabSwitcher";
import PreMeetingTab from "@/components/PreMeetingTab";
import PostMeetingTab from "@/components/PostMeetingTab";
import ComprehensiveRecapTab from "@/components/ComprehensiveRecapTab";
import WeeklyDigestTab from "@/components/WeeklyDigestTab";
import PreferencesTab from "@/components/PreferencesTab";

const TABS = [
  "Pre-Meeting",
  "Post-Meeting",
  "Recap",
  "Weekly Digest",
  "Preferences",
];

export default function Home() {
  const [activeTab, setActiveTab] = useState(0);
  const [loggingOut, setLoggingOut] = useState(false);
  const router = useRouter();

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/logout", { method: "POST" });
      router.replace("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="flex-1 flex flex-col">
      {/* Background Gradient Effects */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-primary/5 rounded-full blur-[120px]" />
        <div className="absolute bottom-0 right-1/4 w-[400px] h-[400px] bg-accent/5 rounded-full blur-[100px]" />
      </div>

      <div className="relative z-10 flex-1 flex flex-col w-full max-w-[900px] mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {/* Top bar with logout */}
        <div className="flex justify-end mb-2">
          <button
            onClick={handleLogout}
            disabled={loggingOut}
            className="text-xs text-muted hover:text-foreground border border-border rounded-lg px-3 py-1.5 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {loggingOut ? "Keluar..." : "Logout"}
          </button>
        </div>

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
            Otomatisasi workflow meeting — dari agenda, summary, sampai sync ke
            Google Workspace.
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
            {activeTab === 0 && <PreMeetingTab />}
            {activeTab === 1 && <PostMeetingTab />}
            {activeTab === 2 && <ComprehensiveRecapTab />}
            {activeTab === 3 && <WeeklyDigestTab />}
            {activeTab === 4 && <PreferencesTab />}
          </div>
        </main>

        {/* Footer */}
        <footer className="mt-12 pb-4 text-center">
          <p className="text-xs text-muted/40">
            Meeting Command Center ·{" "}
            <span className="text-muted/30">
              Powered by Gemini & Google Workspace
            </span>
          </p>
        </footer>
      </div>
    </div>
  );
}
