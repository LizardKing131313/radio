/* eslint-disable jsx-a11y/no-static-element-interactions, jsx-a11y/no-noninteractive-element-interactions */
import {
  defaultApiBase,
  type MetricsResponse,
  type Offer,
  type QueueEntry,
  RadioApiClient,
  type Track,
  type TracksResponse
} from "@radio/api";
import { formatDuration, trackTitle, youtubeStatus } from "@radio/ui";
import { type ComponentChildren, render } from "preact";
import { useCallback, useEffect, useState } from "preact/hooks";

import "../../shared/styles.css";
import { performTrackAction, skipCurrent, type TrackAction } from "./actions";
import { runtimeSummary } from "./runtime";

const api = new RadioApiClient({ baseUrl: defaultApiBase() });

function App() {
  const [authenticated, setAuthenticated] = useState(false);
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("downloaded");
  const [metrics, setMetrics] = useState<MetricsResponse | null>(null);
  const [tracks, setTracks] = useState<TracksResponse>({ items: [], stats: {} });
  const [offers, setOffers] = useState<Offer[]>([]);
  const [queueDraft, setQueueDraft] = useState<QueueEntry[] | null>(null);
  const [activePanel, setActivePanel] = useState("catalog");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const playingEntry = metrics?.queue?.visible?.find(
    (entry) => entry.queue_item.status === "playing"
  );
  const currentTitle = playingEntry
    ? trackTitle(playingEntry.track)
    : (metrics?.current?.source?.line ?? "нет данных");
  const queueEntries = queueDraft ?? metrics?.queue?.visible ?? [];
  const panels = [
    { key: "catalog", label: "Каталог" },
    { key: "queue", label: "Очередь" },
    { key: "history", label: "История" },
    { key: "offers", label: "Предложения" }
  ] as const;
  const statsSummary = Object.entries(tracks.stats)
    .map(([key, value]) => `${key}: ${String(value)}`)
    .join(", ");

  async function login() {
    setError(null);
    try {
      await api.login(username, password);
      setPassword("");
      setAuthenticated(true);
      await loadAll();
    } catch {
      setError("Неверное имя пользователя или пароль");
    }
  }

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [nextMetrics, nextTracks, nextOffers] = await Promise.all([
        api.metrics(),
        api.tracks({ q: query, status }),
        api.offers("new")
      ]);
      setMetrics(nextMetrics);
      setQueueDraft(nextMetrics.queue?.visible ?? []);
      setTracks(nextTracks);
      setOffers(nextOffers.items);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }, [query, status]);

  const run = useCallback(
    async (messageTask: () => Promise<string>) => {
      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        const message = await messageTask();
        setNotice(message);
        await loadAll();
      } catch (caught) {
        setError(errorMessage(caught));
      } finally {
        setBusy(false);
      }
    },
    [loadAll]
  );

  useEffect(() => {
    void api
      .session()
      .then(() => setAuthenticated(true))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (authenticated) void loadAll();
  }, [authenticated, loadAll]);

  useEffect(() => {
    if (!authenticated) return undefined;
    const timer = window.setInterval(() => void loadAll(), 15_000);
    return () => window.clearInterval(timer);
  }, [authenticated, loadAll]);

  if (!authenticated) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#102225] px-4 text-[#f5efe0]">
        <form
          className="grid w-full max-w-md gap-4 rounded-[1.75rem] bg-[#e9c46a] p-6 text-[#102225] shadow-xl"
          onSubmit={(event) => {
            event.preventDefault();
            void login();
          }}
        >
          <p className="text-xs font-black tracking-[0.35em] uppercase">radio control</p>
          <h1 className="text-4xl font-black tracking-[-0.07em]">Вход в админку</h1>
          <input
            value={username}
            onInput={(event) => setUsername(event.currentTarget.value)}
            placeholder="Имя пользователя"
            autoComplete="username"
            className="rounded-2xl border-2 border-[#102225] bg-white px-4 py-3"
          />
          <input
            type="password"
            value={password}
            onInput={(event) => setPassword(event.currentTarget.value)}
            placeholder="Пароль"
            autoComplete="current-password"
            className="rounded-2xl border-2 border-[#102225] bg-white px-4 py-3"
          />
          <button
            type="submit"
            className="rounded-2xl bg-[#102225] px-5 py-3 font-black text-[#f5efe0]"
          >
            Войти
          </button>
          {error ? <Message tone="error" text={error} /> : null}
        </form>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#102225] text-[#f5efe0]">
      <section className="mx-auto max-w-[1600px] px-4 py-5 sm:px-6 lg:px-8">
        <header className="grid gap-5 rounded-[1.75rem] bg-[#e9c46a] p-5 text-[#102225] shadow-xl lg:grid-cols-[1fr_auto] lg:items-center">
          <div>
            <p className="text-xs font-black tracking-[0.35em] uppercase">radio control</p>
            <p className="mt-3 text-xs font-black tracking-[0.25em] uppercase">On Air:</p>
            <h1 className="mt-1 max-w-4xl text-3xl font-black tracking-[-0.07em] sm:text-5xl">
              {currentTitle}
            </h1>
          </div>
          <div className="flex items-center gap-3 lg:justify-end">
            <IconButton
              label="Обновить"
              disabled={busy}
              onClick={() => void loadAll()}
              icon={<RefreshIcon />}
            />
            <IconButton
              label="Пропустить текущий трек"
              disabled={busy}
              onClick={() => void run(() => skipCurrent(api))}
              icon={<SkipIcon />}
              danger
            />
            <IconButton
              label="Выйти"
              onClick={() => void api.logout().then(() => setAuthenticated(false))}
              icon={<LogoutIcon />}
            />
            <IconButton
              label="Открыть логи"
              onClick={() => window.open("/logs/", "_blank", "noopener,noreferrer")}
              icon={<LogsIcon />}
            />
          </div>
        </header>

        <section className="mt-5 grid gap-4 lg:grid-cols-4">
          <Stat title="Очередь" value={String(metrics?.queue?.visible?.length ?? 0)} />
          <Stat title="История" value={String(metrics?.queue?.history?.length ?? 0)} />
          <Stat title="YouTube" value={youtubeStatus(metrics?.youtube_api)} />
          <Stat title="Треки" value={statsSummary === "" ? "нет данных" : statsSummary} />
        </section>

        <RuntimePanel metrics={metrics} />

        {error ? <Message tone="error" text={error} /> : null}
        {notice ? <Message tone="notice" text={notice} /> : null}

        <section className="mt-6 flex min-h-0 flex-col gap-4">
          <div className="grid gap-3 md:grid-cols-[1fr_180px_auto]">
            <input
              value={query}
              onInput={(event) => setQuery(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") void loadAll();
              }}
              placeholder="Поиск по названию, каналу, youtube id"
              className="rounded-2xl border border-white/20 bg-white/10 px-4 py-3"
            />
            <select
              value={status}
              onChange={(event) => setStatus(event.currentTarget.value)}
              className="rounded-2xl border border-white/20 bg-[#173135] px-4 py-3"
            >
              <option value="downloaded">Скачанные</option>
              <option value="active">Активные</option>
              <option value="missing">Без аудио</option>
              <option value="failed">Ошибки</option>
              <option value="inactive">Отключенные</option>
              <option value="deleted">Бан</option>
              <option value="all">Все</option>
            </select>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="rounded-2xl bg-[#e9c46a] px-5 py-3 font-black text-[#102225]"
            >
              Найти
            </button>
          </div>
          <nav className="grid grid-cols-4 gap-2 xl:hidden" aria-label="Разделы админки">
            {panels.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                aria-current={activePanel === key ? "page" : undefined}
                onClick={() => setActivePanel(key)}
                className={`rounded-xl px-2 py-3 text-xs font-black ${activePanel === key ? "bg-[#e9c46a] text-[#102225]" : "bg-white/10 text-[#f5efe0]"}`}
              >
                {label}
              </button>
            ))}
          </nav>
          <div className="grid min-h-0 gap-4 xl:grid-cols-4">
            <div className={activePanel === "catalog" ? "block" : "hidden xl:block"}>
              <Panel title="Каталог">
                <TrackList
                  tracks={tracks.items}
                  busy={busy}
                  onAction={(action, trackId) => {
                    void run(() => performTrackAction(api, action, trackId));
                  }}
                />
              </Panel>
            </div>
            <div className={activePanel === "queue" ? "block" : "hidden xl:block"}>
              <Panel title="Очередь">
                <QueueList
                  entries={queueEntries}
                  empty="Очередь пуста"
                  onDropTrack={(trackId) =>
                    void run(async () => {
                      await api.enqueue({ track_id: trackId });
                      return "Трек добавлен в конец очереди";
                    })
                  }
                  onReorder={(nextEntries) => {
                    void (async () => {
                      const previous = queueEntries;
                      setQueueDraft(nextEntries);
                      try {
                        await api.reorderQueue(
                          nextEntries
                            .filter((entry) => entry.queue_item.status === "pending")
                            .map((entry) => entry.queue_item.id)
                        );
                        setNotice("Порядок очереди изменён");
                        await loadAll();
                      } catch (caught) {
                        setQueueDraft(previous);
                        setError(errorMessage(caught));
                      }
                    })();
                  }}
                />
              </Panel>
            </div>
            <div className={activePanel === "history" ? "block" : "hidden xl:block"}>
              <Panel title="История">
                <QueueList entries={metrics?.queue?.history ?? []} empty="История пуста" history />
              </Panel>
            </div>
            <div className={activePanel === "offers" ? "block" : "hidden xl:block"}>
              <Panel title="Предложения">
                <OfferList offers={offers} />
              </Panel>
            </div>
          </div>
        </section>
      </section>
    </main>
  );
}

