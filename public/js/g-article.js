// ns-hugo-imp:/home/enoch/hugujun/themes/hugo-theme-icy/assets/js/modules/popover-layout.js
function closeWithInvoker(popover, invoker) {
  const watch = new ResizeObserver(() => {
    if (popover.matches(":popover-open") && !invoker.checkVisibility()) popover.hidePopover();
  });
  popover.addEventListener("toggle", (event) => {
    if (event.newState === "open") watch.observe(invoker);
    else watch.disconnect();
  });
  window.addEventListener("pagehide", () => {
    if (popover.matches(":popover-open")) popover.hidePopover();
  });
}

// ns-hugo-imp:/home/enoch/hugujun/themes/hugo-theme-icy/assets/js/modules/dom.js
var safeDecode = (text) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};
var rafThrottle = (fn) => {
  let frame = 0;
  return () => {
    if (!frame) {
      frame = requestAnimationFrame(() => {
        frame = 0;
        fn();
      });
    }
  };
};
var isRTL = (element) => getComputedStyle(element).direction === "rtl";

// ns-hugo-imp:/home/enoch/hugujun/themes/hugo-theme-icy/assets/js/modules/toc.js
var READING_LINE = 0.25;
function initToc() {
  const tocs = [...document.querySelectorAll("[data-toc]")];
  if (!tocs.length) return;
  const links = /* @__PURE__ */ new Map();
  for (const toc of tocs) {
    for (const a of toc.querySelectorAll('a[href^="#"]')) {
      const id = safeDecode(a.hash.slice(1));
      if (!links.has(id)) links.set(id, []);
      links.get(id).push(a);
    }
  }
  const headings = [...links.keys()].map((id) => document.getElementById(id)).filter(Boolean);
  if (!headings.length) return;
  const rail = document.querySelector(".toc-rail");
  let currentId = null;
  const setCurrent = (id) => {
    if (id === currentId) return;
    for (const a of links.get(currentId) ?? []) a.removeAttribute("aria-current");
    for (const a of links.get(id) ?? []) a.setAttribute("aria-current", "location");
    currentId = id;
    keepVisibleInRail(id);
  };
  const keepVisibleInRail = (id) => {
    if (!rail || rail.scrollHeight <= rail.clientHeight) return;
    const link = (links.get(id) ?? []).find((a) => rail.contains(a));
    if (!link) return;
    const r = rail.getBoundingClientRect();
    const l = link.getBoundingClientRect();
    if (l.top < r.top || l.bottom > r.bottom) {
      rail.scrollTop += l.top - r.top - r.height / 3;
    }
  };
  const recompute = () => {
    const line = window.innerHeight * READING_LINE;
    let lo = 0;
    let hi = headings.length - 1;
    let active = -1;
    while (lo <= hi) {
      const mid = lo + hi >> 1;
      let probe = mid;
      let r = headings[probe].getBoundingClientRect();
      while (!r.width && !r.height && probe < hi) r = headings[++probe].getBoundingClientRect();
      if ((r.width || r.height) && r.top <= line) {
        active = probe;
        lo = probe + 1;
      } else {
        hi = mid - 1;
      }
    }
    setCurrent(headings[active]?.id ?? null);
  };
  const schedule = rafThrottle(recompute);
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule, { passive: true });
  schedule();
  const sheet = document.getElementById("toc-sheet");
  const fab = document.querySelector(".toc-fab");
  if (sheet && fab) closeWithInvoker(sheet, fab);
  sheet?.addEventListener("click", (event) => {
    if (event.target.closest("a")) sheet.hidePopover();
  });
  sheet?.addEventListener("toggle", (event) => {
    if (event.newState !== "open") return;
    const scroller = sheet.querySelector(".toc-sheet-scroll") ?? sheet;
    const link = (links.get(currentId) ?? []).find((a) => sheet.contains(a));
    if (!link) return;
    const s = scroller.getBoundingClientRect();
    const l = link.getBoundingClientRect();
    scroller.scrollTop += l.top - s.top - s.height / 2 + l.height / 2;
  });
}

// ns-hugo-imp:/home/enoch/hugujun/themes/hugo-theme-icy/assets/js/features/toc.js
initToc();

