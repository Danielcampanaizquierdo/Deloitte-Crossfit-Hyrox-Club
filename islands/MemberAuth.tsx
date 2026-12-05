/** @jsx h */
/** @jsxFrag Fragment */
import { Fragment, h } from "preact";
import { useEffect, useState } from "preact/hooks";
import Modal from "../components/Modal.tsx";
import Avatar from "../components/Avatar.tsx";
import { toast } from "../lib/toast.ts";
import { compressImage } from "../lib/imageCompress.ts";
import { on, OPEN_JOIN, OPEN_LOGIN } from "../lib/bus.ts";

export interface SessionMember {
  id: string;
  name: string;
  email: string;
}

interface Props {
  member: SessionMember | null;
  /** An administrator is logged in (no member profile). */
  isAdmin?: boolean;
  /** Large centred actions for the logged-out access screen. */
  gate?: boolean;
  /** Render the logged-in account settings (profile, security, log out)
   * instead of the compact account bar. */
  panel?: boolean;
  /** The signed-in member has a profile photo to show. */
  hasPhoto?: boolean;
}

/** Account bar: who is logged in, plus the log-in and sign-up forms.
 *
 * Owns both forms so any island can ask for them over the bus rather than
 * duplicating them. */
export default function MemberAuth(
  { member, isAdmin = false, gate = false, panel = false, hasPhoto = false }:
    Props,
) {
  const [mode, setMode] = useState<
    "login" | "register" | "change-password" | "edit-profile" | null
  >(null);
  const [loggingOut, setLoggingOut] = useState(false);

  const signedIn = member !== null || isAdmin;
  useEffect(() => on(OPEN_LOGIN, () => !signedIn && setMode("login")), [signedIn]);
  useEffect(() => on(OPEN_JOIN, () => !signedIn && setMode("register")), [signedIn]);

  const logout = async () => {
    setLoggingOut(true);
    try {
      const response = await fetch(
        isAdmin && !member ? "/api/admin/logout" : "/api/auth/logout",
        { method: "POST" },
      );
      if (!response.ok) throw new Error("logout failed");
      globalThis.location.reload();
    } catch {
      toast("No se pudo cerrar la sesión. Inténtalo de nuevo.", "error");
      setLoggingOut(false);
    }
  };

  const chevron = (
    <svg class="settings-chev" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 6l6 6-6 6" />
    </svg>
  );

  const settings = (
    <div class="settings">
      <div class="settings-me">
        <Avatar
          name={member ? member.name : "Administrador"}
          photoId={hasPhoto && member ? member.id : undefined}
          size="lg"
        />
        <div class="settings-who">
          <b>{member ? member.name : "Administrador"}</b>
          <small>{member ? member.email : "Cuenta de administración"}</small>
        </div>
      </div>
      <ul class="settings-list">
        {member && (
          <li>
            <button type="button" onClick={() => setMode("edit-profile")}>
              <span class="settings-txt">
                <b>Editar perfil</b>
                <small>Foto, nombre, nivel, objetivo y presentación</small>
              </span>
              {chevron}
            </button>
          </li>
        )}
        {member && (
          <li>
            <button type="button" onClick={() => setMode("change-password")}>
              <span class="settings-txt">
                <b>Cambiar contraseña</b>
                <small>Protege tu cuenta</small>
              </span>
              {chevron}
            </button>
          </li>
        )}
        <li>
          <button
            type="button"
            class="is-danger"
            onClick={logout}
            disabled={loggingOut}
          >
            <span class="settings-txt">
              <b>{loggingOut ? "Saliendo…" : "Cerrar sesión"}</b>
            </span>
          </button>
        </li>
      </ul>
    </div>
  );

  return (
    <Fragment>
      {signedIn
        ? (panel ? settings : null)
        : (
          <div class={gate ? "authbar gate-actions actions" : "authbar"}>
            <button
              type="button"
              class={gate ? "btn green btn-lg" : "btn ghost btn-sm"}
              onClick={() => setMode(gate ? "register" : "login")}
            >
              {gate ? "Reservar" : "Iniciar sesión"}
            </button>
            <button
              type="button"
              class={gate ? "btn dark btn-lg" : "btn green btn-sm"}
              onClick={() => setMode(gate ? "login" : "register")}
            >
              {gate ? "Iniciar sesión" : "Crear cuenta"}
            </button>
          </div>
        )}

      {mode === "login" && (
        <LoginModal
          onClose={() => setMode(null)}
          onSwitch={() => setMode("register")}
        />
      )}
      {mode === "register" && (
        <RegisterModal
          onClose={() => setMode(null)}
          onSwitch={() => setMode("login")}
        />
      )}
      {mode === "change-password" && member && (
        <ChangePasswordModal onClose={() => setMode(null)} />
      )}
      {mode === "edit-profile" && member && (
        <EditProfileModal memberId={member.id} onClose={() => setMode(null)} />
      )}
    </Fragment>
  );
}

