/** @jsx h */
/** @jsxFrag Fragment */
import { Fragment, h } from "preact";
import { Handlers, PageProps } from "$fresh/server.ts";
import { Head } from "$fresh/runtime.ts";
import Topbar from "../components/Topbar.tsx";
import Footer from "../components/Footer.tsx";
import Hero from "../islands/Hero.tsx";
import MemberAuth, { type SessionMember } from "../islands/MemberAuth.tsx";
import TabNavigation from "../islands/TabNavigation.tsx";
import JoinButtons from "../islands/JoinButtons.tsx";
import EventsSection, { type EventItem } from "../islands/EventsSection.tsx";
import LeaderboardSection, { type PRItem } from "../islands/LeaderboardSection.tsx";
import WodSection, { type WodItem } from "../islands/WodSection.tsx";
import GallerySection from "../islands/GallerySection.tsx";
import MediaLinks from "../islands/MediaLinks.tsx";
import MembersSection, { type MemberItem } from "../islands/MembersSection.tsx";
import AdminSection, {
  type PendingEvent,
  type PendingMember,
  type PendingPR,
  type PendingResult,
  type PendingScore,
} from "../islands/AdminSection.tsx";
import { eventService } from "../services/eventService.ts";
import { memberService } from "../services/memberService.ts";
import { prService } from "../services/prService.ts";
import { resultService } from "../services/resultService.ts";
import { wodService } from "../services/wodService.ts";
import { formatCalendarDate, formatSeconds } from "../lib/movements.ts";
import { WOD_SCORE_LABELS } from "../types/Wod.ts";
import { State } from "../types/State.ts";

interface ResultData {
  id: string;
  name: string;
  date: string;
  description: string;
  photoUrl?: string;
}

interface PageData {
  /** True when nobody is logged in: only the access screen is rendered. */
  locked?: boolean;
  isAdmin: boolean;
  /** The logged-in member, already stripped of credentials. */
  sessionMember: SessionMember | null;
  /** The logged-in member has uploaded a profile photo. */
  sessionHasPhoto: boolean;
  events: EventItem[];
  prs: PRItem[];
  wods: WodItem[];
  results: ResultData[];
  members: MemberItem[];
  nextEvent: { id: string; title: string; date: string; location: string } | null;
  pendingMembers: PendingMember[];
  pendingPRs: PendingPR[];
  pendingEvents: PendingEvent[];
  pendingResults: PendingResult[];
  pendingScores: PendingScore[];
}

const RIBBON_TERMS = [
  "HYROX",
  "CrossFit",
  "Wall Balls",
  "SkiErg",
  "Sled Push",
  "Burpee Broad Jumps",
  "Rowing",
  "Farmers Carry",
];

const toStr = (d: unknown) => d instanceof Date ? d.toISOString() : String(d);

