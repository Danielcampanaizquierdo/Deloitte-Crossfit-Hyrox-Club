/** @jsx h */
/** @jsxFrag Fragment */
import { Fragment, h } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { on, PENDING_CHANGED } from "../lib/bus.ts";
import { toast } from "../lib/toast.ts";

interface Tab {
  id: string;
  label: string;
}

interface Props {
  pendingCount?: number;
  isAdmin?: boolean;
  /** Ids of the published WODs, used for the "new WOD" notice. */
  wodIds?: string[];
}

const TABS: Tab[] = [
  { id: "home", label: "Inicio" },
  { id: "events", label: "Eventos" },
  { id: "wod", label: "WOD" },
  { id: "leaderboard", label: "PRs" },
  { id: "results", label: "Resultados" },
  { id: "gallery", label: "Galería" },
  { id: "members", label: "Comunidad" },
  { id: "settings", label: "Ajustes" },
  { id: "admin", label: "Admin" },
];

const IDS = TABS.map((t) => t.id);
/** Sections that stay on the phone bar; the rest go under "Más". */
const PRIMARY = ["home", "events", "wod", "leaderboard"];

// Line icons (inline SVG drawn with currentColor, so they follow the palette).
const ICON_PATHS: Record<string, string> = {
  home: "M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10",
  events:
    "M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM16 2v4M8 2v4M3 10h18",
  wod: "M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2.5 2M9.5 2h5",
  leaderboard:
    "M6 4h12v5a6 6 0 0 1-12 0V4zM6 6H3v1a3 3 0 0 0 3 3M18 6h3v1a3 3 0 0 1-3 3M12 15v4M8 21h8",
  results: "M5 22V3M5 4h13l-2 4 2 4H5",
  gallery:
    "M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM8.5 11a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM21 16l-5-5-8 8",
  members:
    "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 20c0-3.5 3-6 7-6s7 2.5 7 6M17 4.5a3.5 3.5 0 0 1 0 6.5M22 20c0-2.5-1.5-4.5-4-5.3",
  settings: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.6-7 8-7s8 3 8 7",
  admin:
    "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1",
};

function Icon({ id }: { id: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={ICON_PATHS[id]} />
    </svg>
  );
}


/** Shows one section and hides the rest.
 *
 * The sections are server-rendered siblings outside this island, so visibility
 * is toggled on the DOM nodes directly rather than by re-rendering them here. */
function showSection(id: string) {
  for (const tab of IDS) {
    document.getElementById(tab)?.classList.toggle("active", tab === id);
  }
}

const SEEN_WODS_KEY = "club:seen-wods";

function readSeenWods(): string[] | null {
  try {
    const raw = globalThis.localStorage.getItem(SEEN_WODS_KEY);
    return raw ? JSON.parse(raw) as string[] : null;
  } catch {
    return null;
  }
}

function writeSeenWods(ids: string[]): void {
  try {
    globalThis.localStorage.setItem(SEEN_WODS_KEY, JSON.stringify(ids));
  } catch { /* private mode: the notice simply shows again next time */ }
}

