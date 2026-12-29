"use client";

import { signOut, useSession } from "next-auth/react";
import { Moon, Sun, LogOut, SlidersHorizontal } from "lucide-react";
import { useTheme } from "./ThemeProvider";
import Image from "next/image";
import { XpLogo } from "./XpLogo";

interface HeaderProps {
  activeYear: number;
  availableYears: number[];
  onYearChange: (y: number) => void;
  onOpenSettings: () => void;
  settingsOpen?: boolean;
  /** Preview page has no session; hides sign-out. */
  showSignOut?: boolean;
}

export function Header({ activeYear, availableYears, onYearChange, onOpenSettings, settingsOpen, showSignOut = true }: HeaderProps) {
  const { data: session } = useSession();
  const { theme, toggle } = useTheme();

  return (
    <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6 flex flex-wrap items-center gap-x-3 gap-y-4">
      {/* Brand */}
      <div className="flex items-center gap-2.5 min-w-0 flex-1 md:flex-none">
        <XpLogo size={36} />
        <div className="flex flex-col min-w-0">
          <span className="font-black text-xl leading-tight tracking-tight">XP Wiz</span>
          <span className="text-[13px] leading-snug text-muted">Flying Blue</span>
        </div>
      </div>

      {/* Year selector: own row on phones, centred in the bar from md up */}
      <nav aria-label="Status year" className="seg order-last w-full md:order-none md:w-auto md:mx-auto md:min-w-[320px]">
        {availableYears.map((y) => (
          <button
            key={y}
            type="button"
            aria-pressed={activeYear === y}
            onClick={() => onYearChange(y)}
            className="seg-item"
          >
            {y}
          </button>
        ))}
      </nav>

      {/* Right controls */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={toggle}
          className="icon-btn"
          aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          title={theme === "dark" ? "Light mode" : "Dark mode"}
        >
          {theme === "dark" ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className={`icon-btn ${settingsOpen ? "ring-2 ring-inset ring-ink" : ""}`}
          aria-label="Settings"
          aria-expanded={settingsOpen}
          title="Settings"
        >
          <SlidersHorizontal className="w-5 h-5" />
        </button>

        {session?.user?.image && (
          <Image
            src={session.user.image}
            alt={session.user.name ?? "You"}
            width={36}
            height={36}
            className="rounded-full ring-2 ring-surface flex-shrink-0"
          />
        )}

        {showSignOut && (
          <button
            type="button"
            onClick={() => signOut()}
            className="icon-btn"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="w-5 h-5" />
          </button>
        )}
      </div>
    </header>
  );
}