export const handler: Handlers<PageData, State> = {
  async GET(_req, ctx) {
    // Login wall: anonymous visitors get no club data at all, so nothing
    // private is serialized into the page.
    if (!ctx.state.member && !ctx.state.isAdmin) {
      return ctx.render({
        locked: true,
        isAdmin: false,
        sessionMember: null,
        sessionHasPhoto: false,
        events: [],
        prs: [],
        wods: [],
        results: [],
        members: [],
        nextEvent: null,
        pendingMembers: [],
        pendingPRs: [],
        pendingEvents: [],
        pendingResults: [],
        pendingScores: [],
      });
    }
    // Public visitors only load approved data. Besides doing less work, this
    // keeps moderation records (including member emails) out of Fresh's
    // serialized island props altogether.
    const [allMembers, allPRs, allEvents, allResults, board] = await Promise.all([
      ctx.state.isAdmin ? memberService.getAll() : memberService.getApproved(),
      ctx.state.isAdmin ? prService.getAll() : prService.getApproved(),
      ctx.state.isAdmin ? eventService.getAll() : eventService.getApproved(),
      ctx.state.isAdmin ? resultService.getAll() : resultService.getApproved(),
      wodService.getBoard(),
    ]);

    const pendingScoresRaw = ctx.state.isAdmin
      ? await wodService.getPendingScores()
      : [];

    // Members who have a profile photo; rankings load it from
    // /api/members/:id/avatar only for these ids.
    const withPhoto = new Set(
      allMembers.filter((m) => m.avatar && m.approved).map((m) => m.id),
    );

    const events: EventItem[] = allEvents
      .filter((e) => e.approved)
      .map((e) => ({
        id: e.id,
        title: e.title,
        date: toStr(e.date),
        location: e.location,
        description: e.description,
        attendees: e.attendees,
        capacity: e.capacity,
        type: e.type,
        locationUrl: e.locationUrl,
        image: e.image,
      }));

    const prs: PRItem[] = allPRs
      .filter((p) => p.approved)
      .map((p) => ({
        id: p.id,
        athleteId: p.memberId || p.memberName.trim().toLowerCase(),
        avatarId: p.memberId && withPhoto.has(p.memberId)
          ? p.memberId
          : undefined,
        memberName: p.memberName,
        movement: p.movement,
        weight: p.weight,
        metric: p.metric,
        date: toStr(p.date),
      }));

    const wods: WodItem[] = board.map((w) => ({
      id: w.id,
      name: w.name,
      date: toStr(w.date),
      format: w.format,
      description: w.description,
      timeCapMinutes: w.timeCapMinutes,
      scoreType: w.scoreType,
      scores: w.scores.map((s) => ({
        id: s.id,
        athleteId: s.memberId,
        avatarId: s.memberId && withPhoto.has(s.memberId)
          ? s.memberId
          : undefined,
        memberName: s.memberName,
        value: s.value,
        scaled: s.scaled,
      })),
    }));

    const results: ResultData[] = allResults
      .filter((r) => r.approved)
      .map((r) => ({
        id: r.id,
        name: r.name,
        date: toStr(r.date),
        description: r.description,
        photoUrl: r.photoUrl,
      }))
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    const members: MemberItem[] = allMembers
      .filter((m) => m.approved)
      .map((m) => ({
        id: m.id,
        name: m.name,
        level: m.level,
        goal: m.goal,
        location: m.location,
        bio: m.bio,
        avatar: m.avatar,
      }));

    const now = Date.now();
    const upcoming = events
      .filter((e) => new Date(e.date).getTime() >= now)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    const nextEvent = upcoming[0]
      ? {
        id: upcoming[0].id,
        title: upcoming[0].title,
        date: upcoming[0].date,
        location: upcoming[0].location,
        locationUrl: upcoming[0].locationUrl,
        image: upcoming[0].image,
      }
      : null;

    // Pending WOD scores carry only a wodId, so resolve each one's name and
    // render its value in that WOD's own unit for the moderation queue.
    const wodsById = new Map(
      (ctx.state.isAdmin ? await wodService.getAll() : board).map((w) => [
        w.id,
        w,
      ]),
    );
    const pendingScores: PendingScore[] = pendingScoresRaw.map((s) => {
      const wod = wodsById.get(s.wodId);
      const type = wod?.scoreType ?? "reps";
      return {
        id: s.id,
        memberName: s.memberName,
        wodName: wod?.name ?? "WOD eliminado",
        display: type === "time"
          ? formatSeconds(s.value)
          : `${s.value} ${WOD_SCORE_LABELS[type].toLowerCase()}`,
        scaled: s.scaled,
      };
    });

    return ctx.render({
      isAdmin: ctx.state.isAdmin,
      // Only the three fields the UI needs; never the whole member record,
      // which carries the password hash.
      sessionMember: ctx.state.member
        ? {
          id: ctx.state.member.id,
          name: ctx.state.member.name,
          email: ctx.state.member.email,
        }
        : null,
      sessionHasPhoto: !!ctx.state.member?.avatar,
      events,
      prs,
      wods,
      results,
      members,
      nextEvent,
      pendingMembers: ctx.state.isAdmin
        ? allMembers
        .filter((m) => !m.approved)
        .map((m) => ({
          id: m.id,
          name: m.name,
          email: m.email,
          level: m.level,
          goal: m.goal,
        }))
        : [],
      pendingPRs: ctx.state.isAdmin
        ? allPRs
        .filter((p) => !p.approved)
        .map((p) => ({
          id: p.id,
          memberName: p.memberName,
          movement: p.movement,
          weight: p.weight,
          metric: p.metric,
        }))
        : [],
      pendingEvents: ctx.state.isAdmin
        ? allEvents
        .filter((e) => !e.approved)
        .map((e) => ({ id: e.id, title: e.title, date: toStr(e.date) }))
        : [],
      pendingResults: ctx.state.isAdmin
        ? allResults
        .filter((r) => !r.approved)
        .map((r) => ({ id: r.id, name: r.name, date: toStr(r.date) }))
        : [],
      pendingScores,
    });
  },
};