export default function TabNavigation(
  { pendingCount = 0, isAdmin = false, wodIds = [] }: Props,
) {
  const [active, setActive] = useState(TABS[0].id);
  // Server-rendered to start, then kept in step with the moderation queues,
  // which live in another island.
  const [pending, setPending] = useState(pendingCount);
  const [open, setOpen] = useState(false);
  const fabRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLElement>(null);

  useEffect(() => on<number>(PENDING_CHANGED, setPending), []);

  // New-WOD notice for athletes. The browser remembers which WODs this person
  // has already seen; anything published since then counts as pending, shows
  // a number on the WOD entry and raises a toast once on arrival.
  const [unseenWods, setUnseenWods] = useState(0);
  const markWodsSeen = () => {
    writeSeenWods(wodIds);
    setUnseenWods(0);
  };

  useEffect(() => {
    if (isAdmin) return;
    const seen = readSeenWods();
    if (seen === null) {
      // First visit on this device: nothing counts as new yet.
      writeSeenWods(wodIds);
      return;
    }
    const fresh = wodIds.filter((id) => !seen.includes(id)).length;
    if (fresh === 0) return;
    setUnseenWods(fresh);
    toast(
      fresh === 1
        ? "Nuevo WOD publicado en el pizarrón"
        : `${fresh} nuevos WODs publicados en el pizarrón`,
      "info",
    );
  }, []);

  useEffect(() => {
    // A hash in the URL (a shared link, a reload, or the back button) decides
    // which tab opens.
    const fromHash = () => {
      const hash = globalThis.location.hash.replace("#", "");
      const target = IDS.includes(hash) ? hash : TABS[0].id;
      setActive(target);
      showSection(target);
      if (target === "wod") markWodsSeen();
    };

    fromHash();
    globalThis.addEventListener("hashchange", fromHash);
    return () => globalThis.removeEventListener("hashchange", fromHash);
  }, []);

  // While the menu is open: trap Tab between the trigger and the items,
  // Escape closes, and the page behind can't scroll under the overlay.
  // Mirrors the pattern already used by components/Modal.tsx.
  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        return;
      }
      if (e.key !== "Tab") return;

      const focusable = [
        fabRef.current,
        ...Array.from(
          menuRef.current?.querySelectorAll<HTMLButtonElement>(".fab-item") ??
            [],
        ),
      ].filter((el): el is HTMLButtonElement => el !== null);
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);

    // Land keyboard focus on the current section's item, or the first one.
    const target = menuRef.current?.querySelector<HTMLButtonElement>(
      ".fab-item.is-active",
    ) ?? menuRef.current?.querySelector<HTMLButtonElement>(".fab-item");
    target?.focus();

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  const select = (id: string) => {
    setActive(id);
    showSection(id);
    if (id === "wod") markWodsSeen();
    // Pushing the hash keeps the tab shareable and puts it in history, so the
    // back button steps between tabs instead of leaving the page.
    if (globalThis.location.hash !== `#${id}`) {
      globalThis.history.pushState(null, "", `#${id}`);
    }
    setOpen(false);
    fabRef.current?.focus();
  };

  const close = () => {
    setOpen(false);
    fabRef.current?.focus();
  };

  const visibleTabs = TABS.filter((tab) => tab.id !== "admin" || isAdmin);
  const badgeFor = (id: string) =>
    id === "admin" ? pending : id === "wod" ? unseenWods : 0;
  const secondary = visibleTabs.filter((t) => !PRIMARY.includes(t.id));
  const moreActive = secondary.some((t) => t.id === active);
  const moreBadge = secondary.reduce((n, t) => n + badgeFor(t.id), 0);

  return (
    <Fragment>
      <div
        class={`fab-backdrop ${open ? "is-open" : ""}`}
        onClick={close}
        aria-hidden="true"
      />

      {/* Phone: the secondary sections open as a sheet above the bar. */}
      <nav
        ref={menuRef}
        class={`fab-menu ${open ? "is-open" : ""}`}
        aria-label="Más secciones del club"
      >
        {secondary.map((tab) => {
          const badge = badgeFor(tab.id);
          return (
            <button
              key={tab.id}
              type="button"
              class={`fab-item ${active === tab.id ? "is-active" : ""}`}
              aria-current={active === tab.id ? "page" : undefined}
              tabIndex={open ? 0 : -1}
              onClick={() => select(tab.id)}
            >
              <span class="fab-item-icon" aria-hidden="true">
                <Icon id={tab.id} />
              </span>
              <span class="fab-item-label">{tab.label}</span>
              {badge > 0 && <span class="fab-item-badge">{badge}</span>}
            </button>
          );
        })}
      </nav>

      {/* Always-visible section bar: bottom of the screen on phones (thumb
          reach), a row under the header on wide screens. */}
      <nav class="tabbar" aria-label="Secciones del club">
        {visibleTabs.map((tab) => {
          const badge = badgeFor(tab.id);
          const isPrimary = PRIMARY.includes(tab.id);
          return (
            <button
              key={tab.id}
              type="button"
              class={`tab ${isPrimary ? "" : "tab-secondary"} ${
                active === tab.id ? "is-active" : ""
              }`}
              aria-current={active === tab.id ? "page" : undefined}
              onClick={() => select(tab.id)}
            >
              <Icon id={tab.id} />
              <span>{tab.label}</span>
              {badge > 0 && <span class="tab-badge">{badge}</span>}
            </button>
          );
        })}
        <button
          ref={fabRef}
          type="button"
          class={`tab tab-more ${moreActive || open ? "is-active" : ""}`}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12h.01M12 12h.01M19 12h.01" />
          </svg>
          <span>Más</span>
          {moreBadge > 0 && <span class="tab-badge">{moreBadge}</span>}
        </button>
      </nav>
    </Fragment>
  );
}
