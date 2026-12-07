import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { panes, spaces, hc, exec, home, theme, watchFolder } from "herdr";
import * as fs from "fs/promises";

const APP_COLORS = {
  pi: "accent",
  claude: "ansi3",
  codex: "ansi4",
  opencode: "ansi2",
};

function money(n) {
  if (!Number.isFinite(n) || n <= 0) return "$0";
  if (n >= 100) return `$${n.toFixed(0)}`;
  if (n >= 1) return `$${n.toFixed(2)}`;
  return `$${n.toFixed(4)}`;
}

function since(ms) {
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  return ms === "today" ? midnight.getTime() : Date.now() - ms;
}

function paneLabel(tab, session, cwd) {
  if (tab?.named && tab.name) return tab.name;
  if (session?.name) return session.name;
  if (session?.title) return session.title;
  const folder = cwd ? cwd.split("/").pop() : "";
  return folder || "—";
}

export default class Spend extends View {
  init(_props, cx) {
    this.cache = new Map();
    this.rows = [];
    this.sessions = new Map();
    this.prices = new Map();
    this.watched = new Set();
    this.queued = [];
    this.live = [];
    this.procs = [];
    this.pidStart = new Map();
    this.liveBusy = false;
    this.scanning = false;
    this.pending = false;
    this.loaded = false;
    this.error = null;
    this.closed = false;
    this.scan(cx);
    cx.timer.every(60000, (cx) => this.startWatching(cx));
    cx.timer.every(5000, (cx) => this.refreshLive(cx));
  }

  async close(_cx) {
    this.closed = true;
  }

  scan(cx, changed) {
    if (changed?.length) this.queued.push(...changed);
    if (this.scanning) {
      this.pending = true;
      return;
    }
    this.scanning = true;
    const paths = [...new Set(this.queued.splice(0))];
    cx.spawn(async (cx) => {
      try {
        if (!this.loaded) {
          this.prices = await loadPrices(home());
          const result = await scanAll(home(), this.prices);
          this.rows = result.rows;
          this.sessions = result.sessions;
          this.cache = result.cache;
          this.startWatching(cx);
        } else if (paths.length) {
          await this.reload(paths);
        }
        this.error = null;
      } catch (error) {
        this.error = String(error?.message ?? error);
      } finally {
        this.scanning = false;
        this.loaded = true;
        this.live = this.assign(this.procs);
        cx.notify();
        if (this.pending) {
          this.pending = false;
          this.scan(cx);
        }
      }
    });
  }

  async reload(paths) {
    const base = home();
    const cache = this.cache;
    for (const path of paths) {
      const root = rootFor(path, base);
      if (!root || !root.match(path.split("/").pop())) continue;
      try {
        cache.set(path, await root.parse(path, this.prices));
      } catch {
        cache.delete(path);
      }
    }
    this.cache = cache;
    const result = summarize(cache);
    this.rows = result.rows;
    this.sessions = result.sessions;
  }

  startWatching(cx) {
    for (const root of roots(home())) {
      if (this.watched.has(root.dir)) continue;
      this.watched.add(root.dir);
      cx.spawn(async (cx) => {
        for (;;) {
          let paths;
          try {
            paths = await watchFolder(root.dir);
          } catch {
            this.watched.delete(root.dir);
            return;
          }
          if (this.closed) return;
          const relevant = paths.filter((path) => root.match(path.split("/").pop()));
          if (relevant.length) this.scan(cx, relevant);
        }
      });
    }
  }

  totals() {
    const now = Date.now();
    const today = since("today");
    const result = { all: 0, today: 0, week: 0, month: 0, est: false };
    for (const row of this.rows) {
      const cost = row.cost ?? 0;
      result.all += cost;
      if (row.t >= today) result.today += cost;
      if (row.t >= now - 7 * DAY) result.week += cost;
      if (row.t >= now - 30 * DAY) result.month += cost;
      if (row.est) result.est = true;
    }
    return result;
  }

  byApp() {
    const today = since("today");
    const map = new Map();
    for (const row of this.rows) {
      let app = map.get(row.app);
      if (!app) {
        app = { app: row.app, all: 0, today: 0, est: true };
        map.set(row.app, app);
      }
      app.all += row.cost ?? 0;
      if (row.t >= today) app.today += row.cost ?? 0;
      if (!row.est) app.est = false;
    }
    return [...map.values()].sort((a, b) => b.all - a.all);
  }

