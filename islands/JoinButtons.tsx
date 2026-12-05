/** @jsx h */
/** @jsxFrag Fragment */
import { h } from "preact";
import { emit, OPEN_JOIN, OPEN_LOGIN } from "../lib/bus.ts";

/** Extra call-to-action pair for the access screen. The sign-up and log-in
 * forms live in MemberAuth, so these only ask it to open them. */
export default function JoinButtons(
  { label = "Quiero ser atleta Deloitte", compact = false }: {
    label?: string;
    compact?: boolean;
  },
) {
  return (
    <div class="actions gate-actions-inline">
      <button
        type="button"
        class="btn green btn-lg"
        onClick={() => emit(OPEN_JOIN)}
      >
        {label}
      </button>
      {compact
        ? (
          <p class="gate-login-link">
            ¿Ya tienes cuenta?{" "}
            <button
              type="button"
              class="linkbtn"
              onClick={() => emit(OPEN_LOGIN)}
            >
              Iniciar sesión
            </button>
          </p>
        )
        : (
          <button
            type="button"
            class="btn dark btn-lg"
            onClick={() => emit(OPEN_LOGIN)}
          >
            Iniciar sesión
          </button>
        )}
    </div>
  );
}
