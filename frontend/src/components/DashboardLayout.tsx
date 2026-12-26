"use client";

import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import ModalDialog from "@/components/ModalDialog";
import {
  api,
  getActiveProjectId,
  setActiveProjectId,
  setActiveProjectUser,
  subscribeToProjectChange,
  requestFailureMessage,
  type AuthUser,
  type GameProject,
} from "@/lib/api";

interface DashboardLayoutProps {
  children: React.ReactNode;
}

interface NavigationItem {
  name: string;
  href: string;
  section: "Build" | "Test";
  icon: React.ReactNode;
}

interface CommandItem {
  id: string;
  name: string;
  category: string;
  action: () => void;
}

interface CommandNavigationItem {
  name: string;
  href: string;
  category: "Build" | "Test" | "Support";
  icon: React.ReactNode;
}

const iconClassName = "h-4 w-4";

const IconGrid = () => (
  <svg className={iconClassName} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M4 5.5A1.5 1.5 0 015.5 4h4A1.5 1.5 0 0111 5.5v4A1.5 1.5 0 019.5 11h-4A1.5 1.5 0 014 9.5v-4zM13 5.5A1.5 1.5 0 0114.5 4h4A1.5 1.5 0 0120 5.5v4a1.5 1.5 0 01-1.5 1.5h-4A1.5 1.5 0 0113 9.5v-4zM4 14.5A1.5 1.5 0 015.5 13h4a1.5 1.5 0 011.5 1.5v4A1.5 1.5 0 019.5 20h-4A1.5 1.5 0 014 18.5v-4zM13 14.5a1.5 1.5 0 011.5-1.5h4a1.5 1.5 0 011.5 1.5v4a1.5 1.5 0 01-1.5 1.5h-4a1.5 1.5 0 01-1.5-1.5v-4z" />
  </svg>
);

const IconArchive = () => (
  <svg className={iconClassName} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M4 8h16M6 8v10.5A1.5 1.5 0 007.5 20h9a1.5 1.5 0 001.5-1.5V8M8 8V5.5A1.5 1.5 0 019.5 4h5A1.5 1.5 0 0116 5.5V8M10 12h4" />
  </svg>
);

const IconBlueprint = () => (
  <svg className={iconClassName} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M7 4h6l4 4v12H7V4zM13 4v4h4M9.5 12h5M9.5 15h5" />
  </svg>
);

const IconAgent = () => (
  <svg className={iconClassName} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M6.5 7.5h11v9h-11v-9zM9 11h.01M15 11h.01M9.5 14h5M12 7.5V4.5M10.5 4.5h3M4 10.5H2.5M21.5 10.5H20" />
  </svg>
);

const IconDecisions = () => (
  <svg className={iconClassName} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M8 5.5h9.5M8 10.5h9.5M8 15.5h5.5M4.5 5.5h.01M4.5 10.5h.01M4.5 15.5h.01" />
  </svg>
);

const IconSearch = () => (
  <svg className={iconClassName} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M20 20l-4.5-4.5M17.5 10.75a6.75 6.75 0 11-13.5 0 6.75 6.75 0 0113.5 0z" />
  </svg>
);

const IconPlay = () => (
  <svg className={iconClassName} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M10 8.5v7l6-3.5-6-3.5z" />
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
  </svg>
);

const IconPeople = () => (
  <svg className={iconClassName} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M8.5 11a3 3 0 100-6 3 3 0 000 6zM15.5 10a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM3.5 19.5c.7-3 2.4-4.5 5-4.5s4.3 1.5 5 4.5M13.2 15.2c2.8-.2 4.8 1.2 5.5 4.3" />
  </svg>
);

const IconChart = () => (
  <svg className={iconClassName} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M4 19.5V5.5M4 19.5h16M8 16v-4M12 16V8M16 16v-7" />
  </svg>
);

const IconMenu = () => (
  <svg className={iconClassName} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M4 7h16M4 12h16M4 17h16" />
  </svg>
);

const IconClose = () => (
  <svg className={iconClassName} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M6 6l12 12M18 6L6 18" />
  </svg>
);

const IconMoon = () => (
  <svg className={iconClassName} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M20 15.5A8.5 8.5 0 018.5 4 7 7 0 1020 15.5z" />
  </svg>
);

