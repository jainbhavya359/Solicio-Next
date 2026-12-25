"use client";

import Link from "next/link";
import { SignOutButton, useAuth } from "@clerk/nextjs";
import { ArrowUpRight, Menu, Moon, Sun, X } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import styles from "./Homepage.module.css";

export function ThemeToggle() {
  const trigger = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    // A client-side navigation can mount the layout without running its inline script.
    const page = trigger.current?.closest<HTMLElement>("[data-solicio-theme-root]");
    if (!page || page.dataset.theme) return;

    try {
      const theme = localStorage.getItem("solicio-home-theme");
      if (theme === "light" || theme === "dark") page.dataset.theme = theme;
    } catch {
      // The stylesheet follows the system preference when storage is unavailable.
    }
  }, []);

  function toggleTheme() {
    const page = trigger.current?.closest<HTMLElement>("[data-solicio-theme-root]");
    if (!page) return;

    const currentTheme = page.dataset.theme
      ?? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    const nextTheme = currentTheme === "dark" ? "light" : "dark";
    page.dataset.theme = nextTheme;

    try {
      localStorage.setItem("solicio-home-theme", nextTheme);
    } catch {
      // The current page still honors the selection when storage is unavailable.
    }
  }

  return (
    <button type="button" ref={trigger} data-theme-toggle className={styles.iconButton} onClick={toggleTheme}>
      <span className={styles.lightIcon}>
        <Moon size={18} aria-hidden="true" />
        <span className={styles.visuallyHidden}>Switch to dark mode</span>
      </span>
      <span className={styles.darkIcon}>
        <Sun size={19} aria-hidden="true" />
        <span className={styles.visuallyHidden}>Switch to light mode</span>
      </span>
    </button>
  );
}

export function HomeMenu({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  return (
    <div
      className={styles.mobileMenu}
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <button
        type="button"
        ref={trigger}
        className={styles.iconButton}
        aria-label={open ? "Close navigation" : "Open navigation"}
        aria-expanded={open}
        aria-controls="home-mobile-nav"
        onClick={() => setOpen(!open)}
      >
        {open ? <X size={21} aria-hidden="true" /> : <Menu size={21} aria-hidden="true" />}
      </button>
      <nav
        id="home-mobile-nav"
        aria-label="Mobile navigation"
        className={styles.mobileNav}
        hidden={!open}
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest("a, button")) {
            setOpen(false);
          }
        }}
      >
        {children}
      </nav>
    </div>
  );
}

export function HomeAccountAction() {
  const { isSignedIn } = useAuth();

  return isSignedIn ? (
    <SignOutButton>
      <button type="button" className={styles.headerButton}>Log out</button>
    </SignOutButton>
  ) : (
    <Link href="/signup" prefetch={false} className={styles.headerButton}>Get started</Link>
  );
}

export function HomePrimaryLink({
  className,
  label = "Get started",
}: {
  className: string;
  label?: string;
}) {
  const { isSignedIn } = useAuth();

  return (
    <Link href={isSignedIn ? "/dashboard" : "/signup"} prefetch={false} className={className}>
      {isSignedIn ? "Open dashboard" : label}
      <ArrowUpRight size={18} aria-hidden="true" />
    </Link>
  );
}
