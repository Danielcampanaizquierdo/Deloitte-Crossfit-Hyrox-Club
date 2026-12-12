/** @jsx h */
/** @jsxFrag Fragment */
import { h } from "preact";
import { useEffect, useState } from "preact/hooks";
import Modal from "./Modal.tsx";
import Avatar from "./Avatar.tsx";
import { officeLabel } from "../lib/offices.ts";
import {
  formatCalendarDate,
  formatPRValue,
  movementMetric,
  type PRMetric,
} from "../lib/movements.ts";

interface Profile {
  id: string;
  name: string;
  level: string;
  goal: string;
  location: string;
  office?: string;
  department?: string;
  bio?: string;
  hasPhoto: boolean;
  joinedAt: string;
  prs: { movement: string; weight: number; metric?: PRMetric; date: string }[];
}

const LEVELS: Record<string, string> = {
  beginner: "Principiante",
  intermediate: "Intermedio",
  advanced: "Avanzado",
};
const GOALS: Record<string, string> = {
  crossfit: "CrossFit",
  hyrox: "HYROX",
  general: "Fitness general",
};

/** Read-only club profile of any member, opened from the roster and the
 * rankings. Loads on open so the lists never carry every profile. */
export default function ProfileModal(
  { memberId, name, onClose }: {
    memberId: string;
    /** Shown while the profile loads. */
    name: string;
    onClose: () => void;
  },
) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch(`/api/members/${encodeURIComponent(memberId)}/profile`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((p) => alive && setProfile(p))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [memberId]);

  const office = officeLabel(profile?.office);

  return (
    <Modal
      open
      title={profile?.name ?? name}
      subtitle={profile
        ? `${LEVELS[profile.level] ?? profile.level} · ${
          GOALS[profile.goal] ?? profile.goal
        }`
        : undefined}
      onClose={onClose}
    >
      {failed && (
        <p class="muted">
          Este atleta no tiene perfil público (puede que su cuenta ya no
          exista).
        </p>
      )}
      {!profile && !failed && <p class="muted">Cargando…</p>}
      {profile && (
        <div class="profile">
          <div class="profile-head">
            <Avatar
              name={profile.name}
              photoId={profile.hasPhoto ? profile.id : undefined}
              size="lg"
            />
            <div class="profile-facts">
              {office && <span class="meta">🏢 {office}</span>}
              {profile.department && (
                <span class="meta">💼 {profile.department}</span>
              )}
              <span class="meta">📍 {profile.location}</span>
              <span class="meta">
                🗓 En el club desde {formatCalendarDate(profile.joinedAt)}
              </span>
            </div>
          </div>
          {profile.bio && <p class="profile-bio">{profile.bio}</p>}

          <h4 class="profile-sub">Récords personales</h4>
          {profile.prs.length === 0
            ? <p class="muted">Todavía no tiene ningún PR aprobado.</p>
            : (
              <ul class="profile-prs">
                {profile.prs.map((pr, i) => (
                  <li key={`${pr.movement}-${i}`}>
                    <span>{pr.movement}</span>
                    <b>
                      {formatPRValue(
                        pr.weight,
                        pr.metric ?? movementMetric(pr.movement),
                      )}
                    </b>
                    <small>{formatCalendarDate(pr.date)}</small>
                  </li>
                ))}
              </ul>
            )}
        </div>
      )}
    </Modal>
  );
}