// ns-hugo-imp:/home/enoch/hugujun/themes/hugo-theme-icy/assets/js/modules/inline-zoom.js
var MAX_SIZE_REM = 7.5;
var MIN_SCALE = 2.5;
var GAP = 8;
var HOVER_IN_MS = 120;
var HOVER_OUT_MS = 80;
var AUTO_CLOSE_MS = 5e3;
function initInlineZoom() {
  let card = null;
  let picture = null;
  let label = null;
  let current = null;
  let openedAt = 0;
  let timer = 0;
  const ensureCard = () => {
    if (card) return card;
    card = document.createElement("div");
    card.className = "inline-zoom";
    card.setAttribute("aria-hidden", "true");
    if ("popover" in HTMLElement.prototype) card.popover = "manual";
    picture = document.createElement("img");
    picture.alt = "";
    picture.decoding = "async";
    label = document.createElement("span");
    label.className = "inline-zoom-label";
    card.append(picture, label);
    document.body.append(card);
    return card;
  };
  const isOpen = () => Boolean(card && (card.popover ? card.matches(":popover-open") : card.hasAttribute("data-open")));
  const show = (img) => {
    window.clearTimeout(timer);
    const el = ensureCard();
    const rect = img.getBoundingClientRect();
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const ratio = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : rect.width / rect.height || 1;
    let height = Math.min(MAX_SIZE_REM * rem, img.naturalHeight || Infinity);
    height = Math.max(height, rect.height * MIN_SCALE);
    let width2 = height * ratio;
    const maxWidth = window.innerWidth - GAP * 2 - 16;
    if (width2 > maxWidth) {
      width2 = maxWidth;
      height = width2 / ratio;
    }
    picture.src = img.currentSrc || img.src;
    picture.style.cssText = `inline-size:${width2}px;block-size:${height}px`;
    label.textContent = img.alt.trim();
    label.hidden = !label.textContent;
    if (el.popover && !el.matches(":popover-open")) el.showPopover();
    else if (!el.popover) el.toggleAttribute("data-open", true);
    const box = { width: el.offsetWidth, height: el.offsetHeight };
    const above = rect.top - GAP - box.height;
    const below = rect.bottom + GAP;
    const top = above >= GAP || below + box.height > window.innerHeight - GAP ? Math.max(above, GAP) : below;
    const left = Math.min(Math.max(rect.left + rect.width / 2 - box.width / 2, GAP), window.innerWidth - box.width - GAP);
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    el.style.transformOrigin = `${rect.left + rect.width / 2 - left}px ${rect.top + rect.height / 2 - top}px`;
    current = img;
    openedAt = window.scrollY;
  };
  const hide = () => {
    window.clearTimeout(timer);
    current = null;
    if (!card) return;
    if (card.popover) {
      if (card.matches(":popover-open")) card.hidePopover();
      return;
    }
    card.removeAttribute("data-open");
  };
  const target = (event) => event.target instanceof Element ? event.target.closest(".inline-image") : null;
  document.addEventListener("pointerover", (event) => {
    if (event.pointerType !== "mouse") return;
    const img = target(event);
    if (!img || img === current) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => show(img), isOpen() ? 0 : HOVER_IN_MS);
  });
  document.addEventListener("pointerout", (event) => {
    if (event.pointerType !== "mouse") return;
    const img = target(event);
    if (!img) return;
    window.clearTimeout(timer);
    if (img === current) timer = window.setTimeout(hide, HOVER_OUT_MS);
  });
  document.addEventListener("pointerup", (event) => {
    if (event.pointerType === "mouse") return;
    const img = target(event);
    if (!img || img === current || img.closest("a[href]")) {
      hide();
      return;
    }
    show(img);
    timer = window.setTimeout(hide, AUTO_CLOSE_MS);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && current) hide();
  });
  window.addEventListener("scroll", () => {
    if (current && Math.abs(window.scrollY - openedAt) > 24) hide();
  }, { passive: true });
  let width = window.innerWidth;
  window.addEventListener("resize", () => {
    if (window.innerWidth === width) return;
    width = window.innerWidth;
    hide();
  }, { passive: true });
}

// ns-hugo-imp:/home/enoch/hugujun/themes/hugo-theme-icy/assets/js/features/media.js
initInlineZoom();