  topModels() {
    const cutoff = Date.now() - 30 * DAY;
    const map = new Map();
    for (const row of this.rows) {
      if (row.t < cutoff || !row.cost) continue;
      const key = row.model ?? "unknown";
      const item = map.get(key) ?? { model: key, cost: 0, est: true };
      item.cost += row.cost;
      if (!row.est) item.est = false;
      map.set(key, item);
    }
    return [...map.values()].sort((a, b) => b.cost - a.cost).slice(0, 5);
  }

  refreshLive(cx) {
    if (this.liveBusy) return;
    this.liveBusy = true;
    cx.spawn(async (cx) => {
      try {
        const list = panes().filter((pane) => pane.app && pane.terminal);
        const procs = [];
        for (const pane of list) {
          let info;
          try {
            info = JSON.parse((await hc(["get", pane.terminal])).stdout);
          } catch {
            continue;
          }
          const foreground = info.foreground;
          if (!foreground?.pid) continue;
          procs.push({ pane, pid: foreground.pid, cwd: foreground.cwd ?? pane.cwd ?? null, created: info.created_ms });
        }
        for (const proc of procs) {
          if (this.pidStart.has(proc.pid)) continue;
          let start = null;
          try {
            const result = await exec("stat", ["-c", "%Y", `/proc/${proc.pid}`]);
            const seconds = Number(result.stdout.trim());
            if (seconds > 0) start = seconds * 1000;
          } catch {
            start = null;
          }
          this.pidStart.set(proc.pid, start);
        }
        this.procs = procs;
        this.live = this.assign(procs);
      } catch {
        this.live = [];
      } finally {
        this.liveBusy = false;
        cx.notify();
      }
    });
  }

  assign(procs) {
    const sessions = [...this.sessions.values()];
    const started = (session) => session.started ?? session.t;
    const ordered = procs
      .map((proc) => ({ proc, start: this.pidStart.get(proc.pid) ?? proc.created ?? 0 }))
      .sort((a, b) => b.start - a.start);
    const chosen = new Map();
    const used = new Set();
    for (const { proc, start } of ordered) {
      const mine = sessions.filter((session) => !session.cwd || session.cwd === proc.cwd);
      const candidates = mine.filter((session) => started(session) >= start - 2000);
      const near = candidates.filter((session) => started(session) <= start + 120000);
      let session = null;
      for (const candidate of near) {
        if (used.has(candidate)) continue;
        if (!session || started(candidate) > started(session)) session = candidate;
      }
      if (!session) {
        for (const candidate of candidates) {
          if (used.has(candidate)) continue;
          if (!session || Math.abs(started(candidate) - start) < Math.abs(started(session) - start)) session = candidate;
        }
      }
      if (!session) {
        for (const candidate of mine) {
          if (used.has(candidate)) continue;
          if (!session || (candidate.t ?? 0) > (session.t ?? 0)) session = candidate;
        }
      }
      if (session) {
        used.add(session);
        chosen.set(proc.pid, session);
      }
    }
    return procs.map((proc) => ({ pane: proc.pane, session: chosen.get(proc.pid) ?? null, cwd: proc.cwd }));
  }



  section(label, t) {
    return div().px(14).pt(12).pb(4).text_size(10).font_semibold().text_color(t.dim).child(label.toUpperCase());
  }

