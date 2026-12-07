// ns-hugo-imp:/home/enoch/hugujun/themes/hugo-theme-icy/assets/js/modules/dom.js
var yieldToMain = () => globalThis.scheduler?.yield ? globalThis.scheduler.yield() : new Promise((r) => setTimeout(r, 0));

// ns-hugo-imp:/home/enoch/hugujun/themes/hugo-theme-icy/assets/js/modules/search.js
var DEBOUNCE_MS = 120;
var CHUNK = 200;
var SLICE_MS = 8;
var SNIPPET_RADIUS = 60;
var WEIGHT = { title: 10, tag: 6, summary: 3, body: 1 };
var normalize = (text) => (text ?? "").normalize("NFKC").toLowerCase();
var CLUSTER = /\P{M}\p{M}*|\p{M}+/gu;
function fold(source, stop = Infinity) {
  let text = "";
  const from = [];
  const to = [];
  for (const match of source.matchAll(CLUSTER)) {
    const unit = normalize(match[0]);
    for (let k = 0; k < unit.length; k++) {
      from.push(match.index);
      to.push(match.index + match[0].length);
    }
    text += unit;
    if (text.length >= stop) break;
  }
  return { text, from, to };
}
function locate(source, terms, stop) {
  const { text, from, to } = fold(source, stop);
  let best = null;
  for (const term of terms) {
    const at = text.indexOf(term);
    if (at !== -1 && (!best || from[at] < best[0])) best = [from[at], to[at + term.length - 1]];
  }
  return best;
}
async function fetchJSON(url, integrity, priority) {
  const response = await fetch(url, { integrity: integrity || void 0, priority });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response.json();
}
function initSearch() {
  const form = document.querySelector("form[data-search]");
  if (!form) return;
  const input = form.querySelector('input[type="search"]');
  const status = document.querySelector(".search-status");
  const list = document.querySelector(".search-results");
  const text = form.dataset;
  const max = Number(text.max) || 20;
  let entries = null;
  let contentState = "idle";
  let corpus = 0;
  let previous = null;
  let generation = 0;
  let timer = 0;
  const setStatus = (message) => {
    status.textContent = message;
  };
  const metaReady = fetchJSON(text.meta, text.metaIntegrity, "high").then((meta) => {
    entries = meta.map((m) => {
      const n = { title: normalize(m.t), tags: (m.g ?? []).map(normalize), summary: normalize(m.s) };
      n.meta = [n.title, ...n.tags, n.summary].join("\n");
      return { title: m.t, url: m.u, date: m.d, tags: m.g ?? [], summary: m.s ?? "", n, body: "", nBody: "" };
    });
  });
  const loadContent = () => {
    if (contentState !== "idle") return;
    contentState = "loading";
    metaReady.then(() => fetchJSON(text.content, text.contentIntegrity, "low")).then(async (bodies) => {
      let started = performance.now();
      for (let i = 0; i < bodies.length; i++) {
        const entry = entries[i];
        if (entry) {
          const body = bodies[i] ?? "";
          const n = normalize(body);
          entry.body = body;
          entry.nBody = n === body ? body : n;
        }
        if (performance.now() - started > SLICE_MS) {
          corpus++;
          await yieldToMain();
          started = performance.now();
        }
      }
      corpus++;
      contentState = "ready";
      if (input.value.trim()) run(input.value);
    }).catch(() => {
      contentState = "failed";
    });
  };
  ("requestIdleCallback" in window ? requestIdleCallback : (cb) => setTimeout(cb, 1500))(loadContent);
  const score = (entry, terms, phrase) => {
    let total = 0;
    for (const term of terms) {
      total += (entry.n.title.includes(term) ? WEIGHT.title : 0) + (entry.n.tags.some((t) => t.includes(term)) ? WEIGHT.tag : 0) + (entry.n.summary.includes(term) ? WEIGHT.summary : 0) + (entry.nBody.includes(term) ? WEIGHT.body : 0);
    }
    if (terms.length > 1 && entry.n.title.includes(phrase)) total += WEIGHT.title;
    return total;
  };
  async function search(query, gen) {
    const terms = [...new Set(normalize(query).split(/\s+/).filter(Boolean))];
    if (!terms.length) return [];
    const phrase = normalize(query).trim();
    const version = corpus;
    const pool = previous && previous.corpus === version && previous.terms.every((old) => terms.some((term) => term.includes(old))) ? previous.matches : entries;
    const matches = [];
    for (let start = 0; start < pool.length; start += CHUNK) {
      const end = Math.min(pool.length, start + CHUNK);
      for (let i = start; i < end; i++) {
        const entry = pool[i];
        if (terms.every((term) => entry.n.meta.includes(term) || entry.nBody.includes(term))) matches.push(entry);
      }
      await yieldToMain();
      if (gen !== generation) return null;
    }
    if (version === corpus) previous = { terms, matches, corpus: version };
    const hits = matches.map((entry) => ({ entry, score: score(entry, terms, phrase) }));
    hits.sort((a, b) => b.score - a.score || (b.entry.date > a.entry.date ? 1 : b.entry.date < a.entry.date ? -1 : 0));
    return { hits: hits.slice(0, max), total: hits.length, terms };
  }
  const highlight = (target, source, terms) => {
    const { text: folded, from, to } = fold(source);
    const ranges = [];
    for (const term of terms) {
      if (!term) continue;
      for (let at = folded.indexOf(term); at !== -1; at = folded.indexOf(term, at + term.length)) {
        ranges.push([from[at], to[at + term.length - 1]]);
      }
    }
    ranges.sort((a, b) => a[0] - b[0]);
    let cursor = 0;
    for (const [s, e] of ranges) {
      if (s < cursor) continue;
      target.append(source.slice(cursor, s));
      const mark = document.createElement("mark");
      mark.textContent = source.slice(s, e);
      target.append(mark);
      cursor = e;
    }
    target.append(source.slice(cursor));
  };
  const snippetFor = (entry, terms) => {
    const body = entry.body;
    if (body) {
      let first = Infinity;
      for (const term of terms) {
        const at = entry.nBody.indexOf(term);
        if (at !== -1) first = Math.min(first, at + term.length);
      }
      const found = first === Infinity ? null : locate(body, terms, first + 64) ?? locate(body, terms);
      if (found) {
        const start = Math.max(0, found[0] - SNIPPET_RADIUS);
        const end = Math.min(body.length, found[1] + SNIPPET_RADIUS * 2);
        return `${start > 0 ? "\u2026" : ""}${body.slice(start, end).trim()}${end < body.length ? "\u2026" : ""}`;
      }
    }
    return entry.summary;
  };
  const render = ({ hits, total, terms }, query) => {
    const items = hits.map(({ entry }) => {
      const li = document.createElement("li");
      li.className = "search-result";
      const a = document.createElement("a");
      a.className = "search-result-title";
      a.href = entry.url;
      highlight(a, entry.title, terms);
      const meta = document.createElement("p");
      meta.className = "search-result-meta";
      if (entry.date) {
        const time = document.createElement("time");
        time.dateTime = entry.date;
        time.textContent = entry.date;
        meta.append(time);
      }
      for (const tag of entry.tags) {
        const span = document.createElement("span");
        span.className = "search-result-tag";
        span.textContent = `#${tag}`;
        meta.append(span);
      }
      const snippet = document.createElement("p");
      snippet.className = "search-result-snippet";
      highlight(snippet, snippetFor(entry, terms), terms);
      li.append(a, meta, snippet);
      return li;
    });
    list.replaceChildren(...items);
    let message = total ? text.textCount.replace("{count}", () => String(total)) : text.textEmpty.replace("{query}", () => query.trim());
    if (contentState === "loading" || contentState === "idle") message += ` ${text.textPartial}`;
    setStatus(message);
  };
  async function run(query) {
    const gen = ++generation;
    const url = new URL(location.href);
    if (query.trim()) url.searchParams.set("q", query.trim());
    else url.searchParams.delete("q");
    try {
      history.replaceState(null, "", url);
    } catch {
    }
    if (!query.trim()) {
      list.replaceChildren();
      setStatus(text.textHint);
      return;
    }
    loadContent();
    if (!entries) {
      setStatus(text.textLoading);
      try {
        await metaReady;
      } catch {
        setStatus(text.textError);
        return;
      }
      if (gen !== generation) return;
    }
    const result = await search(query, gen);
    if (result && gen === generation) render(result, query);
  }
  input.addEventListener("input", () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => run(input.value), DEBOUNCE_MS);
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    window.clearTimeout(timer);
    run(input.value);
  });
  metaReady.catch(() => setStatus(text.textError));
  const initial = new URLSearchParams(location.search).get("q");
  if (initial) {
    input.value = initial;
    run(initial);
  }
}

// <stdin>
initSearch();
//# sourceMappingURL=search.js.map