// ns-hugo-imp:/home/enoch/hugujun/themes/hugo-theme-icy/assets/js/modules/content-ready.js
var EVENT = "icy:content";
function onContent(init) {
  init(document);
  document.addEventListener(EVENT, (event) => init(event.detail.root));
}
function claim(root, selector, key) {
  const found = [...root.querySelectorAll(selector)];
  if (root instanceof Element && root.matches(selector)) found.unshift(root);
  return found.filter((el) => {
    const marks = (el.dataset.enhanced ?? "").split(" ");
    if (marks.includes(key)) return false;
    el.dataset.enhanced = [...marks.filter(Boolean), key].join(" ");
    return true;
  });
}

// ns-hugo-imp:/home/enoch/hugujun/themes/hugo-theme-icy/assets/js/modules/events.js
var LIVE_PHOTO_STOP = "icy:live-photo-stop";

// ns-hugo-imp:/home/enoch/hugujun/themes/hugo-theme-icy/assets/js/modules/viewer.js
function collectItems(activeLink) {
  return [...document.querySelectorAll("a[data-viewer]")].filter((link) => link === activeLink || link.checkVisibility?.() !== false).map((link) => {
    const figure = link.closest("figure");
    return {
      link,
      href: link.href,
      alt: link.querySelector("img")?.alt ?? "",
      caption: figure?.querySelector(":scope > figcaption")?.textContent.trim() ?? "",
      width: Number(link.dataset.width) || 0,
      height: Number(link.dataset.height) || 0,
      video: link.dataset.liveVideo ?? ""
    };
  });
}
function initViewer() {
  const [dialog] = claim(document, "[data-viewer-dialog]", "viewer");
  if (!dialog) return;
  const image = dialog.querySelector(".viewer-image");
  const caption = dialog.querySelector(".viewer-caption");
  const counter = dialog.querySelector(".viewer-counter");
  const errorBox = dialog.querySelector("[data-viewer-error]");
  const directLink = dialog.querySelector("[data-viewer-direct]");
  const live = dialog.querySelector("[data-viewer-live]");
  const liveFrame = live?.querySelector(".live-photo-frame");
  const liveStill = live?.querySelector(".live-photo-still img");
  const liveVideo = live?.querySelector(".live-photo-video");
  const stopLive = () => live?.dispatchEvent(new CustomEvent(LIVE_PHOTO_STOP));
  const isZoomed = () => (window.visualViewport?.scale ?? 1) > 1.05;
  const syncZoom = () => dialog.toggleAttribute("data-zoomed", isZoomed());
  window.visualViewport?.addEventListener("resize", syncZoom);
  const setLiveSize = (width, height) => {
    if (!width || !height) return;
    live.style.setProperty("--ratio", String(width / height));
    live.style.setProperty("--natural-width", `${width}px`);
  };
  liveStill?.addEventListener("load", () => setLiveSize(liveStill.naturalWidth, liveStill.naturalHeight));
  let items = [];
  let index = 0;
  let showToken = 0;
  const preload = (i) => {
    const item = items[(i + items.length) % items.length];
    if (item && !item.preloaded) {
      new Image().src = item.href;
      item.preloaded = true;
    }
  };
  const show = (i) => {
    index = (i + items.length) % items.length;
    const token = ++showToken;
    const item = items[index];
    const isLive = Boolean(item.video && live);
    stopLive();
    delete dialog.dataset.state;
    if (errorBox) errorBox.hidden = true;
    image.hidden = isLive;
    if (live) live.hidden = !isLive;
    if (isLive) {
      live.style.removeProperty("--ratio");
      live.style.removeProperty("--natural-width");
      setLiveSize(item.width, item.height);
      liveStill.src = item.href;
      liveStill.alt = item.alt;
      if (liveStill.complete) setLiveSize(liveStill.naturalWidth, liveStill.naturalHeight);
      if (liveVideo.getAttribute("src") !== item.video) liveVideo.src = item.video;
    } else {
      if (item.width && item.height) {
        image.width = item.width;
        image.height = item.height;
      } else {
        image.removeAttribute("width");
        image.removeAttribute("height");
      }
      const sameSrc = image.getAttribute("src") === item.href && image.complete && image.naturalWidth > 0;
      if (!sameSrc) dialog.dataset.state = "loading";
      image.src = item.href;
      image.alt = item.alt;
      if (!sameSrc) {
        const finish = (ok) => {
          if (token !== showToken) return;
          if (ok) {
            delete dialog.dataset.state;
          } else {
            dialog.dataset.state = "error";
            image.hidden = true;
            if (directLink) directLink.href = item.href;
            if (errorBox) errorBox.hidden = false;
          }
        };
        if (typeof image.decode === "function") {
          image.decode().then(() => finish(true), () => finish(image.complete && image.naturalWidth > 0));
        } else {
          image.addEventListener("load", () => finish(true), { once: true });
          image.addEventListener("error", () => finish(false), { once: true });
        }
      }
    }
    caption.textContent = item.caption;
    caption.hidden = !item.caption;
    counter.textContent = `${index + 1} / ${items.length}`;
    if (items.length > 1) {
      preload(index + 1);
      preload(index - 1);
    }
  };
  document.addEventListener("click", (event) => {
    const link = event.target.closest?.("a[data-viewer]");
    if (!link || event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    link.closest("[data-live-photo]")?.dispatchEvent(new CustomEvent(LIVE_PHOTO_STOP));
    items = collectItems(link);
    dialog.toggleAttribute("data-single", items.length < 2);
    syncZoom();
    show(Math.max(0, items.findIndex((item) => item.link === link)));
    dialog.showModal();
  });
  dialog.querySelector("[data-viewer-prev]")?.addEventListener("click", () => show(index - 1));
  dialog.querySelector("[data-viewer-next]")?.addEventListener("click", () => show(index + 1));
  const forward = () => isRTL(dialog) ? -1 : 1;
  dialog.addEventListener("keydown", (event) => {
    const actions = {
      ArrowLeft: () => show(index - forward()),
      ArrowRight: () => show(index + forward()),
      Home: () => show(0),
      End: () => show(items.length - 1)
    };
    const action = actions[event.key];
    if (action && items.length > 1) {
      event.preventDefault();
      action();
    }
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog || event.target === live || event.target.classList.contains("viewer-stage")) dialog.close();
  });
  dialog.addEventListener("close", stopLive);
  let startX = null;
  for (const surface of [image, liveFrame].filter(Boolean)) {
    surface.addEventListener("pointerdown", (event) => {
      syncZoom();
      if (event.pointerType !== "mouse" && event.isPrimary && !isZoomed()) startX = event.clientX;
    });
    surface.addEventListener("pointerup", (event) => {
      if (startX === null) return;
      const dx = event.clientX - startX;
      startX = null;
      if (!isZoomed() && Math.abs(dx) > 48 && items.length > 1) show(index + (dx < 0 ? forward() : -forward()));
    });
    surface.addEventListener("pointercancel", () => {
      startX = null;
    });
  }
}