export function EditProfileModal(
  { memberId, onClose, initial }: {
    memberId: string;
    onClose: () => void;
    /** Profile to prefill with (admin editing another member). Without it
     * the modal loads the logged-in member's own profile. */
    initial?: {
      name: string;
      level: string;
      goal: string;
      location: string;
      bio?: string;
      avatar?: string;
    };
  },
) {
  const [name, setName] = useState(initial?.name ?? "");
  const [level, setLevel] = useState(initial?.level ?? "beginner");
  const [goal, setGoal] = useState(initial?.goal ?? "crossfit");
  const [location, setLocation] = useState(initial?.location ?? "");
  const [bio, setBio] = useState(initial?.bio ?? "");
  const [avatar, setAvatar] = useState(initial?.avatar ?? "");
  const [ready, setReady] = useState(initial !== undefined);
  const [processing, setProcessing] = useState(false);
  const [loading, setLoading] = useState(false);

  // Prefill from the live profile so a member edits their real current values,
  // not the trimmed session summary (which only knows id/name/email).
  useEffect(() => {
    if (initial) return;
    let alive = true;
    (async () => {
      try {
        const res = await fetch("/api/auth/me");
        const data = await res.json().catch(() => ({}));
        const m = data?.member;
        if (alive && m) {
          setName(m.name ?? "");
          setLevel(m.level ?? "beginner");
          setGoal(m.goal ?? "crossfit");
          setLocation(m.location ?? "");
          setBio(m.bio ?? "");
          setAvatar(m.avatar ?? "");
        }
      } finally {
        if (alive) setReady(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const onPickImage = async (e: Event) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast("Selecciona un archivo de imagen.", "error");
      input.value = "";
      return;
    }
    setProcessing(true);
    try {
      setAvatar(await compressImage(file));
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "No se pudo cargar la foto.",
        "error",
      );
    } finally {
      setProcessing(false);
      input.value = "";
    }
  };

  const submit = async (e: Event) => {
    e.preventDefault();
    if (!name.trim() || !location.trim()) {
      toast("El nombre y la ubicación son obligatorios.", "error");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/members/${memberId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          level,
          goal,
          location: location.trim(),
          bio: bio.trim(),
          avatar,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data.error ?? "No se pudo guardar el perfil.", "error");
        return;
      }
      toast("Perfil actualizado.", "success");
      globalThis.location.reload();
    } catch {
      toast("Error de conexión. Inténtalo de nuevo.", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal open title="Editar perfil" onClose={onClose}>
      {!ready
        ? <p class="muted">Cargando…</p>
        : (
          <form class="form" onSubmit={submit}>
            <label class="field">
              <span>Nombre</span>
              <input
                class="input"
                type="text"
                required
                value={name}
                onInput={(e) => setName((e.target as HTMLInputElement).value)}
              />
            </label>
            <div class="field-row">
              <label class="field">
                <span>Nivel</span>
                <select
                  class="input"
                  value={level}
                  onChange={(e) =>
                    setLevel((e.target as HTMLSelectElement).value)}
                >
                  <option value="beginner">Principiante</option>
                  <option value="intermediate">Intermedio</option>
                  <option value="advanced">Avanzado</option>
                </select>
              </label>
              <label class="field">
                <span>Objetivo</span>
                <select
                  class="input"
                  value={goal}
                  onChange={(e) =>
                    setGoal((e.target as HTMLSelectElement).value)}
                >
                  <option value="crossfit">CrossFit</option>
                  <option value="hyrox">HYROX</option>
                  <option value="general">Fitness general</option>
                </select>
              </label>
            </div>
            <label class="field">
              <span>Ubicación</span>
              <input
                class="input"
                type="text"
                required
                value={location}
                onInput={(e) =>
                  setLocation((e.target as HTMLInputElement).value)}
              />
            </label>
            <label class="field">
              <span>
                Sobre ti <em>(opcional)</em>
              </span>
              <textarea
                class="input"
                value={bio}
                onInput={(e) => setBio((e.target as HTMLTextAreaElement).value)}
              />
            </label>
            <label class="field">
              <span>
                Foto de perfil <em>(opcional)</em>
              </span>
              {avatar
                ? (
                  <div class="image-preview">
                    <img src={avatar} alt="Vista previa" />
                    <button
                      type="button"
                      class="btn dark btn-sm"
                      onClick={() => setAvatar("")}
                    >
                      Quitar foto
                    </button>
                  </div>
                )
                : (
                  <input
                    class="input"
                    type="file"
                    accept="image/*"
                    disabled={processing}
                    onChange={onPickImage}
                  />
                )}
              {processing && <small class="muted">Procesando imagen…</small>}
            </label>
            <button
              class="btn green"
              type="submit"
              disabled={loading || processing}
            >
              {loading ? "Guardando…" : "Guardar cambios"}
            </button>
          </form>
        )}
    </Modal>
  );
}

function ChangePasswordModal({ onClose }: { onClose: () => void }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: Event) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast("La nueva contraseña debe tener al menos 8 caracteres.", "error");
      return;
    }
    if (newPassword !== confirmation) {
      toast("Las contraseñas no coinciden.", "error");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast(data.error ?? "No se pudo cambiar la contraseña.", "error");
        return;
      }
      toast("Contraseña cambiada y sesiones anteriores cerradas.", "success");
      globalThis.location.reload();
    } catch {
      toast("Error de conexión. Inténtalo de nuevo.", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open
      title="Cambiar contraseña"
      subtitle="Se cerrarán las demás sesiones de tu cuenta"
      onClose={onClose}
    >
      <form class="form" onSubmit={submit}>
        <label class="field">
          <span>Contraseña actual</span>
          <input
            class="input"
            type="password"
            required
            autocomplete="current-password"
            value={currentPassword}
            onInput={(e) =>
              setCurrentPassword((e.target as HTMLInputElement).value)}
          />
        </label>
        <label class="field">
          <span>Nueva contraseña</span>
          <input
            class="input"
            type="password"
            required
            minLength={8}
            autocomplete="new-password"
            value={newPassword}
            onInput={(e) =>
              setNewPassword((e.target as HTMLInputElement).value)}
          />
        </label>
        <label class="field">
          <span>Repite la nueva contraseña</span>
          <input
            class="input"
            type="password"
            required
            minLength={8}
            autocomplete="new-password"
            value={confirmation}
            onInput={(e) =>
              setConfirmation((e.target as HTMLInputElement).value)}
          />
        </label>
        <button class="btn green" type="submit" disabled={loading}>
          {loading ? "Actualizando…" : "Cambiar contraseña"}
        </button>
      </form>
    </Modal>
  );
}

function LoginModal(
  { onClose, onSwitch }: { onClose: () => void; onSwitch: () => void },
) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: Event) => {
    e.preventDefault();
    setLoading(true);
    try {
      const credentials = JSON.stringify({ email: email.trim(), password });
      const attempt = (url: string) =>
        fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: credentials,
        });
      // One login for everyone: try the member account first and, if the
      // email is not a member, fall back to an administrator account.
      let res = await attempt("/api/auth/login");
      if (res.status === 401) {
        const adminRes = await attempt("/api/admin/login");
        if (adminRes.ok || adminRes.status !== 401) res = adminRes;
      } else if (res.ok) {
        // The same email can be both a member and an administrator. Open the
        // admin session too, so the admin tools are not lost behind the
        // member login. A non-admin simply gets a 401 here, which is ignored.
        await attempt("/api/admin/login").catch(() => undefined);
      }
      if (res.ok) {
        toast("Sesión iniciada.", "success");
        globalThis.location.reload();
      } else {
        const data = await res.json().catch(() => ({}));
        const fallback = res.status >= 500
          ? "Error del servidor. Avisa a un administrador."
          : "No se pudo iniciar sesión.";
        toast(data.error ?? fallback, "error");
      }
    } catch {
      toast("Error de conexión. Inténtalo de nuevo.", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open
      title="Iniciar sesión"
      subtitle="Entra para reservar plaza y registrar tus marcas"
      onClose={onClose}
    >
      <form class="form" onSubmit={submit}>
        <label class="field">
          <span>Email</span>
          <input
            class="input"
            type="email"
            required
            autocomplete="email"
            placeholder="tu@email.com"
            value={email}
            onInput={(e) => setEmail((e.target as HTMLInputElement).value)}
          />
        </label>
        <label class="field">
          <span>Contraseña</span>
          <input
            class="input"
            type="password"
            required
            autocomplete="current-password"
            placeholder="Tu contraseña"
            value={password}
            onInput={(e) => setPassword((e.target as HTMLInputElement).value)}
          />
        </label>
        <button class="btn green" type="submit" disabled={loading}>
          {loading ? "Entrando…" : "Entrar"}
        </button>
        <p class="form-alt">
          ¿Todavía no tienes cuenta?{" "}
          <button type="button" class="linkbtn" onClick={onSwitch}>
            Crear una
          </button>
        </p>
      </form>
    </Modal>
  );
}