const IconSun = () => (
  <svg className={iconClassName} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M12 4V2.5M12 21.5V20M4 12H2.5M21.5 12H20M17.66 6.34l1.06-1.06M5.28 18.72l1.06-1.06M6.34 6.34 5.28 5.28M18.72 18.72l-1.06-1.06M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
  </svg>
);

const navigationItems: NavigationItem[] = [
  { name: "Home", href: "/", section: "Build", icon: <IconGrid /> },
  { name: "Sources", href: "/knowledge", section: "Build", icon: <IconArchive /> },
  { name: "Decisions", href: "/decisions", section: "Build", icon: <IconDecisions /> },
  { name: "Blueprints", href: "/blueprints", section: "Build", icon: <IconBlueprint /> },
  { name: "Design Agent", href: "/design-agent", section: "Build", icon: <IconAgent /> },
  { name: "Workspace", href: "/workspace", section: "Build", icon: <IconPeople /> },
  { name: "Lore Search", href: "/query", section: "Test", icon: <IconSearch /> },
  { name: "Runtime Test", href: "/vertical-slice", section: "Test", icon: <IconPlay /> },
];

const commandNavigationItems: CommandNavigationItem[] = [
  ...navigationItems.map((item) => ({
    name: item.name,
    href: item.href,
    category: item.section,
    icon: item.icon,
  })),
  { name: "NPC Studio", href: "/npcs", category: "Support", icon: <IconPeople /> },
  { name: "Hint Studio", href: "/hints", category: "Support", icon: <IconPlay /> },
  { name: "Diagnostics", href: "/analytics", category: "Support", icon: <IconChart /> },
];

const sections: NavigationItem["section"][] = ["Build", "Test"];
const themeStorageKey = "gamemind-theme";
const themeChangeEvent = "gamemind-theme-change";
const publicAccountRoutes = new Set([
  "/login",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/accept-invitation",
]);

function isPublicAccountRoute(pathname: string): boolean {
  return publicAccountRoutes.has(pathname);
}

function getStoredTheme(): "light" | "dark" {
  if (typeof window === "undefined") return "light";
  return window.localStorage.getItem(themeStorageKey) === "dark" ? "dark" : "light";
}

function subscribeToThemeChange(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(themeChangeEvent, callback);

  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(themeChangeEvent, callback);
  };
}

