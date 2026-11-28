/* Page transition, between nightfang.de and moonbite.nightfang.de and between pages of the same site (e.g. Privacy).
   Leaving: a bat flies head first from the bottom left to the top right, and night follows it across the page
   along a soft diagonal edge. Arriving (only right after such a hop): the page opens at night and the bat flies
   back, top right to bottom left, uncovering the page behind it. Loaded in <head> so the arrival cover is up before the first paint. Off for reduced motion. */
(() => {
  const SITES = ["https://nightfang.de", "https://moonbite.nightfang.de",
                 "http://localhost:8001", "http://localhost:8002"]; /* the last two: local preview (scripts/serve.py) */
  const sister = (url) => {
    try { const o = new URL(url, location.href).origin; return o !== location.origin && SITES.includes(o); } catch { return false; }
  };
  /* same site: another page (not just a #section on this one), except /support/, which forwards straight to Discord */
  const sibling = (url) => {
    try {
      const u = new URL(url, location.href);
      return u.origin === location.origin && u.pathname !== location.pathname && !u.pathname.startsWith("/support");
    } catch { return false; }
  };
  /* within one site we leave a note in sessionStorage (shared by its pages, not by the other site, which uses the referrer) */
  const NOTE = "hop-to";
  const note = { set(href) { try { sessionStorage.setItem(NOTE, JSON.stringify({ href, at: Date.now() })); } catch {} },
                 take() { try { const v = JSON.parse(sessionStorage.getItem(NOTE) || "null"); sessionStorage.removeItem(NOTE);
                                return v && v.href === location.href && Date.now() - v.at < 8000; } catch { return false; } } };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const root = document.documentElement;
  const BAT = "M48 14 L44 6 L42 15 Q30 4 6 12 Q16 18 16 28 Q26 22 32 32 Q38 24 48 34 Q58 24 64 32 Q70 22 80 28 Q80 18 92 12 Q66 4 54 15 L52 6 Z";

  function makeBat() {
    const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "hop-bat"); svg.setAttribute("viewBox", "-12 -24 120 96"); svg.setAttribute("aria-hidden", "true");
    const part = (clip, cls) => {
      const g = document.createElementNS(ns, "g"), path = document.createElementNS(ns, "path"), cp = document.createElementNS(ns, "clipPath"), r = document.createElementNS(ns, "rect");
      const id = "hop-clip-" + Math.random().toString(36).slice(2);
      cp.id = id; [["x", clip[0]], ["y", -24], ["width", clip[1]], ["height", 96]].forEach(([k, v]) => r.setAttribute(k, v)); cp.append(r);
      path.setAttribute("d", BAT); path.setAttribute("fill", "#6a3fd6"); path.setAttribute("stroke", "#1a1030"); path.setAttribute("stroke-width", "3.5"); path.setAttribute("stroke-linejoin", "round");
      path.setAttribute("clip-path", `url(#${id})`);
      if (cls) g.setAttribute("class", cls);
      g.append(cp, path); svg.append(g);
    };
    part([-12, 56], "wing wing--l"); part([52, 56], "wing wing--r"); part([41, 14], "");
    /* drawn at full size (not scaled up from 96px), so it stays crisp: about 40% of the shorter side of the window */
    const w = Math.max(180, Math.min(innerWidth, innerHeight) * .4), h = w * 96 / 120;
    Object.assign(svg.style, { width: `${w}px`, height: `${h}px`, margin: `${-h / 2}px 0 0 ${-w / 2}px` });
    document.body.append(svg);
    return svg;
  }
  const place = (x, y, s, r = 0) => `translate(${x}px, ${y}px) rotate(${r}deg) scale(${s})`;
  /* a smooth curved flight: sample a quadratic curve into many keyframes (no sharp turns), with the bat's head
     always pointing the way it flies. Also returns the points, so the night line can follow the bat. */
  function flight(a, c, b, s0, s1, n = 30) {
    const pts = [], frames = [];
    for (let k = 0; k <= n; k++) {
      const t = k / n, u = 1 - t;
      const x = u * u * a.x + 2 * u * t * c.x + t * t * b.x, y = u * u * a.y + 2 * u * t * c.y + t * t * b.y;
      const dx = 2 * u * (c.x - a.x) + 2 * t * (b.x - c.x), dy = 2 * u * (c.y - a.y) + 2 * t * (b.y - c.y);
      const rot = Math.atan2(dy, dx) * 180 / Math.PI + 90; /* the drawing's head points up (-90°) */
      pts.push({ x, y }); frames.push({ transform: place(x, y, s0 + (s1 - s0) * t, rot) });
    }
    return { frames, pts };
  }
  /* the night line: a huge soft-edged band, turned square to the flight, whose edge rides just behind the bat.
     night: "behind" fills in night where the bat has been (leaving); "ahead" keeps night where it's going (arriving). */
  function sweep(pts, a, b, night) {
    const D = Math.hypot(innerWidth, innerHeight), cx = innerWidth / 2, cy = innerHeight / 2;
    const ang = Math.atan2(b.y - a.y, b.x - a.x), ux = Math.cos(ang), uy = Math.sin(ang), lag = big() * .3;
    const el = document.createElement("div");
    el.className = "hop-sweep hop-sweep--" + night;
    Object.assign(el.style, { width: `${4 * D}px`, height: `${2 * D}px`, left: `${cx - 2 * D}px`, top: `${cy - D}px` });
    const frames = pts.map((p) => ({ transform: `rotate(${ang}rad) translateX(${(p.x - cx) * ux + (p.y - cy) * uy - lag}px)` }));
    document.body.append(el);
    return { el, frames };
  }
  /* the corners just off screen, and a bend so the bat flies a gentle arc rather than a ruler-straight diagonal */
  const big = () => Math.max(180, Math.min(innerWidth, innerHeight) * .4) * .5; /* half the bat, so it starts and ends fully off screen */
  const lowLeft = () => ({ x: -big(), y: innerHeight + big() * .6 }), highRight = () => ({ x: innerWidth + big(), y: -big() * .6 });
  const bend = () => ({ x: innerWidth * .42, y: innerHeight * .62 });

  /* arriving */
  const how = performance.getEntriesByType?.("navigation")[0]?.type ?? "navigate"; /* not on reload or Back */
  const fromSibling = note.take(); /* always read (and clear) the note */
  if (how === "navigate" && (fromSibling || (document.referrer && sister(document.referrer)))) {
    root.classList.add("hop-in");
    const go = () => {
      const from = highRight(), to = lowLeft(), { frames, pts } = flight(from, bend(), to, .85, 1.1);
      const night = sweep(pts, from, to, "ahead"), bat = makeBat();
      const timing = { duration: 1400, easing: "cubic-bezier(.4, 0, .6, 1)", fill: "forwards" };
      night.el.animate(night.frames, timing);
      root.classList.remove("hop-in"); /* the sweep takes over from the plain cover */
      bat.animate(frames, timing).finished.then(() => { bat.remove(); night.el.remove(); });
    };
    document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", go) : go();
  }

  /* leaving */
  let cover = null, bat = null;
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest("a[href]");
    if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download") || !(sister(a.href) || sibling(a.href))) return;
    e.preventDefault();
    cover?.remove(); bat?.remove();
    const from = lowLeft(), to = highRight(), { frames, pts } = flight(from, bend(), to, 1.1, .85);
    const night = sweep(pts, from, to, "behind"); cover = night.el; bat = makeBat();
    const timing = { duration: 1300, easing: "cubic-bezier(.4, 0, .6, 1)", fill: "forwards" };
    cover.animate(night.frames, timing);
    if (sibling(a.href)) note.set(new URL(a.href, location.href).href);
    bat.animate(frames, timing).finished.then(() => location.assign(a.href));
  });
  /* coming back with the Back button can restore this page from cache, cover and all: clear it */
  addEventListener("pageshow", (e) => { if (e.persisted) { cover?.remove(); bat?.remove(); cover = bat = null; root.classList.remove("hop-in"); } });
})();
