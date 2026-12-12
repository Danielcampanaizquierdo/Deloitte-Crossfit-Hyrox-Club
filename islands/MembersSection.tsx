/** @jsx h */
/** @jsxFrag Fragment */
import { Fragment, h } from "preact";
import { useMemo, useState } from "preact/hooks";
import MoreMenu from "../components/MoreMenu.tsx";
import Avatar from "../components/Avatar.tsx";
import Modal from "../components/Modal.tsx";
import { EditProfileModal } from "./MemberAuth.tsx";
import { OFFICES, officeLabel } from "../lib/offices.ts";
import { toast } from "../lib/toast.ts";
import {
  formatCalendarDate,
  formatPRValue,
  movementMetric,
  type PRMetric,
} from "../lib/movements.ts";

export interface MemberItem {
  id: string;
  name: string;
  level: string;
  goal: string;
  location: string;
  office?: string;
  department?: string;
  bio?: string;
  avatar?: string;
}

interface MemberPR {
  athleteId: string;
  memberName: string;
  movement: string;
  weight: number;
  metric?: PRMetric;
  date: string;
}

interface Props {
  members: MemberItem[];
  prs: MemberPR[];
  pendingCount: number;
  sessionMember?: { id: string } | null;
  isAdmin?: boolean;
}

const LEVELS: Record<string, { label: string; cls: string }> = {
  beginner: { label: "Principiante", cls: "lvl-b" },
  intermediate: { label: "Intermedio", cls: "lvl-i" },
  advanced: { label: "Avanzado", cls: "lvl-a" },
};

