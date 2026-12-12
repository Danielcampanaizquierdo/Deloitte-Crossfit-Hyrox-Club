/** @jsx h */
/** @jsxFrag Fragment */
import { Fragment, h } from "preact";
import Countdown from "../components/Countdown.tsx";
import { emit, goToTab, OPEN_BOOKING } from "../lib/bus.ts";

const WHATSAPP_URL =
  "https://chat.whatsapp.com/JzyqCLI5ucjIjseh7M9Tox?s=cl&p=i&iam=2";

interface Props {
  nextEvent:
    | {
      id: string;
      title: string;
      date: string;
      location: string;
      locationUrl?: string;
      image?: string;
    }
    | null;
  memberCount: number;
  eventCount: number;
  prCount: number;
}

export default function Hero(
  { nextEvent, memberCount, eventCount, prCount }: Props,
) {
  /** Moves to the tab that owns the modal, then asks that island to open it. */
  const open = (tab: string, event: string) => {
    goToTab(tab);
    emit(event);
  };

  return (
    <section class="hero">
      <div class="hero-copy">
        <div class="pill">
          <span class="dot" aria-hidden="true"></span> Deloitte CrossFit & HYROX
          Club · Madrid
        </div>
        <h1>
          Train hard.<br />Progress <span>together.</span>
        </h1>
        <p>
          El punto de encuentro del club: próximos entrenos, reservas, perfiles
          de miembros, récords personales, WODs y resultados de competición.
        </p>

        <div class="actions">
          <button
            type="button"
            class="btn green btn-lg"
            onClick={() => open("events", OPEN_BOOKING)}
          >
            Reservar plaza
          </button>
          <a
            class="btn btn-lg btn-whatsapp"
            href={WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.8 14.2c-.2.7-1.4 1.3-2 1.4-.5.1-1.2.1-3.7-.9-3.1-1.3-5.1-4.4-5.2-4.6-.2-.2-1.3-1.7-1.3-3.2s.8-2.3 1.1-2.6c.3-.3.6-.4.8-.4h.6c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.4.6-.4.4c-.1.2-.3.4-.1.7.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.4 2.4 1.5.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.6-.1l2 1c.3.1.5.2.5.3.1.2.1.8-.1 1.4Z" />
            </svg>
            Únete al WhatsApp del club
            <svg
              class="wa-arrow"
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M7 17 17 7M8 7h9v9" />
            </svg>
          </a>
        </div>

        <dl class="hero-stats">
          <div>
            <dt>Atletas</dt>
            <dd>{memberCount}</dd>
          </div>
          <div>
            <dt>Eventos</dt>
            <dd>{eventCount}</dd>
          </div>
          <div>
            <dt>PRs</dt>
            <dd>{prCount}</dd>
          </div>
        </dl>
      </div>

      <aside class="hero-card">
        {/* Only an event's own cover photo is shown; with no photo (or no
            event) the card is just the information. */}
        {nextEvent?.image && (
          <div class="hero-media">
            <img src={nextEvent.image} alt={nextEvent.title} />
          </div>
        )}

        {nextEvent
          ? (
            <Fragment>
              <div class="eyebrow">Próximo evento</div>
              <h2 class="hero-next-title">{nextEvent.title}</h2>
              <div class="hero-next-meta">
                <span>
                  {new Date(nextEvent.date).toLocaleString("es-ES", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
                {nextEvent.location && (
                  nextEvent.locationUrl
                    ? (
                      <a
                        class="map-link"
                        href={nextEvent.locationUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {nextEvent.location}
                      </a>
                    )
                    : <span>{nextEvent.location}</span>
                )}
              </div>
              <div class="hero-countdown-wrap">
                <span class="hero-countdown-label">Empieza en</span>
                <Countdown
                  targetDate={nextEvent.date}
                  className="countdown hero-countdown"
                />
              </div>
            </Fragment>
          )
          : (
            <Fragment>
              <div class="eyebrow">Próximo evento</div>
              <h2 class="hero-next-title">Nada programado</h2>
              <p class="muted" style="margin:0">
                El calendario está vacío ahora mismo. Vuelve pronto.
              </p>
            </Fragment>
          )}
      </aside>
    </section>
  );
}
