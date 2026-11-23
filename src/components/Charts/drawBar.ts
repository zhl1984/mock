import type { ObjectDirective } from "vue";

const observers = new WeakMap<HTMLElement, IntersectionObserver>();

/** 轨道保持可见，首次进入视口时统一展开堆叠色段。 */
export const vDrawBar: ObjectDirective<HTMLElement> = {
  mounted(el) {
    if (
      typeof IntersectionObserver === "undefined" ||
      globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    )
      return;

    el.classList.add("chart-draw-bar--waiting");
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      el.classList.remove("chart-draw-bar--waiting");
      el.classList.add("chart-draw-bar--playing");
      observer.disconnect();
      observers.delete(el);
    });
    observers.set(el, observer);
    observer.observe(el);
  },
  unmounted(el) {
    observers.get(el)?.disconnect();
    observers.delete(el);
  },
};
