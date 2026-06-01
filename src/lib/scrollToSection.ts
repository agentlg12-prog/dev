// Height of the sticky/fixed site header, so scrolled-to sections land fully
// below it instead of being hidden behind it (e.g. the Token banner on mobile).
const getStickyHeaderHeight = (): number => {
  const header = document.querySelector("header");
  if (!header) return 0;
  const position = window.getComputedStyle(header).position;
  if (position !== "sticky" && position !== "fixed") return 0;
  // Use the top bar only: on mobile an expanded nav menu adds extra height
  // that should not count toward the scroll offset.
  const bar = (header.firstElementChild as HTMLElement | null) ?? header;
  return bar.getBoundingClientRect().height;
};

export const scrollToSection = (
  section: string,
  options: { behavior?: ScrollBehavior; offset?: number } = {},
) => {
  const { behavior = "smooth", offset = 0 } = options;
  const element = document.querySelector(`[data-section="${section}"]`) as HTMLElement | null;

  if (!element) return false;

  const headerHeight = getStickyHeaderHeight();
  const top = Math.max(
    0,
    window.scrollY + element.getBoundingClientRect().top - offset - headerHeight,
  );
  window.scrollTo({ top, behavior });
  return true;
};

export const scrollToSectionWithRetry = (
  section: string,
  options: { attempts?: number; interval?: number; behavior?: ScrollBehavior; offset?: number } = {},
) => {
  const { attempts = 24, interval = 100, behavior = "smooth", offset = 0 } = options;
  let currentAttempt = 0;

  const tryScroll = () => {
    if (scrollToSection(section, { behavior, offset })) return;
    if (currentAttempt >= attempts) return;

    currentAttempt += 1;
    window.setTimeout(tryScroll, interval);
  };

  tryScroll();
};