export default function Home({ data }: PageProps<PageData>) {
  if (data.locked) return <LockedPage />;

  const {
    isAdmin,
    sessionMember,
    sessionHasPhoto,
    events,
    prs,
    wods,
    results,
    members,
    nextEvent,
    pendingMembers,
    pendingPRs,
    pendingEvents,
    pendingResults,
    pendingScores,
  } = data;

  const pendingCount = isAdmin
    ? pendingMembers.length + pendingPRs.length + pendingEvents.length +
      pendingResults.length + pendingScores.length
    : 0;

  const title = "Deloitte CrossFit & HYROX Club · Madrid";
  const description =
    "El hub del club: reserva entrenos, consulta el WOD del día, registra tus PRs y sigue los resultados de competición.";

  return (
    <Fragment>
      <Head>
        <title>{title}</title>
        <meta name="description" content={description} />
        <meta property="og:type" content="website" />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:image" content="/images/escudo.png" />
        <meta name="twitter:card" content="summary" />
        <link
          rel="preload"
          href="/fonts/SairaCondensed-ExtraBold.woff2"
          as="font"
          type="font/woff2"
          crossorigin="anonymous"
        />
        <link rel="stylesheet" href="/styles.css" />
        <script src="/vendor/gsap.min.js" defer></script>
        <script src="/vendor/ScrollTrigger.min.js" defer></script>
        <script src="/vendor/lenis.min.js" defer></script>
        <script src="/motion.js" defer></script>
      </Head>

      <a class="skip-link" href="#home">Saltar al contenido</a>

      <div class="wrap">
        <Topbar />
        <TabNavigation
          pendingCount={pendingCount}
          isAdmin={isAdmin}
          wodIds={wods.map((w) => w.id)}
        />
        <section id="home" class="content active">
          <Hero
            nextEvent={nextEvent}
            memberCount={members.length}
            eventCount={events.length}
            prCount={prs.length}
          />
          <div class="ribbon" aria-hidden="true">
            <div class="ribbon-track">
              {[0, 1].map((k) => (
                <Fragment key={k}>
                  {RIBBON_TERMS.map((t) => (
                    <span key={`${k}-${t}`}>
                      {t}
                      <i />
                    </span>
                  ))}
                </Fragment>
              ))}
            </div>
          </div>
        </section>

        <section id="events" class="content">
          <EventsSection
            events={events}
            isAdmin={isAdmin}
            member={sessionMember}
          />
        </section>

        <section id="wod" class="content">
          <WodSection wods={wods} isAdmin={isAdmin} member={sessionMember} />
        </section>

        <section id="leaderboard" class="content">
          <LeaderboardSection prs={prs} member={sessionMember} />
        </section>

        <section id="results" class="content">
          <div class="section-head">
            <div>
              <span class="kicker">Competición</span>
              <h2>Nuestras batallas</h2>
              <p class="section-sub">
                {results.length === 0
                  ? "Sin competiciones publicadas"
                  : `${results.length} ${
                    results.length === 1 ? "competición" : "competiciones"
                  }`}
              </p>
            </div>
          </div>

          {results.length === 0 && (
            <div class="empty-state">
              <div class="empty-icon" aria-hidden="true">🏆</div>
              <h3>Todavía no hay resultados</h3>
              <p class="muted">
                Cuando el club compita, las crónicas aparecerán aquí.
              </p>
            </div>
          )}

          <div class="grid cards3">
            {results.map((r) => (
              <article key={r.id} class="card result-card">
                {r.photoUrl && (
                  <img
                    class="result-photo"
                    src={r.photoUrl}
                    alt={r.name}
                    loading="lazy"
                  />
                )}
                <div class="card-body">
                  <div class="eyebrow">
                    {formatCalendarDate(r.date, {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })}
                  </div>
                  <h3>{r.name}</h3>
                  <p class="muted">{r.description}</p>
                  <MediaLinks type="result" id={r.id} label={r.name} />
                </div>
              </article>
            ))}
          </div>
        </section>

        <section id="gallery" class="content">
          <GallerySection
            isAdmin={isAdmin}
            member={sessionMember
              ? { id: sessionMember.id, name: sessionMember.name }
              : null}
          />
        </section>

        <section id="settings" class="content">
          <div class="section-head">
            <div>
              <span class="kicker">Tu cuenta</span>
              <h2>Ajustes</h2>
              <p class="section-sub">
                Tu perfil, tu contraseña y la sesión en este dispositivo.
              </p>
            </div>
          </div>
          <MemberAuth
            member={sessionMember}
            isAdmin={isAdmin}
            hasPhoto={sessionHasPhoto}
            panel
          />
        </section>

        <section id="members" class="content">
          <MembersSection
            members={members}
            prs={prs}
            pendingCount={pendingMembers.length}
            sessionMember={sessionMember}
            isAdmin={isAdmin}
          />
        </section>

        <section id="admin" class="content">
          <AdminSection
            isAdmin={isAdmin}
            members={pendingMembers}
            prs={pendingPRs}
            events={pendingEvents}
            results={pendingResults}
            scores={pendingScores}
          />
        </section>

        <Footer />
      </div>
    </Fragment>
  );
}