const GOALS: Record<string, string> = {
  crossfit: "CrossFit",
  hyrox: "HYROX",
  general: "Fitness general",
};

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export default function MembersSection(
  { members: initialMembers, prs, pendingCount, sessionMember, isAdmin }: Props,
) {
  const [members, setMembers] = useState(initialMembers);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  // Temporary password just issued by the administrator, shown once.
  const [issued, setIssued] = useState<
    { name: string; password: string } | null
  >(null);
  const [level, setLevel] = useState("all");
  const [goal, setGoal] = useState("all");
  const [office, setOffice] = useState("all");
  const [detail, setDetail] = useState<MemberItem | null>(null);

  const prsByAthlete = useMemo(() => {
    const map = new Map<string, MemberPR[]>();
    for (const pr of prs) {
      const key = pr.athleteId;
      const bucket = map.get(key);
      if (bucket) bucket.push(pr);
      else map.set(key, [pr]);
    }
    return map;
  }, [prs]);

  // Defensive fallback for legacy PRs with a blank athleteId: match them by
  // exact member name only. PRs that HAVE an athleteId are never indexed here,
  // so correctly-attributed records keep their homonym-safe matching.
  const prsByName = useMemo(() => {
    const map = new Map<string, MemberPR[]>();
    for (const pr of prs) {
      if (pr.athleteId) continue;
      const bucket = map.get(pr.memberName);
      if (bucket) bucket.push(pr);
      else map.set(pr.memberName, [pr]);
    }
    return map;
  }, [prs]);

  const filtered = members.filter((m) => {
    const term = search.trim().toLowerCase();
    const matchesSearch = !term ||
      m.name.toLowerCase().includes(term) ||
      m.location.toLowerCase().includes(term) ||
      (GOALS[m.goal] ?? "").toLowerCase().includes(term);
    return matchesSearch &&
      (level === "all" || m.level === level) &&
      (goal === "all" || m.goal === goal) &&
      (office === "all" || m.office === office);
  });

  const resetPassword = async (m: MemberItem) => {
    if (
      !confirm(
        `¿Restablecer la contraseña de ${m.name}? Se cerrará su sesión y recibirás una contraseña temporal.`,
      )
    ) return;
    try {
      const res = await fetch(`/api/members/${m.id}/reset-password`, {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setIssued({ name: data.name, password: data.temporaryPassword });
      } else {
        toast(data.error ?? "No se pudo restablecer la contraseña.", "error");
      }
    } catch {
      toast("Error de conexión.", "error");
    }
  };

  const purgeMember = async (m: MemberItem) => {
    const typed = globalThis.prompt(
      `BORRADO DEFINITIVO de ${m.name}.\n\n` +
        "Se eliminarán para siempre: su cuenta, su email (quedará libre para " +
        "volver a registrarse) y todos sus PRs. Sus reservas y scores de WOD " +
        "no se tocan.\n\nEsto no se puede deshacer. Escribe BORRAR para confirmar.",
    );
    if (typed?.trim().toUpperCase() !== "BORRAR") return;
    try {
      const res = await fetch(`/api/members/${m.id}/purge`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        toast(
          `${data.name} borrado. PRs eliminados: ${data.removedPrs}.`,
          "success",
        );
        setTimeout(() => globalThis.location.reload(), 900);
      } else {
        toast(data.error ?? "No se pudo borrar definitivamente.", "error");
      }
    } catch {
      toast("Error de conexión.", "error");
    }
  };

  const deleteMember = async (m: MemberItem) => {
    if (!confirm(`¿Eliminar la cuenta de ${m.name}? Esta acción no se puede deshacer.`)) return;
    try {
      const res = await fetch(`/api/members/${m.id}`, { method: "DELETE" });
      if (res.ok) {
        setMembers((list) => list.filter((x) => x.id !== m.id));
        if (detail?.id === m.id) setDetail(null);
        toast(`Cuenta de ${m.name} eliminada.`, "success");
      } else {
        const data = await res.json().catch(() => ({}));
        toast(data.error ?? "No se pudo eliminar la cuenta.", "error");
      }
    } catch {
      toast("Error de conexión.", "error");
    }
  };

  const stats = [
    { label: "Miembros", value: members.length },
    {
      label: "Competidores",
      value: members.filter((m) => m.level === "advanced").length,
    },
    {
      label: "Foco HYROX",
      value: members.filter((m) => m.goal === "hyrox").length,
    },
    ...(isAdmin ? [{ label: "Pendientes", value: pendingCount }] : []),
  ];

  return (
    <Fragment>
      <div class="section-head">
        <div>
          <span class="kicker">Atletas</span>
          <h2>La comunidad</h2>
          <p class="section-sub">
            {members.length} {members.length === 1 ? "atleta" : "atletas"} en el
            club
          </p>
        </div>
      </div>

      <div class={`stats stats-${stats.length}`}>
        {stats.map((s) => (
          <div key={s.label} class="stat">
            <small>{s.label}</small>
            <b>{s.value}</b>
          </div>
        ))}
      </div>

      <div class="filters">
        <input
          class="input"
          type="search"
          placeholder="Buscar atleta…"
          aria-label="Buscar miembro"
          value={search}
          onInput={(e) => setSearch((e.target as HTMLInputElement).value)}
        />
        <select
          class="input"
          aria-label="Filtrar por nivel"
          value={level}
          onChange={(e) => setLevel((e.target as HTMLSelectElement).value)}
        >
          <option value="all">Todos los niveles</option>
          <option value="beginner">Principiante</option>
          <option value="intermediate">Intermedio</option>
          <option value="advanced">Avanzado</option>
        </select>
        <select
          class="input"
          aria-label="Filtrar por objetivo"
          value={goal}
          onChange={(e) => setGoal((e.target as HTMLSelectElement).value)}
        >
          <option value="all">Todos los objetivos</option>
          <option value="crossfit">CrossFit</option>
          <option value="hyrox">HYROX</option>
          <option value="general">Fitness general</option>
        </select>
        <select
          class="input"
          aria-label="Filtrar por oficina"
          value={office}
          onChange={(e) => setOffice((e.target as HTMLSelectElement).value)}
        >
          <option value="all">Todas las oficinas</option>
          {OFFICES.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
        </select>
      </div>

      {filtered.length === 0 && (
        <div class="empty-state">
          <div class="empty-icon" aria-hidden="true">👥</div>
          <h3>
            {members.length === 0
              ? "Todavía no hay perfiles"
              : "Ningún miembro coincide"}
          </h3>
          <p class="muted">
            {members.length === 0
              ? "Crea el primer perfil del club."
              : "Prueba a limpiar los filtros o buscar otra cosa."}
          </p>
        </div>
      )}

      <div class="grid cards3">
        {filtered.map((m) => {
          const lvl = LEVELS[m.level] ?? { label: m.level, cls: "lvl-b" };
          const count = (prsByAthlete.get(m.id) ?? []).length +
            (prsByName.get(m.name) ?? []).length;
          return (
            <article
              key={m.id}
              class="card member-card is-clickable"
              tabIndex={0}
              role="button"
              aria-label={`Ver perfil de ${m.name}`}
              onClick={() => setDetail(m)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setDetail(m);
                }
              }}
            >
              <div class="card-body">
                <div class="member-head">
                  <div class="avatar">
                    {m.avatar
                      ? <img src={m.avatar} alt={m.name} />
                      : initials(m.name)}
                  </div>
                  <div>
                    <h3>{m.name}</h3>
                    <div class="meta">
                      <span>
                        {officeLabel(m.office) ? `🏢 ${officeLabel(m.office)}` : `📍 ${m.location}`}
                      </span>
                    </div>
                  </div>
                </div>
                <div class="member-tags">
                  <span class={`tag ${lvl.cls}`}>{lvl.label}</span>
                  <span class="tag t-goal">{GOALS[m.goal] ?? m.goal}</span>
                </div>
                <div class="member-foot">
                  <span>{count} {count === 1 ? "PR" : "PRs"}</span>
                  <span class="link-like">Ver perfil →</span>
                </div>
                {(isAdmin || sessionMember?.id === m.id) && (
                  <button
                    type="button"
                    class="btn dark btn-sm"
                    style="margin-top:10px;width:100%"
                    onClick={(e) => { e.stopPropagation(); setEditing(m.id); }}
                  >
                    {sessionMember?.id === m.id ? "Editar mi perfil" : "Editar perfil"}
                  </button>
                )}
                {isAdmin && (
                  <div
                    class="member-admin"
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => e.stopPropagation()}
                  >
                    <MoreMenu label="Acciones de administrador">
                      <button type="button" onClick={() => resetPassword(m)}>
                        Restablecer contraseña
                      </button>
                      <button
                        type="button"
                        class="more-danger"
                        onClick={() => deleteMember(m)}
                      >
                        Eliminar cuenta
                      </button>
                      <button
                        type="button"
                        class="more-danger"
                        onClick={() => purgeMember(m)}
                      >
                        Borrar definitivamente
                      </button>
                    </MoreMenu>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {issued && (
        <Modal
          open
          title="Contraseña temporal"
          subtitle={`Para ${issued.name}`}
          onClose={() => setIssued(null)}
        >
          <div class="form">
            <p class="muted">
              Pásasela por un canal privado. Solo se muestra ahora y su sesión
              anterior se ha cerrado. Pídele que la cambie en «Seguridad» al
              entrar.
            </p>
            <input
              class="input temp-password"
              type="text"
              readOnly
              value={issued.password}
              onFocus={(e) => (e.target as HTMLInputElement).select()}
            />
            <button
              type="button"
              class="btn green"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(issued.password);
                  toast("Copiada al portapapeles.", "success");
                } catch {
                  toast("Selecciónala y cópiala a mano.", "info");
                }
              }}
            >
              Copiar contraseña
            </button>
          </div>
        </Modal>
      )}

      {editing && (() => {
        const target = members.find((x) => x.id === editing);
        return target
          ? (
            <EditProfileModal
              memberId={target.id}
              initial={target}
              onClose={() => setEditing(null)}
            />
          )
          : null;
      })()}

      {detail && (
        <Modal
          open
          title={detail.name}
          subtitle={`${LEVELS[detail.level]?.label ?? detail.level} · ${
            GOALS[detail.goal] ?? detail.goal
          }`}
          onClose={() => setDetail(null)}
        >
          <div class="profile">
            <div class="profile-head">
              <Avatar
                name={detail.name}
                photoId={detail.avatar ? detail.id : undefined}
                size="lg"
              />
              <div>
                <div class="profile-facts">
                  {officeLabel(detail.office) && (
                    <span class="meta">🏢 {officeLabel(detail.office)}</span>
                  )}
                  {detail.department && (
                    <span class="meta">💼 {detail.department}</span>
                  )}
                  <span class="meta">📍 {detail.location}</span>
                </div>
                {detail.bio && <p class="muted">{detail.bio}</p>}
              </div>
            </div>

            {(isAdmin || sessionMember?.id === detail.id) && (
              <button
                type="button"
                class="btn green btn-sm"
                onClick={() => {
                  const id = detail.id;
                  setDetail(null);
                  setEditing(id);
                }}
              >
                {sessionMember?.id === detail.id ? "Editar mi perfil" : "Editar perfil"}
              </button>
            )}

            <h4 class="profile-sub">Récords personales</h4>
            {(() => {
              const own = [
                ...(prsByAthlete.get(detail.id) ?? []),
                ...(prsByName.get(detail.name) ?? []),
              ];
              if (own.length === 0) {
                return (
                  <p class="muted">
                    Todavía no ha registrado ningún PR aprobado.
                  </p>
                );
              }
              const sorted = [...own].sort((a, b) =>
                new Date(b.date).getTime() - new Date(a.date).getTime()
              );
              return (
                <ul class="profile-prs">
                  {sorted.map((pr, i) => (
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
              );
            })()}
          </div>
        </Modal>
      )}

    </Fragment>
  );
}
