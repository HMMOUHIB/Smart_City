// Motion rules in one place (spec: 150-200 ms press, 200-300 ms panels, <= 600 ms entrances,
// ease-out to enter, ease-in to leave, springs for drag, 30-50 ms stagger).
export const DURATION = { fast: 0.16, base: 0.24, slow: 0.5 };
export const EASE_OUT = [0.22, 1, 0.36, 1];
export const EASE_IN = [0.4, 0, 1, 1];
export const SPRING = { type: 'spring', stiffness: 420, damping: 34, mass: 0.8 };

export const fadeUp = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: DURATION.base, ease: EASE_OUT } },
  exit: { opacity: 0, y: -6, transition: { duration: DURATION.fast, ease: EASE_IN } },
};

export const stagger = (step = 0.04) => ({
  hidden: {},
  show: { transition: { staggerChildren: step } },
});

// Reduced motion: fade only.
export const fadeOnly = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: DURATION.fast } },
  exit: { opacity: 0, transition: { duration: DURATION.fast } },
};
