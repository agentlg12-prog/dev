export const scrollToSection = (
  section: string,
  options: { behavior?: ScrollBehavior; offset?: number } = {},
) => {
  const { behavior = "smooth", offset = 0 } = options;
  const element = document.querySelector(`[data-section="${section}"]`) as HTMLElement | null;

  if (!element) return false;

  const top = Math.max(0, window.scrollY + element.getBoundingClientRect().top - offset);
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