/** Round photo slot for the sign-up form: tap to choose or take a photo. The
 * photo is optional and is shrunk in the browser before it is sent. */
function AvatarPicker(
  { name, value, onChange }: {
    name: string;
    value: string;
    onChange: (dataUri: string) => void;
  },
) {
  const [processing, setProcessing] = useState(false);

  const pick = async (e: Event) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast("Selecciona un archivo de imagen.", "error");
      input.value = "";
      return;
    }
    setProcessing(true);
    try {
      onChange(await compressImage(file));
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "No se pudo cargar la foto.",
        "error",
      );
    } finally {
      setProcessing(false);
      input.value = "";
    }
  };

  return (
    <div class="avatar-picker">
      <label class="avatar-slot">
        <span class="pic pic-xl" aria-hidden="true">
          {value
            ? <img src={value} alt="" />
            : <span>{name.trim().charAt(0).toUpperCase() || "+"}</span>}
        </span>
        <span class="avatar-cam" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M4 8h3l1.5-2h7L17 8h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z" />
          </svg>
        </span>
        <input
          type="file"
          accept="image/*"
          disabled={processing}
          onChange={pick}
          aria-label="Elegir foto de perfil"
        />
      </label>
      <div class="avatar-copy">
        <b>Foto de perfil <em>(opcional)</em></b>
        <small>
          {processing
            ? "Procesando imagen…"
            : value
            ? "Así te verá el club en los rankings."
            : "Para que el club te reconozca en los rankings."}
        </small>
        {value && (
          <button
            type="button"
            class="linkbtn"
            onClick={() => onChange("")}
          >
            Quitar foto
          </button>
        )}
      </div>
    </div>
  );
}