function RuntimePanel({ metrics }: { metrics: MetricsResponse | null }) {
  const summary = runtimeSummary(metrics);
  return (
    <section className="mt-5 rounded-[1.75rem] border border-[#2a9d8f]/40 bg-[#0e342f] p-5 shadow-xl">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-2xl font-black tracking-[-0.05em]">Состояние сервиса</h2>
        <p className="text-xs font-black tracking-[0.2em] text-[#bff1e8] uppercase">
          обновление каждые 15 сек
        </p>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <RuntimeStat title="HLS" value={summary.hls} />
        <RuntimeStat title="Nowplaying" value={summary.nowplaying} />
        <RuntimeStat title="Queue failed" value={summary.queueFailed} />
        <RuntimeStat title="Tracks failed" value={summary.tracksFailed} />
        <RuntimeStat title="YouTube API" value={summary.youtube} />
      </div>
    </section>
  );
}

function RuntimeStat({ title, value }: { title: string; value: string }) {
  return (
    <article className="rounded-2xl bg-[#102225] p-3">
      <p className="text-xs font-black tracking-[0.18em] text-[#e9c46a] uppercase">{title}</p>
      <p className="mt-2 font-black">{value}</p>
    </article>
  );
}

function Stat({ title, value }: { title: string; value: string }) {
  return (
    <article className="rounded-[1.5rem] border border-white/10 bg-white/10 p-4">
      <p className="text-xs font-black tracking-[0.25em] text-[#e9c46a] uppercase">{title}</p>
      <p className="mt-2 text-lg font-black">{value}</p>
    </article>
  );
}