export default function DashboardLayout({ children }: DashboardLayoutProps) {
  const pathname = usePathname();
  const router = useRouter();

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const theme = useSyncExternalStore(subscribeToThemeChange, getStoredTheme, () => "light");
  const activeProjectId = useSyncExternalStore(subscribeToProjectChange, getActiveProjectId, () => "default_project");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [projects, setProjects] = useState<GameProject[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const [projectError, setProjectError] = useState<string | null>(null);
  const [projectDialogOpen, setProjectDialogOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [creatingProject, setCreatingProject] = useState(false);
  const [sessionUser, setSessionUser] = useState<AuthUser | null>(null);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [connection, setConnection] = useState<"checking" | "connected" | "degraded" | "unavailable">("checking");
  const [retry, setRetry] = useState(0);
  const isPublicRoute = isPublicAccountRoute(pathname);

  useEffect(() => {
    if (isPublicRoute) return;
    let active = true;
    let inFlight = false;
    const checkConnection = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const health = await api.getHealth();
        if (active) setConnection(health.status === "healthy" ? "connected" : "degraded");
      } catch {
        if (active) setConnection("unavailable");
      } finally {
        inFlight = false;
      }
    };
    void Promise.resolve().then(() => {
      if (active) {
        setConnection("checking");
        void checkConnection();
      }
    });
    const interval = window.setInterval(checkConnection, 30_000);
    return () => { active = false; window.clearInterval(interval); };
  }, [isPublicRoute, retry]);

  useEffect(() => {
    if (isPublicRoute) return;
    let active = true;

    const loadWorkspace = async () => {
      // Yield first so this is a true async synchronization step, rather than
      // scheduling a second render directly from the effect body.
      await Promise.resolve();
      if (!active) return;
      setProjectsLoading(true);
      setWorkspaceReady(false);
      setProjectError(null);

      try {
        const session = await api.getAuthSession();
        if (!active) return;

        setSessionUser(session.user);
        setActiveProjectUser(session.user?.id ?? null);
        if (session.auth_required && !session.user) {
          router.replace("/login");
          return;
        }

        const loadedProjects = await api.getProjects();
        if (!active) return;
        setProjects(loadedProjects);

        const storedProjectId = getActiveProjectId();
        const selectedProject = loadedProjects.some((project) => project.id === storedProjectId)
          ? storedProjectId
          : loadedProjects[0]?.id ?? "";
        if (selectedProject !== storedProjectId) setActiveProjectId(selectedProject);
        setWorkspaceReady(true);
      } catch (error: unknown) {
        if (active) setProjectError(requestFailureMessage(error, "Workspace"));
      } finally {
        if (active) setProjectsLoading(false);
      }
    };

    void loadWorkspace();

    return () => {
      active = false;
    };
  }, [isPublicRoute, router, retry]);

  const currentPage = useMemo(
    () => navigationItems.find((item) => isRouteActive(pathname, item.href)) ?? navigationItems[0],
    [pathname]
  );
  const pageTitle =
    pathname === "/hints"
      ? "Hint Studio"
      : pathname === "/analytics"
        ? "Diagnostics"
        : pathname === "/npcs"
          ? "NPC Studio"
          : currentPage.name;

  const commands: CommandItem[] = useMemo(
    () =>
      commandNavigationItems.map((item) => ({
        id: item.href,
        name: item.name,
        category: item.category,
        action: () => {
          router.push(item.href);
          setMobileNavOpen(false);
        },
      })),
    [router]
  );

  const filteredCommands = useMemo(
    () => commands.filter((cmd) => cmd.name.toLowerCase().includes(searchQuery.toLowerCase())),
    [commands, searchQuery]
  );

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const toggleTheme = () => {
    const nextTheme = theme === "dark" ? "light" : "dark";
    window.localStorage.setItem(themeStorageKey, nextTheme);
    window.dispatchEvent(new Event(themeChangeEvent));
  };

  const selectProject = (projectId: string) => {
    setActiveProjectId(projectId);
    setProjectError(null);
  };

  const createProject = async (event: React.FormEvent) => {
    event.preventDefault();
    const name = newProjectName.trim();
    if (!name) return;

    setCreatingProject(true);
    setProjectError(null);
    try {
      const project = await api.createProject(name);
      setProjects((current) => [...current, project]);
      setActiveProjectId(project.id);
      setNewProjectName("");
      setProjectDialogOpen(false);
    } catch (error: unknown) {
      setProjectError(error instanceof Error ? error.message : "Could not create workspace.");
    } finally {
      setCreatingProject(false);
    }
  };

  const signOut = async () => {
    setAccountMenuOpen(false);
    await api.logout();
    setSessionUser(null);
    setActiveProjectUser(null);
    router.replace("/login");
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        if (!paletteOpen && document.querySelector("dialog[open]")) return;
        event.preventDefault();
        setPaletteOpen((prev) => !prev);
        setSearchQuery("");
        setActiveIndex(0);
        return;
      }

      if (!paletteOpen || filteredCommands.length === 0 || !(event.target instanceof HTMLInputElement) || event.target.id !== "command-search") return;

      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActiveIndex((prev) => (prev + 1) % filteredCommands.length);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setActiveIndex((prev) => (prev - 1 + filteredCommands.length) % filteredCommands.length);
      } else if (event.key === "Enter") {
        event.preventDefault();
        filteredCommands[activeIndex]?.action();
        setPaletteOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeIndex, filteredCommands, paletteOpen]);

  const executeCommand = (index: number) => {
    filteredCommands[index]?.action();
    setPaletteOpen(false);
  };

  if (isPublicRoute) return <>{children}</>;

  return (
    <div className="min-h-dvh bg-[var(--background)] text-[var(--foreground)] antialiased">
      <div className="flex min-h-dvh">
        <Sidebar pathname={pathname} onNavigate={() => setMobileNavOpen(false)} />

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex min-h-16 items-center justify-between border-b border-[var(--border)] bg-[var(--sidebar)] px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation"
                aria-haspopup="dialog"
                aria-expanded={mobileNavOpen}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] transition hover:border-[var(--accent)] hover:text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] lg:hidden"
              >
                <IconMenu />
              </button>
              <div className="min-w-0">
                <p className="truncate font-display text-base font-semibold leading-none text-[var(--foreground)]">{pageTitle}</p>
                <p className="mt-1 hidden text-xs text-[var(--text-secondary)] sm:block">Evidence-first game design</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="hidden items-center gap-2 lg:flex">
                <label className="sr-only" htmlFor="active-project">
                  Active workspace
                </label>
                <select
                  id="active-project"
                  value={activeProjectId}
                  onChange={(event) => selectProject(event.target.value)}
                  disabled={projectsLoading || projects.length === 0}
                  className="h-10 max-w-44 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--foreground)] outline-none transition hover:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50"
                  title={projectError || "Active workspace"}
                >
                  {projectsLoading ? <option>Loading workspace</option> : null}
                  {projects.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setProjectDialogOpen(true)}
                  className="btn-secondary h-10 whitespace-nowrap px-3 text-xs"
                >
                  New project
                </button>
              </div>
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="hidden h-10 w-72 items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-left text-xs text-[var(--text-secondary)] transition hover:border-[var(--accent)] hover:text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] xl:flex"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <IconSearch />
                  <span className="truncate">Search pages</span>
                </span>
                <kbd className="rounded-lg border border-[var(--border)] bg-[var(--card-muted)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-secondary)]">
                  Ctrl K
                </kbd>
              </button>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
                className="inline-flex h-10 min-w-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text-secondary)] transition hover:border-[var(--accent)] hover:text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              >
                <span className="sm:hidden">{theme === "dark" ? <IconSun /> : <IconMoon />}</span>
                <span className="hidden items-center gap-2 sm:flex">
                  {theme === "dark" ? <IconSun /> : <IconMoon />}
                  {theme === "dark" ? "Light" : "Dark"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setRetry((value) => value + 1)}
                disabled={connection === "checking" || projectsLoading}
                title="Recheck API connection and workspace access"
                className="hidden items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] sm:flex"
              >
                <span className={`h-1.5 w-1.5 rounded-full ${connection === "connected" && workspaceReady ? "bg-[var(--green)]" : "bg-[var(--text-tertiary)]"}`} />
                <span aria-live="polite">{projectsLoading || connection === "checking" ? "Checking API" : !workspaceReady ? "Workspace unavailable" : connection === "connected" ? "API connected" : connection === "degraded" ? "API degraded" : "API unavailable"}</span>
              </button>
              {sessionUser && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setAccountMenuOpen((open) => !open)}
                    aria-expanded={accountMenuOpen}
                    aria-haspopup="menu"
                    className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-semibold text-[var(--foreground)] transition hover:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  >
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]" aria-hidden="true">
                      {sessionUser.email.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="hidden max-w-36 truncate md:block">{sessionUser.email}</span>
                  </button>
                  {accountMenuOpen && (
                    <div className="absolute right-0 z-40 mt-2 w-56 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2 shadow-xl" role="menu">
                      <p className="truncate px-3 py-2 text-xs text-[var(--text-secondary)]">{sessionUser.email}</p>
                      <button
                        type="button"
                        onClick={signOut}
                        className="flex h-10 w-full items-center rounded-xl px-3 text-left text-sm font-medium text-[var(--foreground)] transition hover:bg-[var(--card-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                        role="menuitem"
                      >
                        Sign out
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </header>

          <main key={activeProjectId} className="flex-1 px-4 py-8 sm:px-6 lg:px-10">
            {projectsLoading ? (
              <WorkspaceState
                eyebrow="Workspace"
                title="Preparing your workspace."
                body="Checking the projects available to this account before loading game data."
              />
            ) : !workspaceReady ? (
              <WorkspaceState
                eyebrow="Workspace unavailable"
                title="We could not confirm your workspace."
                body={projectError || "Try again after the API connection is available."}
                actionLabel="Try again"
                onAction={() => setRetry((value) => value + 1)}
              />
            ) : projects.length === 0 ? (
              <WorkspaceState
                eyebrow="Workspace"
                title="Create your first game workspace."
                body="Your documents, design decisions, and approved runtime data stay isolated per game."
                actionLabel="Create workspace"
                onAction={() => setProjectDialogOpen(true)}
              />
            ) : (
              children
            )}
          </main>
        </div>
      </div>

      {mobileNavOpen && (
        <ModalDialog label="Workspace navigation" className="drawer-dialog" onClose={() => setMobileNavOpen(false)}>
          <div className="relative h-full w-[min(22rem,88vw)] border-r border-[var(--border)] bg-[var(--sidebar)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
              <Brand />
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation"
                data-autofocus
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] text-[var(--text-secondary)] transition hover:border-[var(--accent)] hover:text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              >
                <IconClose />
              </button>
            </div>
            <div className="border-b border-[var(--border)] px-5 py-4">
              <label className="page-kicker" htmlFor="mobile-active-project">Active workspace</label>
              <select
                id="mobile-active-project"
                value={activeProjectId}
                onChange={(event) => selectProject(event.target.value)}
                disabled={projectsLoading || projects.length === 0}
                className="mt-2 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--foreground)] outline-none focus:ring-2 focus:ring-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {projectsLoading ? <option>Loading workspace</option> : null}
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  setProjectDialogOpen(true);
                }}
                className="btn-secondary mt-3 w-full"
              >
                New project
              </button>
            </div>
            <Navigation pathname={pathname} onNavigate={() => setMobileNavOpen(false)} />
          </div>
        </ModalDialog>
      )}

      {paletteOpen && (
        <ModalDialog label="Search pages" className="max-w-xl" onClose={() => setPaletteOpen(false)}>
          <div className="flex max-h-[28rem] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] shadow-2xl">
            <div className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-3">
              <span className="text-[var(--text-secondary)]">
                <IconSearch />
              </span>
              <input
                id="command-search"
                aria-label="Search pages"
                type="text"
                placeholder="Search pages..."
                value={searchQuery}
                onChange={(event) => {
                  setSearchQuery(event.target.value);
                  setActiveIndex(0);
                }}
                className="h-10 flex-1 bg-transparent text-sm text-[var(--foreground)] outline-none placeholder:text-[var(--text-tertiary)]"
                data-autofocus
              />
              <button
                type="button"
                onClick={() => setPaletteOpen(false)}
                aria-label="Close command palette"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] transition hover:bg-[var(--card-muted)] hover:text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              >
                <IconClose />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-2">
              {filteredCommands.length === 0 ? (
                <div className="py-12 text-center">
                  <p className="text-sm font-semibold text-[var(--foreground)]">No matching page</p>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">&quot;{searchQuery}&quot; is not in the workspace.</p>
                </div>
              ) : (
                <div className="space-y-1">
                  {filteredCommands.map((cmd, index) => {
                    const isActive = index === activeIndex;

                    return (
                      <button
                        key={cmd.id}
                        type="button"
                        onClick={() => executeCommand(index)}
                        onMouseEnter={() => setActiveIndex(index)}
                        className={`flex min-h-11 w-full items-center justify-between rounded-xl px-3 text-left text-sm transition focus:outline-none focus:ring-2 focus:ring-[var(--accent)] ${
                          isActive
                            ? "bg-[var(--accent-soft)] text-[var(--foreground)]"
                            : "text-[var(--text-secondary)] hover:bg-[var(--card-muted)] hover:text-[var(--foreground)]"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-3">
                          <span className="text-[var(--text-secondary)]">
                          {commandNavigationItems.find((item) => item.href === cmd.id)?.icon}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate font-semibold">{cmd.name}</span>
                            <span className="block text-xs text-[var(--text-tertiary)]">{cmd.category}</span>
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-[var(--border)] bg-[var(--card-muted)] px-3 py-2 text-[10px] font-medium text-[var(--text-secondary)]">
              <span>Arrow keys to move · Enter to open</span>
              <span>Esc to close</span>
            </div>
          </div>
        </ModalDialog>
      )}

      {projectDialogOpen && (
        <ModalDialog labelledBy="new-project-title" className="max-w-md" dismissible={!creatingProject} onClose={() => setProjectDialogOpen(false)}>
          <section
            className="relative w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-2xl"
          >
            <p className="page-kicker">New workspace</p>
            <h2 id="new-project-title" className="mt-3 text-2xl font-semibold text-[var(--foreground)]">
              Name your game project.
            </h2>
            <p className="mt-3 text-sm leading-6 text-[var(--text-secondary)]">
              Sources, blueprints, searches, and runtime data will stay separate from your other projects.
            </p>
            <form className="mt-6" onSubmit={createProject}>
              <label htmlFor="new-project-name" className="mb-2 block text-sm font-semibold text-[var(--foreground)]">
                Project name
              </label>
              <input
                id="new-project-name"
                value={newProjectName}
                onChange={(event) => setNewProjectName(event.target.value)}
                maxLength={100}
                minLength={2}
                required
                data-autofocus
                placeholder="e.g. Moonlit Citadel"
                className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--foreground)] outline-none placeholder:text-[var(--text-tertiary)] focus:ring-2 focus:ring-[var(--accent)]"
              />
              {projectError && <p className="mt-3 text-sm text-[var(--danger-text)]" role="alert">{projectError}</p>}
              <div className="mt-6 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setProjectDialogOpen(false)}
                  disabled={creatingProject}
                  className="btn-secondary disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Cancel
                </button>
                <button type="submit" disabled={creatingProject || newProjectName.trim().length < 2} className="btn-primary disabled:cursor-not-allowed disabled:opacity-50">
                  {creatingProject ? "Creating" : "Create project"}
                </button>
              </div>
            </form>
          </section>
        </ModalDialog>
      )}
    </div>
  );
}

function Sidebar({ pathname, onNavigate }: { pathname: string; onNavigate: () => void }) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-[220px] shrink-0 border-r border-[var(--border)] bg-[var(--sidebar)] lg:flex lg:flex-col">
      <div className="border-b border-[var(--border)] px-5 py-5">
        <Brand />
      </div>
      <Navigation pathname={pathname} onNavigate={onNavigate} />
    </aside>
  );
}

function WorkspaceState({
  eyebrow,
  title,
  body,
  actionLabel,
  onAction,
}: {
  eyebrow: string;
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <section className="mx-auto flex min-h-[52vh] max-w-xl flex-col justify-center py-10">
      <p className="page-kicker">{eyebrow}</p>
      <h1 className="mt-4 font-display text-3xl font-semibold tracking-tight text-[var(--foreground)] sm:text-4xl">{title}</h1>
      <p className="mt-4 max-w-lg text-sm leading-7 text-[var(--text-secondary)]">{body}</p>
      {actionLabel && onAction ? (
        <button type="button" onClick={onAction} className="btn-primary mt-8 w-fit">
          {actionLabel}
        </button>
      ) : null}
    </section>
  );
}

function Brand() {
  return (
    <Link href="/" className="group flex items-center gap-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-[var(--accent)]">
      <Image
        src="/brand/gamemind-icon.svg"
        alt=""
        aria-hidden="true"
        width={40}
        height={40}
        className="h-10 w-10 rounded-[0.7rem]"
      />
        <div>
          <p className="font-display text-lg font-semibold leading-none tracking-tight text-[var(--foreground)]">GameMind</p>
          <p className="mt-1.5 font-mono text-[10px] font-semibold uppercase tracking-normal text-[var(--text-secondary)]">
            Evidence-first game design
          </p>
        </div>
    </Link>
  );
}

function Navigation({ pathname, onNavigate }: { pathname: string; onNavigate: () => void }) {
  return (
    <nav className="flex-1 overflow-y-auto px-3 py-5">
      {sections.map((section) => (
        <div key={section} className="mb-7 last:mb-0">
          <p className="px-3 font-mono text-[10px] font-semibold uppercase tracking-normal text-[var(--text-tertiary)]">{section}</p>
          <div className="mt-3 space-y-1">
            {navigationItems
              .filter((item) => item.section === section)
              .map((item) => {
                const active = isRouteActive(pathname, item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={`group flex min-h-11 items-center gap-3 rounded-lg border-l-2 px-3 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-[var(--accent)] ${
                      active
                        ? "border-[var(--accent)] bg-[var(--card-muted)] text-[var(--foreground)]"
                        : "border-transparent text-[var(--text-secondary)] hover:bg-[var(--card-muted)] hover:text-[var(--foreground)]"
                    }`}
                  >
                    <span className={active ? "text-[var(--accent)]" : "text-[var(--text-tertiary)] group-hover:text-[var(--text-secondary)]"}>
                      {item.icon}
                    </span>
                    <span>{item.name}</span>
                  </Link>
                );
              })}
          </div>
        </div>
      ))}
    </nav>
  );
}

function isRouteActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