function RegisterModal(
  { onClose, onSwitch }: { onClose: () => void; onSwitch: () => void },
) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [level, setLevel] = useState("beginner");
  const [goal, setGoal] = useState("crossfit");
  const [location, setLocation] = useState("Madrid");
  const [bio, setBio] = useState("");
  const [avatar, setAvatar] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: Event) => {
    e.preventDefault();
    if (password.length < 8) {
      toast("La contraseña debe tener al menos 8 caracteres.", "error");
      return;
    }
    if (password !== passwordConfirmation) {
      toast("Las contraseñas no coinciden.", "error");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password,
          level,
          goal,
          location: location.trim(),
          bio: bio.trim() || undefined,
          avatar: avatar || undefined,
        }),
      });
      if (res.ok) {
        toast(
          "¡Cuenta creada! Un admin la aprobará antes de que puedas entrar.",
          "success",
        );
        onClose();
      } else {
        const data = await res.json().catch(() => ({}));
        toast(data.error ?? "No se pudo crear la cuenta.", "error");
      }
    } catch {
      toast("Error de conexión. Inténtalo de nuevo.", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open
      title="Crear cuenta"
      subtitle="Un admin la aprobará antes del primer acceso"
      onClose={onClose}
    >
      <form class="form" onSubmit={submit}>
        <AvatarPicker name={name} value={avatar} onChange={setAvatar} />
        <label class="field">
          <span>Nombre</span>
          <input
            class="input"
            type="text"
            required
            autocomplete="name"
            placeholder="Tu nombre y apellido"
            value={name}
            onInput={(e) => setName((e.target as HTMLInputElement).value)}
          />
        </label>
        <label class="field">
          <span>Email</span>
          <input
            class="input"
            type="email"
            required
            autocomplete="email"
            placeholder="tu@email.com"
            value={email}
            onInput={(e) => setEmail((e.target as HTMLInputElement).value)}
          />
        </label>
        <label class="field">
          <span>Contraseña</span>
          <input
            class="input"
            type="password"
            required
            minLength={8}
            autocomplete="new-password"
            placeholder="Mínimo 8 caracteres"
            value={password}
            onInput={(e) => setPassword((e.target as HTMLInputElement).value)}
          />
        </label>
        <label class="field">
          <span>Repite la contraseña</span>
          <input
            class="input"
            type="password"
            required
            minLength={8}
            autocomplete="new-password"
            placeholder="Repite tu contraseña"
            value={passwordConfirmation}
            onInput={(e) =>
              setPasswordConfirmation((e.target as HTMLInputElement).value)}
          />
        </label>
        <div class="field-row">
          <label class="field">
            <span>Nivel</span>
            <select
              class="input"
              value={level}
              onChange={(e) => setLevel((e.target as HTMLSelectElement).value)}
            >
              <option value="beginner">Principiante</option>
              <option value="intermediate">Intermedio</option>
              <option value="advanced">Avanzado</option>
            </select>
          </label>
          <label class="field">
            <span>Objetivo</span>
            <select
              class="input"
              value={goal}
              onChange={(e) => setGoal((e.target as HTMLSelectElement).value)}
            >
              <option value="crossfit">CrossFit</option>
              <option value="hyrox">HYROX</option>
              <option value="general">Fitness general</option>
            </select>
          </label>
        </div>
        <label class="field">
          <span>Ciudad</span>
          <input
            class="input"
            type="text"
            required
            placeholder="Madrid"
            value={location}
            onInput={(e) => setLocation((e.target as HTMLInputElement).value)}
          />
        </label>
        <label class="field">
          <span>
            Sobre ti <em>(opcional)</em>
          </span>
          <textarea
            class="input"
            placeholder="Desde cuándo entrenas, objetivos, competiciones…"
            value={bio}
            onInput={(e) => setBio((e.target as HTMLTextAreaElement).value)}
          />
        </label>
        <button class="btn green" type="submit" disabled={loading}>
          {loading ? "Creando…" : "Crear cuenta"}
        </button>
        <p class="form-alt">
          ¿Ya tienes cuenta?{" "}
          <button type="button" class="linkbtn" onClick={onSwitch}>
            Iniciar sesión
          </button>
        </p>
      </form>
    </Modal>
  );
}