  render(_cx) {
    const t = theme();
    const totals = this.totals();
    const apps = this.byApp();
    const models = this.topModels();
    const live = this.live;
    const tabs = new Map();
    for (const space of spaces()) for (const tab of space.tabs) tabs.set(tab.id, tab);
    const approx = totals.est ? "≈" : "";

    const period = (label, value) =>
      v_flex().flex_1().min_w(0).gap(2)
        .child(div().text_size(10).text_color(t.dim).child(label))
        .child(div().text_size(14).text_color(t.foreground).child(`${approx}${money(value)}`));

    return v_flex().id("spend").size_full().min_h(0).rounded(10).overflow_hidden()
      .bg(t.background).border_1().border_color(t.border).text_color(t.foreground).text_size(12)
      .child(h_flex().h(42).flex_none().px(14).gap(8).items_center().border_b(1).border_color(t.border)
        .child(div().font_semibold().text_size(13).child("Spend"))
        .child(div().flex_1())
        .when(this.scanning, (el) => el.child(div().text_size(10).text_color(t.dim).child("scanning…")))
        .child(div().id("spend-refresh").px(6).rounded(4).cursor_pointer().text_color(t.muted)
          .hover((s) => s.bg(t.hover).text_color(t.foreground))
          .child("↻")
          .on_click((_e, cx) => {
            this.loaded = false;
            this.scan(cx);
          })))
      .child(v_flex().flex_1().min_h(0).overflow_y_scrollbar()
        .child(v_flex().px(14).pt(10).pb(6).gap(2)
          .child(div().text_size(26).font_semibold().text_color(t.foreground).child(`${approx}${money(totals.all)}`))
          .child(div().text_size(10).text_color(t.dim).child("all time")))
        .child(h_flex().px(14).pb(8).gap(6)
          .child(period("today", totals.today))
          .child(period("7 days", totals.week))
          .child(period("30 days", totals.month)))
        .when(apps.length > 0, (el) => el
          .child(this.section("By agent", t))
          .child(v_flex().children(apps.map((app) => {
            const color = t[APP_COLORS[app.app] ?? "muted"] ?? t.muted;
            return h_flex().h(22).px(14).gap(8).items_center()
              .child(div().w(6).h(6).rounded(3).bg(color))
              .child(div().flex_1().min_w(0).truncate().text_color(t.foreground).child(app.app))
              .child(div().w(58).text_right().text_size(11).text_color(t.dim).child(`${app.est ? "≈" : ""}${money(app.today)}`))
              .child(div().w(64).text_right().text_size(11).text_color(t.foreground).child(`${app.est ? "≈" : ""}${money(app.all)}`));
          }))))
        .when(models.length > 0, (el) => el
          .child(this.section("Top models · 30 days", t))
          .child(v_flex().children(models.map((item) =>
            h_flex().h(22).px(14).gap(8).items_center()
              .child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.muted).child(item.model))
              .child(div().text_right().text_size(11).text_color(t.foreground).child(`${item.est ? "≈" : ""}${money(item.cost)}`))))))
        .when(live.length > 0, (el) => el
          .child(this.section("Live panes", t))
          .child(v_flex().children(live.map(({ pane, session, cwd }) =>
            h_flex().h(24).px(14).gap(8).items_center()
              .child(div().w(6).h(6).rounded(3).bg(pane.status === "working" ? t.working : t.dim))
              .child(div().flex_none().text_size(10).text_color(t.dim).child(pane.program?.name ?? pane.app))
              .child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.foreground).child(paneLabel(tabs.get(pane.tab), session, cwd)))
              .child(div().text_right().text_size(11).text_color(t.foreground).child(session?.cost ? money(session.cost) : "—"))))))
        .when(this.rows.length === 0 && !this.scanning, (el) => el
          .child(div().px(14).py(12).text_size(11).text_color(t.dim).child("No agent sessions found")))
        .when(Boolean(this.error), (el) => el
          .child(div().px(14).py(8).text_size(10).text_color(t.blocked).child(this.error)))
        .child(div().px(14).py(8).text_size(10).text_color(t.dim)
          .child("exact from pi and opencode · ≈ estimated from token prices")));
  }
}


const DAY = 86400000;
const BATCH = 12;

function splitLines(text) {
  return text.split("\n");
}

function parseJson(line) {
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
}

async function walk(dir, match, out = []) {
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) await walk(path, match, out);
    else if (match(entry.name)) out.push(path);
  }
  return out;
}

async function inBatches(items, fn) {
  for (let i = 0; i < items.length; i += BATCH) {
    await Promise.all(items.slice(i, i + BATCH).map(fn));
  }
}

function messageText(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return null;
  const parts = content
    .filter((block) => block?.type === "text" && typeof block.text === "string")
    .map((block) => block.text);
  return parts.length ? parts.join(" ") : null;
}

function cleanLabel(text) {
  if (!text) return null;
  const line = text.replace(/\s+/g, " ").trim();
  if (!line) return null;
  return line.length > 90 ? `${line.slice(0, 89)}…` : line;
}