function Panel({ title, children }: { title: string; children: ComponentChildren }) {
  return (
    <section className="flex min-h-[20rem] min-w-0 flex-col rounded-[1.75rem] border border-white/10 bg-[#163034] p-4 shadow-xl xl:h-[calc(100vh-38rem)]">
      <h2 className="mb-4 text-2xl font-black tracking-[-0.05em]">{title}</h2>
      <div className="min-h-0 flex-1 overflow-y-auto pr-1">{children}</div>
    </section>
  );
}

function TrackList({
  tracks,
  busy,
  onAction
}: {
  tracks: Track[];
  busy: boolean;
  onAction: (action: TrackAction, trackId: number) => void;
}) {
  if (tracks.length === 0) {
    return (
      <p className="rounded-2xl bg-white/10 p-5 text-[#d8caa9]">Нет треков по этому фильтру</p>
    );
  }
  return (
    <div className="grid gap-3">
      {tracks.map((track) => (
        <article
          key={track.id}
          draggable
          onDragStart={(event) => {
            event.dataTransfer?.setData("application/x-radio-track", String(track.id));
            if (event.dataTransfer) event.dataTransfer.effectAllowed = "copy";
          }}
          className="grid gap-3 rounded-2xl bg-[#0d2023] p-4 lg:grid-cols-[1fr_auto]"
        >
          <div>
            <p className="text-lg font-black">{trackTitle(track)}</p>
            <p className="mt-1 text-sm text-[#d8caa9]">
              {track.channel ?? "канал неизвестен"} · {formatDuration(track.duration_sec)}
            </p>
            <p className="mt-1 text-xs tracking-[0.2em] text-[#e9c46a] uppercase">
              {track.cache_state ?? "none"} · fails {String(track.fail_count ?? 0)} · #
              {String(track.id)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            <Action
              disabled={busy}
              onClick={() => onAction("enqueue", track.id)}
              label="В очередь"
            />
            <Action
              disabled={busy}
              onClick={() => onAction("play-now", track.id)}
              label="Играть сейчас"
              primary
            />
            <Action
              disabled={busy}
              onClick={() => onAction("retry", track.id)}
              label="Перекачать аудио"
            />
            {track.deleted_at ? (
              <Action
                disabled={busy}
                onClick={() => onAction("restore", track.id)}
                label="Вернуть из бана"
              />
            ) : (
              <Action
                disabled={busy}
                onClick={() => onAction("ban", track.id)}
                label="В бан"
                danger
              />
            )}
          </div>
        </article>
      ))}
    </div>
  );
}

function Action({
  label,
  disabled,
  onClick,
  primary,
  danger
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  primary?: boolean;
  danger?: boolean;
}) {
  const color = danger
    ? "bg-[#e76f51] text-[#230c06]"
    : primary
      ? "bg-[#e9c46a] text-[#102225]"
      : "bg-white/10 text-[#f5efe0]";
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`rounded-xl px-3 py-2 text-sm font-black ${color} disabled:opacity-60`}
    >
      <ActionIcon label={label} />
    </button>
  );
}

