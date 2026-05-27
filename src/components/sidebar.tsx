"use client";

import * as React from "react";
import { createContext, useContext, useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { PartyPopper, X } from "lucide-react";

import { cn } from "@/lib/utils";
import { ChatExperience } from "@/components/chat/chat-experience";

type NewsItem = { date: string; content: string };

type SidebarContextValue = {
  newsOpen: boolean;
  chatOpen: boolean;
  toggleNews: () => void;
  toggleChat: () => void;
  closeNews: () => void;
  closeChat: () => void;
};

const SidebarContext = createContext<SidebarContextValue | null>(null);

export function useSidebar() {
  const ctx = useContext(SidebarContext);
  if (!ctx) throw new Error("useSidebar must be used within <SidebarProvider>");
  return ctx;
}

/**
 * Open state for News (right sidebar) and Chat (full-width bottom-up panel).
 * They're mutually exclusive — opening one closes the other.
 */
export function SidebarProvider({ children }: { children: React.ReactNode }) {
  const [newsOpen, setNewsOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const anyOpen = newsOpen || chatOpen;

  useEffect(() => {
    if (!anyOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setNewsOpen(false);
        setChatOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [anyOpen]);

  return (
    <SidebarContext.Provider
      value={{
        newsOpen,
        chatOpen,
        toggleNews: () =>
          setNewsOpen((o) => {
            const next = !o;
            if (next) setChatOpen(false);
            return next;
          }),
        toggleChat: () =>
          setChatOpen((o) => {
            const next = !o;
            if (next) setNewsOpen(false);
            return next;
          }),
        closeNews: () => setNewsOpen(false),
        closeChat: () => setChatOpen(false),
      }}
    >
      {children}
    </SidebarContext.Provider>
  );
}

/**
 * Vertical push for Chat: the homepage (children) collapses upward and the chat
 * panel grows from the bottom to full width — like the News sidebar, but on the
 * vertical axis. The theme ball (fixed, higher stacking) stays visible on top.
 */
export function ChatStage({ children }: { children: React.ReactNode }) {
  const { chatOpen, closeChat } = useSidebar();
  // Transform-based (GPU) so it stays smooth. The chat is a fixed, viewport-sized
  // overlay so its translateY(%) resolves reliably; it sits below the header
  // (z-10) and the theme ball (z-10), which stay visible/clickable on top.
  const spring = { type: "spring", stiffness: 300, damping: 34 } as const;

  return (
    <>
      <motion.div
        inert={chatOpen}
        initial={false}
        animate={{ y: chatOpen ? -60 : 0, opacity: chatOpen ? 0 : 1 }}
        transition={spring}
        className="flex flex-1 overflow-hidden"
      >
        {children}
      </motion.div>
      <motion.section
        inert={!chatOpen}
        initial={false}
        animate={{ y: chatOpen ? "0%" : "100%" }}
        transition={spring}
        className="fixed inset-0 z-[5] bg-background"
      >
        <ChatExperience active={chatOpen} onClose={closeChat} />
      </motion.section>
    </>
  );
}

/**
 * Push layout for News: page content on the left (compressed when News is open)
 * and the News panel sliding in from the right.
 */
export function SidebarLayout({
  news,
  children,
}: {
  news: NewsItem[];
  children: React.ReactNode;
}) {
  const { newsOpen, closeNews } = useSidebar();

  // 50% of the screen on desktop, full-width on small screens.
  const [openWidth, setOpenWidth] = useState(0);
  useEffect(() => {
    const compute = () => {
      const vw = window.innerWidth;
      setOpenWidth(vw < 768 ? vw : Math.round(vw / 2));
    };
    compute();
    window.addEventListener("resize", compute);
    return () => window.removeEventListener("resize", compute);
  }, []);

  return (
    <div className="flex flex-1 overflow-hidden">
      <main className="flex flex-1 items-center justify-center p-8">{children}</main>

      <AnimatePresence>
        {newsOpen && (
          <motion.aside
            key="news"
            aria-label="News"
            initial={{ width: 0 }}
            animate={{ width: openWidth }}
            exit={{ width: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 34 }}
            className="relative z-20 shrink-0 overflow-hidden border-l border-border/60 bg-background"
          >
            <div style={{ width: openWidth }} className="flex h-full flex-col">
              <NewsPanel news={news} onClose={closeNews} />
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
}

function PanelHeader({
  title,
  onClose,
}: {
  title: string;
  onClose: () => void;
}) {
  return (
    <div className="flex shrink-0 items-center justify-between border-b border-border/50 px-5 py-4">
      <h2 className="text-[1.05rem] font-medium">{title}</h2>
      <button
        type="button"
        onClick={onClose}
        aria-label={`Close ${title}`}
        className="-mr-1 flex items-center justify-center rounded-md p-1 text-foreground/50 transition-colors hover:text-foreground"
      >
        <X className="size-5" strokeWidth={1.5} />
      </button>
    </div>
  );
}

function NewsPanel({
  news,
  onClose,
}: {
  news: NewsItem[];
  onClose: () => void;
}) {
  return (
    <>
      <PanelHeader title="News" onClose={onClose} />
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-4 pb-8">
        <ul className="flex flex-col gap-6">
          {news.map((item, i) => (
            <li key={i} className="flex flex-col gap-1">
              <span className="text-[0.85rem] font-medium text-muted-foreground">
                {item.date}
              </span>
              <p className="text-[0.95rem] leading-relaxed">{item.content}</p>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

/** The "News" pill that toggles the News panel. Place it among the socials. */
export function NewsTrigger() {
  const { newsOpen, toggleNews } = useSidebar();
  return (
    <motion.button
      type="button"
      aria-label="News"
      aria-expanded={newsOpen}
      onClick={toggleNews}
      whileTap={{ scale: 0.95 }}
      className={cn(
        "group -ml-1.5 flex cursor-pointer items-center rounded-[20px] p-1.5 text-foreground opacity-80 transition-all duration-300 hover:bg-foreground hover:text-background hover:opacity-100 max-sm:bg-foreground max-sm:text-background max-sm:opacity-100",
        newsOpen && "bg-foreground text-background opacity-100",
      )}
    >
      <span className="flex items-center justify-center">
        <PartyPopper className="size-[19px]" strokeWidth={1.5} />
      </span>
      <span
        className={cn(
          "max-w-0 overflow-hidden whitespace-nowrap text-[0.8rem] font-medium opacity-0 transition-all duration-300 group-hover:max-w-[60px] group-hover:pr-1 group-hover:pl-2 group-hover:opacity-100 max-sm:max-w-[60px] max-sm:pr-1 max-sm:pl-2 max-sm:opacity-100",
          newsOpen && "max-w-[60px] pr-1 pl-2 opacity-100",
        )}
      >
        News
      </span>
    </motion.button>
  );
}
