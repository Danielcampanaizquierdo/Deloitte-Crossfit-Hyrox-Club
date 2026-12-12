/** @jsx h */
/** @jsxFrag Fragment */
import { h } from "preact";
import { useState } from "preact/hooks";
import Avatar from "./Avatar.tsx";

export interface RankEntry {
  key: string;
  name: string;
  /** Raw number used for the comparison bar and the gap to the leader. */
  value: number;
  /** Already formatted for display. */
  shown: string;
  photoId?: string;
  /** Member id; when set the row opens that athlete's profile. */
  athleteId?: string;
  /** Rx / Scaled badge, WOD boards only. */
  tag?: "Rx" | "Scaled";
  mine?: boolean;
}

interface Props {
  /** Best first. */
  entries: RankEntry[];
  /** True when a bigger value wins (weight, reps); false for times. */
  higherBetter: boolean;
  /** Formats the gap to the leader, e.g. 65 -> "65 kg", 17 -> "0:17". */
  formatGap: (absoluteGap: number) => string;
  /** Rows shown (podium included) before "Ver todos". */
  limit?: number;
  /** Called with the athlete when a row is tapped. The parent island owns the
   * profile modal: a fixed overlay rendered inside an animated card would be
   * clipped to it. */
  onProfile?: (athlete: { id: string; name: string }) => void;
}

const PODIUM_ORDER = [1, 0, 2];

/** Podium for the top three, then a comparable list: every row shows the gap
 * to the leader and a bar scaled against them. */
export default function Ranking(
  { entries, higherBetter, formatGap, limit = 6, onProfile }: Props,
) {
  const [all, setAll] = useState(false);
  if (entries.length === 0) return null;

  const leader = entries[0].value;
  const sign = higherBetter ? "−" : "+";
  const gapOf = (v: number) => Math.abs(v - leader);
  const pctOf = (v: number) =>
    Math.max(
      6,
      Math.min(100, Math.round(higherBetter ? (v / leader) * 100 : (leader / v) * 100)),
    );

  const podium = entries.length >= 3 ? entries.slice(0, 3) : [];
  const rest = entries.slice(podium.length);
  const rowLimit = Math.max(0, limit - podium.length);
  const shownRest = all ? rest : rest.slice(0, rowLimit);

  // Where you are when you fall outside what is on screen.
  const myIndex = entries.findIndex((e) => e.mine);
  const visibleCount = podium.length + shownRest.length;
  const pinned = !all && myIndex >= visibleCount
    ? { entry: entries[myIndex], place: myIndex + 1 }
    : null;

  const openable = (e: RankEntry) =>
    e.athleteId && onProfile
      ? {
        role: "button" as const,
        tabIndex: 0,
        "aria-label": `Ver perfil de ${e.name}`,
        onClick: () => onProfile({ id: e.athleteId!, name: e.name }),
        onKeyDown: (ev: KeyboardEvent) => {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            onProfile({ id: e.athleteId!, name: e.name });
          }
        },
      }
      : {};

  const renderRow = (e: RankEntry, place: number, isPinned = false) => {
    const gap = gapOf(e.value);
    return (
      <li
        key={`${isPinned ? "me-" : ""}${e.key}`}
        class={`rank-row ${e.mine ? "is-mine" : ""} ${
          e.athleteId && onProfile ? "is-open" : ""
        }`}
        {...openable(e)}
      >
        <span class="rank-num">{place}</span>
        <Avatar name={e.name} photoId={e.photoId} size="sm" />
        <div class="rank-main">
          <span class="rank-name">
            <span class="rank-name-text">{e.name}</span>
            {e.mine && <em class="you">Tú</em>}
            {e.tag && (
              <span class={`tag ${e.tag === "Rx" ? "t-rx" : "t-scaled"}`}>
                {e.tag}
              </span>
            )}
          </span>
          <span class="rank-bar" aria-hidden="true">
            <span style={`width:${pctOf(e.value)}%`} />
          </span>
        </div>
        <div class="rank-score">
          <b>{e.shown}</b>
          {gap > 0 && (
            <small>
              {sign}
              {formatGap(gap)}
            </small>
          )}
        </div>
      </li>
    );
  };

  return (
    <div class="ranking">
      {podium.length === 3 && (
        <ol class="podium" aria-label="Podio">
          {PODIUM_ORDER.map((idx) => {
            const e = podium[idx];
            return (
              <li
                key={e.key}
                class={`podium-spot place-${idx + 1} ${
                  e.mine ? "is-mine" : ""
                } ${e.athleteId && onProfile ? "is-open" : ""}`}
                {...openable(e)}
              >
                <span class="podium-rank">{idx + 1}</span>
                <Avatar
                  name={e.name}
                  photoId={e.photoId}
                  size={idx === 0 ? "lg" : "md"}
                />
                <b class="podium-name">{e.name.split(" ")[0]}</b>
                <span class="podium-value">{e.shown}</span>
                {e.tag && (
                  <span class={`tag ${e.tag === "Rx" ? "t-rx" : "t-scaled"}`}>
                    {e.tag}
                  </span>
                )}
                {idx !== 0 && (
                  <small class="podium-gap">
                    {sign}
                    {formatGap(gapOf(e.value))}
                  </small>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {(shownRest.length > 0 || pinned) && (
        <ol
          class={`rank-list ${all && rest.length > rowLimit ? "is-scroll" : ""}`}
          start={podium.length + 1}
        >
          {shownRest.map((e, i) => renderRow(e, podium.length + i + 1))}
          {pinned && (
            <li class="rank-gap" aria-hidden="true">
              <span>···</span>
            </li>
          )}
          {pinned && renderRow(pinned.entry, pinned.place, true)}
        </ol>
      )}

      {rest.length > rowLimit && (
        <button
          type="button"
          class="linkbtn rank-toggle"
          onClick={() => setAll(!all)}
        >
          {all ? "Ver menos" : `Ver todos (${entries.length})`}
        </button>
      )}
    </div>
  );
}