function QueueList({
  entries,
  empty,
  history = false,
  onDropTrack,
  onReorder
}: {
  entries: QueueEntry[];
  empty: string;
  history?: boolean;
  onDropTrack?: (trackId: number) => void;
  onReorder?: (entries: QueueEntry[]) => void;
}) {
  const [draggedQueueId, setDraggedQueueId] = useState<number | null>(null);
  const pendingEntries = entries.filter((entry) => entry.queue_item.status === "pending");
  const reorderable = Boolean(onReorder) && !history;

  if (entries.length === 0) {
    return (
      <div
        className="rounded-2xl bg-white/10 p-5 text-[#d8caa9]"
        onDragOver={(event) => {
          if (onDropTrack) event.preventDefault();
        }}
        onDrop={(event) => {
          const trackId = Number(event.dataTransfer?.getData("application/x-radio-track"));
          if (onDropTrack && Number.isInteger(trackId) && trackId > 0) onDropTrack(trackId);
        }}
      >
        {empty}
      </div>
    );
  }
  return (
    <div
      className="grid gap-3"
      onDragOver={(event) => {
        if (onDropTrack) event.preventDefault();
      }}
      onDrop={(event) => {
        const trackId = Number(event.dataTransfer?.getData("application/x-radio-track"));
        if (onDropTrack && Number.isInteger(trackId) && trackId > 0) onDropTrack(trackId);
      }}
    >
      {entries.map((entry) => {
        const isPending = entry.queue_item.status === "pending";
        return (
          <article
            key={entry.queue_item.id}
            draggable={reorderable && isPending}
            onDragStart={(event) => {
              setDraggedQueueId(entry.queue_item.id);
              event.dataTransfer?.setData("application/x-radio-queue", String(entry.queue_item.id));
              if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
            }}
            onDragEnd={() => setDraggedQueueId(null)}
            onDragOver={(event) => {
              if (reorderable && isPending) event.preventDefault();
            }}
            onDrop={(event) => {
              event.stopPropagation();
              const queueId = Number(event.dataTransfer?.getData("application/x-radio-queue"));
              if (!reorderable || !isPending || !Number.isInteger(queueId)) return;
              const from = pendingEntries.findIndex((item) => item.queue_item.id === queueId);
              const to = pendingEntries.findIndex(
                (item) => item.queue_item.id === entry.queue_item.id
              );
              if (from < 0 || to < 0 || from === to) return;
              const nextPending = [...pendingEntries];
              const [moved] = nextPending.splice(from, 1);
              if (moved === undefined) return;
              nextPending.splice(to, 0, moved);
              let pendingIndex = 0;
              onReorder?.(
                entries.map((item) =>
                  item.queue_item.status === "pending"
                    ? (nextPending[pendingIndex++] ?? item)
                    : item
                )
              );
              setDraggedQueueId(null);
            }}
            className={`rounded-2xl bg-[#0d2023] p-4 ${draggedQueueId === entry.queue_item.id ? "opacity-40" : ""}`}
          >
            <TrackCard track={entry.track} meta={entry.queue_item.status ?? "?"} />
            {entry.queue_item.error_detail ? (
              <p className="mt-2 text-xs text-[#ffb4a2]">{entry.queue_item.error_detail}</p>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}

function TrackCard({ track, meta }: { track: Track; meta: string }) {
  return (
    <>
      <p className="font-black">{trackTitle(track)}</p>
      <p className="mt-1 text-sm text-[#d8caa9]">
        {track.channel ?? "канал неизвестен"} · {formatDuration(track.duration_sec)}
      </p>
      <p className="mt-1 text-xs tracking-[0.15em] text-[#e9c46a] uppercase">{meta}</p>
    </>
  );
}

function OfferList({ offers }: { offers: Offer[] }) {
  if (offers.length === 0) {
    return <p className="rounded-2xl bg-white/10 p-5 text-[#d8caa9]">Новых предложений нет</p>;
  }
  return (
    <div className="grid gap-3">
      {offers.map((offer) => (
        <article key={offer.id} className="rounded-2xl bg-[#0d2023] p-4">
          <p className="font-black break-all">{offer.youtube_url}</p>
          <p className="mt-1 text-sm text-[#d8caa9]">
            {offer.submitted_by ?? "аноним"} · {offer.note ?? "без заметки"}
          </p>
        </article>
      ))}
    </div>
  );
}

function IconButton({
  label,
  icon,
  onClick,
  disabled = false,
  danger = false
}: {
  label: string;
  icon: ComponentChildren;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`grid size-14 place-items-center rounded-2xl ${danger ? "bg-[#e76f51] text-[#220b05]" : "bg-[#102225] text-[#f5efe0]"} disabled:opacity-60`}
    >
      {icon}
    </button>
  );
}

function ActionIcon({ label }: { label: string }) {
  const icon = label.includes("очеред") ? (
    <QueueIcon />
  ) : label.includes("Играть") ? (
    <PlayIcon />
  ) : label.includes("Перекачать") ? (
    <DownloadIcon />
  ) : label.includes("бан") || label.includes("Бан") ? (
    <BanIcon />
  ) : (
    <RestoreIcon />
  );
  return (
    <span title={label} aria-label={label} className="grid size-5 place-items-center">
      {icon}
    </span>
  );
}

function RefreshIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-7 fill-none stroke-current stroke-2"
    >
      <path d="M20 11a8 8 0 0 0-14.7-4L3 10m0 0V4m0 6h6M4 13a8 8 0 0 0 14.7 4L21 14m0 0v6m0-6h-6" />
    </svg>
  );
}

function SkipIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-7 fill-current">
      <path d="M5 5v14l9-7-9-7Zm10 0h4v14h-4V5Z" />
    </svg>
  );
}

function LogoutIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-7 fill-none stroke-current stroke-2"
    >
      <path d="M10 5H5v14h5m5-4 4-3-4-3m4 3H9" />
    </svg>
  );
}

function LogsIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-7 fill-none stroke-current stroke-2"
    >
      <path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h5" />
    </svg>
  );
}

function QueueIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-5 fill-none stroke-current stroke-2"
    >
      <path d="M4 6h16M4 12h10M4 18h7" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 fill-current">
      <path d="m8 5 11 7-11 7V5Z" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-5 fill-none stroke-current stroke-2"
    >
      <path d="M12 4v11m0 0 4-4m-4 4-4-4M5 19h14" />
    </svg>
  );
}

function BanIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-5 fill-none stroke-current stroke-2"
    >
      <circle cx="12" cy="12" r="8" />
      <path d="m6.5 6.5 11 11" />
    </svg>
  );
}

function RestoreIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-5 fill-none stroke-current stroke-2"
    >
      <path d="M5 8V4m0 4h4M5 8a8 8 0 1 1 1 9" />
    </svg>
  );
}

function Message({ tone, text }: { tone: "error" | "notice"; text: string }) {
  const color =
    tone === "error"
      ? "border-[#e76f51] bg-[#35130b] text-[#ffd1c2]"
      : "border-[#2a9d8f] bg-[#0e342f] text-[#bff1e8]";
  return <p className={`mt-5 rounded-2xl border px-4 py-3 font-bold ${color}`}>{text}</p>;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

const appRoot = document.getElementById("app");
if (appRoot === null) {
  throw new Error("Missing #app mount point");
}

render(<App />, appRoot);