// ns-hugo-imp:/home/enoch/hugujun/themes/hugo-theme-icy/assets/js/features/viewer.js
initViewer();

// ns-hugo-imp:/home/enoch/hugujun/themes/hugo-theme-icy/assets/js/modules/floating.js
var GAP2 = 8;
function placeNear(anchor, el, preferAbove) {
  const a = anchor.getBoundingClientRect();
  const { width, height } = el.getBoundingClientRect();
  const up = a.top - GAP2 - height;
  const down = a.bottom + GAP2;
  const fitsUp = up >= GAP2;
  const fitsDown = down + height <= window.innerHeight - GAP2;
  const above = preferAbove ? fitsUp || !fitsDown : !fitsDown && fitsUp;
  const left = a.left + a.width / 2 - width / 2;
  el.style.left = `${Math.round(Math.max(GAP2, Math.min(left, document.documentElement.clientWidth - width - GAP2)))}px`;
  el.style.top = `${Math.round(above ? up : down)}px`;
  return above ? "above" : "below";
}

// ns-hugo-imp:/home/enoch/hugujun/themes/hugo-theme-icy/assets/js/modules/footnotes.js
var OPEN_DELAY_MS = 150;
var CLOSE_DELAY_MS = 250;
var PREVIEW_ID = "icy-footnote-preview";
var attach = null;
function initFootnotes(root = document) {
  if (!("popover" in HTMLElement.prototype)) return;
  const refs = claim(root, 'a.footnote-ref[href^="#"]', "footnote");
  if (!refs.length) return;
  if (!attach) attach = createPreview();
  refs.forEach(attach);
}
function createPreview() {
  const preview = document.createElement("div");
  preview.className = "footnote-preview";
  preview.id = PREVIEW_ID;
  preview.setAttribute("popover", "manual");
  preview.setAttribute("role", "note");
  document.body.append(preview);
  let openTimer = 0;
  let closeTimer = 0;
  let owner = null;
  const setOwner = (ref) => {
    owner?.removeAttribute("aria-describedby");
    owner = ref;
    owner?.setAttribute("aria-describedby", PREVIEW_ID);
  };
  const show = (ref) => {
    const note = document.getElementById(safeDecode(ref.hash.slice(1)));
    if (!note) return;
    const content = note.cloneNode(true);
    for (const el of content.querySelectorAll(".footnote-backref")) el.remove();
    content.removeAttribute("id");
    for (const el of content.querySelectorAll("[id]")) el.removeAttribute("id");
    preview.replaceChildren(...content.childNodes);
    setOwner(ref);
    if (!preview.matches(":popover-open")) preview.showPopover();
    placeNear(ref, preview, false);
  };
  const hide = () => {
    window.clearTimeout(openTimer);
    window.clearTimeout(closeTimer);
    setOwner(null);
    if (preview.matches(":popover-open")) preview.hidePopover();
  };
  const scheduleShow = (ref) => {
    window.clearTimeout(closeTimer);
    window.clearTimeout(openTimer);
    openTimer = window.setTimeout(() => show(ref), OPEN_DELAY_MS);
  };
  const scheduleHide = () => {
    window.clearTimeout(openTimer);
    window.clearTimeout(closeTimer);
    closeTimer = window.setTimeout(hide, CLOSE_DELAY_MS);
  };
  preview.addEventListener("pointerenter", () => window.clearTimeout(closeTimer));
  preview.addEventListener("pointerleave", scheduleHide);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && owner) hide();
  });
  const follow = rafThrottle(() => {
    if (owner) placeNear(owner, preview, false);
  });
  window.addEventListener("scroll", follow, { passive: true });
  window.addEventListener("resize", follow, { passive: true });
  return (ref) => {
    ref.addEventListener("pointerenter", (e) => {
      if (e.pointerType === "mouse") scheduleShow(ref);
    });
    ref.addEventListener("pointerleave", (e) => {
      if (e.pointerType === "mouse") scheduleHide();
    });
    ref.addEventListener("focus", () => {
      if (ref.matches(":focus-visible")) show(ref);
    });
    ref.addEventListener("blur", scheduleHide);
    ref.addEventListener("click", hide);
  };
}