const GATE_PERKS: { icon: string; title: string; text: string }[] = [
  {
    icon: "M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2.5 2M9.5 2h5",
    title: "WOD del día",
    text: "Qué toca hoy en el pizarrón y tu score frente al club.",
  },
  {
    icon:
      "M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM16 2v4M8 2v4M3 10h18",
    title: "Eventos y reservas",
    text: "Apúntate a los entrenos y mira quién va contigo.",
  },
  {
    icon:
      "M6 4h12v5a6 6 0 0 1-12 0V4zM6 6H3v1a3 3 0 0 0 3 3M18 6h3v1a3 3 0 0 1-3 3M12 15v4M8 21h8",
    title: "PRs y rankings",
    text: "Tus marcas comparadas con las del club, con podio.",
  },
  {
    icon:
      "M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM8.5 11a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM21 16l-5-5-8 8",
    title: "Resultados y fotos",
    text: "Competiciones, crónicas y la galería del club.",
  },
];

const GATE_STEPS: { title: string; text: string }[] = [
  {
    title: "Crea tu cuenta",
    text: "Nombre, email y, si quieres, una foto para los rankings.",
  },
  {
    title: "Un admin la aprueba",
    text: "El club es solo para miembros, así que alguien la revisa.",
  },
  {
    title: "Reserva y entrena",
    text: "Entras, te apuntas a la próxima sesión y empiezas a sumar marcas.",
  },
];

function LockedPage() {
  return (
    <Fragment>
      <Head>
        <title>Deloitte CrossFit & HYROX Club · Madrid</title>
        <meta name="robots" content="noindex" />
        <link rel="stylesheet" href="/styles.css" />
        <script src="/vendor/gsap.min.js" defer></script>
        <script src="/vendor/ScrollTrigger.min.js" defer></script>
        <script src="/vendor/lenis.min.js" defer></script>
        <script src="/motion.js" defer></script>
      </Head>
      <div class="wrap is-gate">
        <Topbar />
        <main id="main" class="gate">
          <section class="hero gate-hero">
            <div class="hero-copy">
              <h1>
                Train hard.<br />Progress <span>together.</span>
              </h1>
              <p>
                El punto de encuentro del club: próximos entrenos, reservas,
                perfiles de miembros, récords personales, WODs y resultados de
                competición.
              </p>
              <MemberAuth member={null} gate />
            </div>

            <div class="hero-card gate-card" aria-hidden="true">
              <div class="gate-crest">
                <span class="gate-glow" />
                <img
                  src="/images/escudo-440.webp"
                  alt=""
                  width="440"
                  height="506"
                />
              </div>
            </div>
          </section>

          <div class="ribbon" aria-hidden="true">
            <div class="ribbon-track">
              {[0, 1].map((k) => (
                <Fragment key={k}>
                  {RIBBON_TERMS.map((t) => (
                    <span key={`${k}-${t}`}>
                      {t}
                      <i />
                    </span>
                  ))}
                </Fragment>
              ))}
            </div>
          </div>

          <section class="gate-block" aria-labelledby="gate-inside">
            <p class="kicker gate-reveal">Dentro del club</p>
            <h2 id="gate-inside" class="gate-h2 gate-reveal">
              Todo lo que pasa en el box, en un solo sitio
            </h2>
            <ul class="gate-perks">
              {GATE_PERKS.map((p) => (
                <li key={p.title} class="gate-perk gate-reveal">
                  <span class="gate-perk-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24">
                      <path d={p.icon} />
                    </svg>
                  </span>
                  <b>{p.title}</b>
                  <span>{p.text}</span>
                </li>
              ))}
            </ul>
          </section>

          <section class="gate-block" aria-labelledby="gate-how">
            <p class="kicker gate-reveal">Cómo entrar</p>
            <h2 id="gate-how" class="gate-h2 gate-reveal">
              Tres pasos y estás dentro
            </h2>
            <ol class="gate-steps">
              {GATE_STEPS.map((st, i) => (
                <li key={st.title} class="gate-step gate-reveal">
                  <span class="gate-step-num" aria-hidden="true">{i + 1}</span>
                  <div>
                    <b>{st.title}</b>
                    <span>{st.text}</span>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section class="gate-final gate-reveal">
            <h2 class="gate-h2">Te esperamos en el próximo entreno</h2>
            <JoinButtons compact />
          </section>
        </main>
        <Footer locked />
      </div>
    </Fragment>
  );
}