async function parsePi(path, prices) {
  const text = await fs.readFile(path, "utf8");
  const lines = splitLines(text);
  const header = parseJson(lines[0] ?? "");
  const cwd = header?.cwd ?? null;
  const started = Date.parse(header?.timestamp ?? "") || null;
  const rows = [];
  let name = null;
  let title = null;
  for (const line of lines) {
    if (!title && line.includes('"role":"user"')) {
      const entry = parseJson(line);
      if (entry?.type === "message" && entry.message?.role === "user") {
        title = cleanLabel(messageText(entry.message.content));
      }
    }
    if (line.includes('"session_info"')) {
      const entry = parseJson(line);
      if (entry?.type === "session_info") name = entry.name ?? null;
      continue;
    }
    if (!line.includes('"usage"')) continue;
    const entry = parseJson(line);
    if (!entry) continue;
    const message = entry.type === "message" ? entry.message : null;
    if (message && message.role !== "assistant") continue;
    const usage = entry.type === "usage" ? entry.usage : message?.usage;
    if (!usage) continue;
    const total =
      usage.totalTokens ??
      (usage.input ?? 0) + (usage.output ?? 0) + (usage.cacheRead ?? 0) + (usage.cacheWrite ?? 0);
    rows.push({
      app: "pi",
      t: message?.timestamp ?? Date.parse(entry.timestamp) ?? 0,
      cost: usage.cost?.total ?? 0,
      tokens: total,
      model: entry.model ?? message?.model ?? null,
      provider: entry.provider ?? message?.provider ?? null,
      session: path,
      cwd,
      started,
      name,
      title,
      est: false,
    });
  }
  for (const row of rows) {
    row.name = name;
    row.title = title;
  }
  return rows;
}

async function parseClaude(path, prices) {
  const text = await fs.readFile(path, "utf8");
  const lines = splitLines(text);
  const rows = [];
  const seen = new Set();
  let cwd = null;
  for (const line of lines) {
    if (!line.includes('"usage"')) continue;
    const entry = parseJson(line);
    if (!entry || entry.type !== "assistant" || !entry.message?.usage) continue;
    if (entry.cwd) cwd = entry.cwd;
    const id = entry.message.id ?? entry.uuid;
    if (id) {
      if (seen.has(id)) continue;
      seen.add(id);
    }
    const usage = entry.message.usage;
    const input = usage.input_tokens ?? 0;
    const output = usage.output_tokens ?? 0;
    const cacheRead = usage.cache_read_input_tokens ?? 0;
    const cacheWrite = usage.cache_creation_input_tokens ?? 0;
    const model = entry.message.model ?? null;
    const price = priceFor(prices, model);
    const cost = price
      ? (input / 1e6) * price.input +
        (output / 1e6) * price.output +
        (cacheRead / 1e6) * price.cacheRead +
        (cacheWrite / 1e6) * price.cacheWrite
      : 0;
    rows.push({
      app: "claude",
      t: Date.parse(entry.timestamp) || 0,
      cost,
      tokens: input + output + cacheRead + cacheWrite,
      model,
      provider: "anthropic",
      session: path,
      cwd,
      est: Boolean(price),
    });
  }
  return rows;
}

async function parseCodex(path, prices) {
  const text = await fs.readFile(path, "utf8");
  const lines = splitLines(text);
  const rows = [];
  let model = null;
  let cwd = null;
  for (const line of lines) {
    if (!line.includes('"token_count"') && !line.includes('"turn_context"') && !line.includes('"session_meta"')) {
      continue;
    }
    const entry = parseJson(line);
    if (!entry) continue;
    const payload = entry.payload ?? {};
    if (entry.type === "turn_context") {
      model = payload.model ?? model;
      cwd = payload.cwd ?? cwd;
      continue;
    }
    if (entry.type === "session_meta") {
      model = payload.model ?? model;
      cwd = payload.cwd ?? cwd;
      continue;
    }
    const info = payload.info ?? payload;
    if (payload.type !== "token_count" && !info.total_token_usage && !info.last_token_usage) continue;
    const usage = info.last_token_usage ?? info.total_token_usage;
    if (!usage) continue;
    const input = usage.input_tokens ?? 0;
    const cached = usage.cached_input_tokens ?? 0;
    const output = (usage.output_tokens ?? 0) + (usage.reasoning_output_tokens ?? 0);
    const price = priceFor(prices, model);
    const cost = price
      ? ((input - cached) / 1e6) * price.input +
        (cached / 1e6) * price.cacheRead +
        (output / 1e6) * price.output
      : 0;
    rows.push({
      app: "codex",
      t: Date.parse(entry.timestamp) || 0,
      cost,
      tokens: input + output,
      model,
      provider: "openai",
      session: path,
      cwd,
      est: Boolean(price),
    });
  }
  return rows;
}