// ns-hugo-imp:/home/enoch/hugujun/themes/hugo-theme-icy/assets/js/features/footnotes.js
onContent(initFootnotes);

// ns-hugo-imp:/home/enoch/hugujun/themes/hugo-theme-icy/assets/js/modules/code-copy.js
var RESET_MS = 2e3;
var status = null;
async function copyText(text, button) {
  if (navigator.clipboard) return navigator.clipboard.writeText(text);
  const area = document.createElement("textarea");
  area.value = text;
  area.readOnly = true;
  area.style.cssText = "position:fixed;inset:0 auto auto 0;opacity:0";
  document.body.append(area);
  area.select();
  try {
    if (!document.execCommand("copy")) throw new Error("copy refused");
  } finally {
    area.remove();
    button.focus({ preventScroll: true });
  }
}
function initCodeCopy(root = document) {
  const buttons = claim(root, "[data-code-copy]", "copy");
  if (!buttons.length) return;
  if (!status) {
    status = document.createElement("span");
    status.className = "visually-hidden";
    status.setAttribute("role", "status");
    document.body.append(status);
  }
  for (const button of buttons) {
    const block = button.closest("[data-code-block]");
    let timer = 0;
    button.addEventListener("click", async () => {
      const code = block?.querySelector("pre code");
      if (!code) return;
      const clone = code.cloneNode(true);
      for (const el of clone.querySelectorAll(".ln, .lnt")) el.remove();
      const cells = block.querySelectorAll(".lntd:last-child code");
      const text = cells.length ? [...cells].map((c) => c.textContent).join("") : clone.textContent;
      let state;
      try {
        await copyText(text.replace(/\n$/, ""), button);
        state = "copied";
      } catch {
        state = "failed";
      }
      delete button.dataset.state;
      void button.offsetWidth;
      button.dataset.state = state;
      status.textContent = state === "copied" ? button.dataset.labelCopied : button.dataset.labelFailed;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        delete button.dataset.state;
        status.textContent = "";
      }, RESET_MS);
    });
    button.hidden = false;
  }
}

// ns-hugo-imp:/home/enoch/hugujun/themes/hugo-theme-icy/assets/js/features/code.js
onContent(initCodeCopy);
//# sourceMappingURL=g-article.js.map
