import { useEffect } from "react";
import {
  magnetAt,
  petalCount,
  pointerRatio,
  scrollProgress,
  sectionProgress,
  SIGNATURE_EFFECTS,
  tiltAt,
} from "@/lib/signature-effects-rules";

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

type Petal = {
  x: number;
  y: number;
  size: number;
  speed: number;
  drift: number;
  phase: number;
  spin: number;
  angle: number;
  hue: 0 | 1;
};

/**
 * Decorative effects layered on top of the server-rendered page.
 * Everything here is optional: without JavaScript, or with reduced motion,
 * the page renders exactly as authored and all content stays visible.
 */
export function useSignatureEffects() {
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    let dispose = () => {};

    const start = () => {
      dispose();
      const cleanups: (() => void)[] = [];
      const listen = <E extends Event>(
        target: EventTarget,
        type: string,
        fn: (e: E) => void,
        opts?: AddEventListenerOptions,
      ) => {
        target.addEventListener(type, fn as EventListener, opts);
        cleanups.push(() => target.removeEventListener(type, fn as EventListener, opts));
      };
      dispose = () => {
        cleanups
          .splice(0)
          .reverse()
          .forEach((fn) => {
            try {
              fn();
            } catch {
              /* ignore */
            }
          });
      };

      try {
        // ── Active section in the menu (useful even with reduced motion) ──
        const navLinks = [
          ...document.querySelectorAll<HTMLAnchorElement>("header nav a[href^='#']"),
        ];
        const sections = navLinks
          .map((link) => document.getElementById(link.getAttribute("href")!.slice(1)))
          .filter((s): s is HTMLElement => !!s);
        if (sections.length && typeof IntersectionObserver !== "undefined") {
          const spy = new IntersectionObserver(
            (entries) => {
              for (const entry of entries) {
                if (!entry.isIntersecting) continue;
                const hash = `#${entry.target.id}`;
                navLinks.forEach((link) => {
                  if (link.getAttribute("href") === hash) link.setAttribute("data-active", "");
                  else link.removeAttribute("data-active");
                });
              }
            },
            { rootMargin: "-45% 0px -50% 0px" },
          );
          sections.forEach((s) => spy.observe(s));
          cleanups.push(() => {
            spy.disconnect();
            navLinks.forEach((l) => l.removeAttribute("data-active"));
          });
        }

        if (reduced.matches || !Element.prototype.animate) return;

        // ── Scroll-linked: gold progress bar + experience timeline ──
        const bar = document.querySelector<HTMLElement>("[data-scroll-progress]");
        const timelines = [...document.querySelectorAll<HTMLElement>("[data-timeline]")];
        let scrollFrame: number | undefined;
        const onScroll = () => {
          if (scrollFrame !== undefined) return;
          scrollFrame = requestAnimationFrame(() => {
            scrollFrame = undefined;
            const root = document.documentElement;
            if (bar)
              bar.style.transform = `scaleX(${scrollProgress(scrollY, root.scrollHeight, innerHeight)})`;
            for (const timeline of timelines) {
              const fill = timeline.querySelector<HTMLElement>("[data-timeline-fill]");
              if (!fill) continue;
              const rect = timeline.getBoundingClientRect();
              fill.style.transform = `scaleY(${sectionProgress(rect.top, rect.height, innerHeight)})`;
            }
          });
        };
        listen(window, "scroll", onScroll, { passive: true });
        listen(window, "resize", onScroll, { passive: true });
        onScroll();
        cleanups.push(() => {
          if (scrollFrame !== undefined) cancelAnimationFrame(scrollFrame);
          if (bar) bar.style.transform = "";
          timelines.forEach((t) => {
            const f = t.querySelector<HTMLElement>("[data-timeline-fill]");
            if (f) f.style.transform = "";
          });
        });

        // ── Hero headline: each line rises out of a soft blur ──
        if (scrollY < innerHeight * 0.5) {
          document.querySelectorAll<HTMLElement>("[data-hero-line]").forEach((line, i) => {
            const animation = line.animate(
              [
                { opacity: 0, filter: "blur(12px)", translate: "0 0.35em" },
                { opacity: 1, filter: "blur(0)", translate: "0 0" },
              ],
              {
                duration: SIGNATURE_EFFECTS.heroLineDuration,
                delay: 120 + i * SIGNATURE_EFFECTS.heroLineStagger,
                easing: EASE,
                fill: "backwards",
              },
            );
            animation.onfinish = () => animation.cancel();
            cleanups.push(() => animation.cancel());
          });
        }

        // ── Treatment photos open like a curtain when they scroll in ──
        if (typeof IntersectionObserver !== "undefined") {
          const curtains = new IntersectionObserver(
            (entries) => {
              let index = 0;
              for (const entry of entries) {
                if (!entry.isIntersecting) continue;
                curtains.unobserve(entry.target);
                const delay = index++ * 90;
                const frame = entry.target as HTMLElement;
                const open = frame.animate(
                  [
                    { clipPath: "inset(100% 0 0 0 round 1.5rem)" },
                    { clipPath: "inset(0 0 0 0 round 0)" },
                  ],
                  {
                    duration: SIGNATURE_EFFECTS.curtainDuration,
                    delay,
                    easing: EASE,
                    fill: "backwards",
                  },
                );
                open.onfinish = () => open.cancel();
                const img = frame.querySelector("img");
                const settle = img?.animate([{ scale: "1.18" }, { scale: "1" }], {
                  duration: SIGNATURE_EFFECTS.curtainDuration + 300,
                  delay,
                  easing: EASE,
                  fill: "backwards",
                });
                if (settle) settle.onfinish = () => settle.cancel();
                cleanups.push(() => {
                  open.cancel();
                  settle?.cancel();
                });
              }
            },
            { rootMargin: "0px 0px -10% 0px" },
          );
          document.querySelectorAll("[data-curtain]").forEach((el) => curtains.observe(el));
          cleanups.push(() => curtains.disconnect());
        }

        // ── Petals drifting across the hero ──
        const canvas = document.querySelector<HTMLCanvasElement>("[data-petals]");
        const ctx = canvas?.getContext("2d");
        if (canvas && ctx) {
          let petals: Petal[] = [];
          let width = 0,
            height = 0,
            raf: number | undefined,
            visible = true,
            last = 0;
          const resize = () => {
            const dpr = Math.min(2, devicePixelRatio || 1);
            width = canvas.clientWidth;
            height = canvas.clientHeight;
            canvas.width = Math.round(width * dpr);
            canvas.height = Math.round(height * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            const n = petalCount(innerWidth);
            petals = Array.from({ length: n }, () => ({
              x: Math.random() * width,
              y: Math.random() * height,
              size: 5 + Math.random() * 9,
              speed: 8 + Math.random() * 16,
              drift: 10 + Math.random() * 24,
              phase: Math.random() * Math.PI * 2,
              spin: (Math.random() - 0.5) * 0.8,
              angle: Math.random() * Math.PI * 2,
              hue: Math.random() < 0.6 ? 0 : 1,
            }));
          };
          const draw = (time: number) => {
            raf = undefined;
            const dt = last ? Math.min(0.05, (time - last) / 1000) : 0;
            last = time;
            ctx.clearRect(0, 0, width, height);
            for (const p of petals) {
              p.y += p.speed * dt;
              p.angle += p.spin * dt;
              const x = p.x + Math.sin((time / 1000) * 0.6 + p.phase) * p.drift;
              if (p.y - p.size > height) {
                p.y = -p.size * 2;
                p.x = Math.random() * width;
              }
              ctx.save();
              ctx.translate(x, p.y);
              ctx.rotate(p.angle);
              ctx.scale(1, 0.55 + 0.35 * Math.sin(time / 1000 + p.phase));
              const g = ctx.createRadialGradient(0, 0, 0, 0, 0, p.size);
              if (p.hue === 0) {
                g.addColorStop(0, "rgba(236, 150, 170, 0.55)");
                g.addColorStop(1, "rgba(236, 150, 170, 0)");
              } else {
                g.addColorStop(0, "rgba(222, 186, 110, 0.6)");
                g.addColorStop(1, "rgba(222, 186, 110, 0)");
              }
              ctx.fillStyle = g;
              ctx.beginPath();
              ctx.ellipse(0, 0, p.size, p.size * 0.6, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
            if (visible && !document.hidden) raf = requestAnimationFrame(draw);
          };
          const play = () => {
            if (raf === undefined && visible && !document.hidden) {
              last = 0;
              raf = requestAnimationFrame(draw);
            }
          };
          resize();
          const io = new IntersectionObserver(([e]) => {
            visible = e.isIntersecting;
            play();
          });
          io.observe(canvas);
          listen(window, "resize", resize, { passive: true });
          listen(document, "visibilitychange", play);
          canvas.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: 1600,
            easing: "ease-out",
            fill: "backwards",
          });
          play();
          cleanups.push(() => {
            io.disconnect();
            if (raf !== undefined) cancelAnimationFrame(raf);
            ctx.clearRect(0, 0, width, height);
          });
        }

        // ── Pointer-only touches: spotlight cards, tilting photos, magnetic buttons ──
        if (finePointer.matches) {
          const touched = new Set<HTMLElement>();
          let pointerFrame: number | undefined;
          let lastEvent: PointerEvent | undefined;
          const tilts = [...document.querySelectorAll<HTMLElement>("[data-tilt]")];
          const magnets = [...document.querySelectorAll<HTMLElement>("[data-magnetic]")];
          const activeTilt = new Set<HTMLElement>();
          const activeMagnet = new Set<HTMLElement>();

          const release = (el: HTMLElement) => {
            el.style.transition = "transform 700ms cubic-bezier(0.22, 1, 0.36, 1)";
            el.style.transform = "";
          };

          const apply = () => {
            pointerFrame = undefined;
            const e = lastEvent;
            if (!e) return;
            const target = e.target instanceof Element ? e.target : null;

            const card = target?.closest<HTMLElement>("[data-spotlight]");
            if (card) {
              const r = card.getBoundingClientRect();
              card.style.setProperty("--mx", `${e.clientX - r.left}px`);
              card.style.setProperty("--my", `${e.clientY - r.top}px`);
              touched.add(card);
            }

            const tilt = target?.closest<HTMLElement>("[data-tilt]");
            for (const el of activeTilt)
              if (el !== tilt) {
                release(el);
                activeTilt.delete(el);
              }
            if (tilt) {
              const { rx, ry } = pointerRatio(e.clientX, e.clientY, tilt.getBoundingClientRect());
              const { rotateX, rotateY } = tiltAt(rx, ry);
              tilt.style.transition = "transform 200ms ease-out";
              tilt.style.transform = `perspective(1100px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg)`;
              activeTilt.add(tilt);
            }

            const magnet = target?.closest<HTMLElement>("[data-magnetic]");
            for (const el of activeMagnet)
              if (el !== magnet) {
                release(el);
                activeMagnet.delete(el);
              }
            if (magnet) {
              const { rx, ry } = pointerRatio(e.clientX, e.clientY, magnet.getBoundingClientRect());
              const { x, y } = magnetAt(rx, ry);
              magnet.style.transition = "transform 150ms ease-out";
              magnet.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
              activeMagnet.add(magnet);
            }
          };

          listen(
            document,
            "pointermove",
            (e: PointerEvent) => {
              lastEvent = e;
              if (pointerFrame === undefined) pointerFrame = requestAnimationFrame(apply);
            },
            { passive: true },
          );
          listen(document, "pointerleave", () => {
            activeTilt.forEach(release);
            activeTilt.clear();
            activeMagnet.forEach(release);
            activeMagnet.clear();
          });
          cleanups.push(() => {
            if (pointerFrame !== undefined) cancelAnimationFrame(pointerFrame);
            touched.forEach((el) => {
              el.style.removeProperty("--mx");
              el.style.removeProperty("--my");
            });
            [...tilts, ...magnets].forEach((el) => {
              el.style.transform = "";
              el.style.transition = "";
            });
          });
        }
      } catch {
        dispose();
      }
    };

    start();
    reduced.addEventListener("change", start);
    finePointer.addEventListener("change", start);
    return () => {
      dispose();
      reduced.removeEventListener("change", start);
      finePointer.removeEventListener("change", start);
    };
  }, []);
}