async function parseOpencode(path, prices) {
  const entry = parseJson(await fs.readFile(path, "utf8"));
  if (!entry || entry.role !== "assistant") return [];
  return [
    {
      app: "opencode",
      t: entry.time?.created ?? 0,
      cost: entry.cost ?? 0,
      tokens:
        (entry.tokens?.input ?? 0) +
        (entry.tokens?.output ?? 0) +
        (entry.tokens?.reasoning ?? 0) +
        (entry.tokens?.cache?.read ?? 0) +
        (entry.tokens?.cache?.write ?? 0),
      model: entry.modelID ?? null,
      provider: entry.providerID ?? null,
      session: path,
      cwd: null,
      est: false,
    },
  ];
}

function roots(base) {
  return [
    {
      app: "pi",
      dir: `${base}/.pi/agent/sessions`,
      match: (name) => name.endsWith(".jsonl"),
      parse: parsePi,
    },
    {
      app: "claude",
      dir: `${base}/.claude/projects`,
      match: (name) => name.endsWith(".jsonl"),
      parse: parseClaude,
    },
    {
      app: "codex",
      dir: `${base}/.codex/sessions`,
      match: (name) => name.endsWith(".jsonl"),
      parse: parseCodex,
    },
    {
      app: "opencode",
      dir: `${base}/.local/share/opencode/storage/message`,
      match: (name) => name.endsWith(".json"),
      parse: parseOpencode,
    },
  ];
}

function rootFor(path, base) {
  return roots(base).find((root) => path.startsWith(`${root.dir}/`));
}

function priceFor(prices, model) {
  if (!model || prices.size === 0) return null;
  const key = String(model).toLowerCase();
  if (prices.has(key)) return prices.get(key);
  const base = key.replace(/-\d{4}-\d{2}-\d{2}$/, "").replace(/-\d{8}$/, "");
  if (prices.has(base)) return prices.get(base);
  const short = base.split("/").pop();
  if (prices.has(short)) return prices.get(short);
  for (const [id, price] of prices) {
    if (base.startsWith(id) || id.startsWith(base)) return price;
  }
  return null;
}

async function loadPrices(base) {
  const prices = new Map();
  for (const path of [`${base}/.pi/agent/models-store.json`, `${base}/.pi/agent/models.json`]) {
    let data;
    try {
      data = JSON.parse(await fs.readFile(path, "utf8"));
    } catch {
      continue;
    }
    const providers = data.providers ?? data;
    for (const config of Object.values(providers)) {
      for (const model of config?.models ?? []) {
        if (!model?.id || !model.cost) continue;
        prices.set(model.id.toLowerCase(), model.cost);
      }
    }
  }
  return prices;
}

async function scanAll(base, prices) {
  const cache = new Map();
  for (const root of roots(base)) {
    const files = await walk(root.dir, root.match);
    await inBatches(files, async (path) => {
      try {
        cache.set(path, await root.parse(path, prices));
      } catch {
        cache.delete(path);
      }
    });
  }
  return { ...summarize(cache), cache };
}

function summarize(cache) {
  const rows = [];
  for (const list of cache.values()) rows.push(...list);
  rows.sort((a, b) => a.t - b.t);
  const sessions = new Map();
  for (const row of rows) {
    let session = sessions.get(row.session);
    if (!session) {
      session = { cost: 0, tokens: 0, t: 0, cwd: row.cwd, app: row.app, model: row.model, started: row.started ?? row.t, name: row.name ?? null, title: row.title ?? null };
      sessions.set(row.session, session);
    }
    session.cost += row.cost ?? 0;
    session.tokens += row.tokens ?? 0;
    if (row.t > session.t) session.t = row.t;
    if (row.started && row.started < session.started) session.started = row.started;
    if (row.cwd) session.cwd = row.cwd;
    if (row.model) session.model = row.model;
  }
  return { rows, sessions };
}
