// Hand-drawn icon set for the city: real street objects (a cracked pipe, a wheelie bin, a bus shelter...),
// drawn on a 24 px grid with square caps and mitred joins, and one "lit" part filled at low opacity.
// That technical-drawing look is deliberate: it keeps the app away from the generic rounded icon packs.
// Every icon takes the usual SVG props (className, aria-hidden...) and follows currentColor.

function Svg({ children, size = 24, strokeWidth = 1.6, className, title, ...props }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="square"
      strokeLinejoin="miter"
      className={className}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
      {...props}
    >
      {title ? <title>{title}</title> : null}
      {children}
    </svg>
  );
}

const lit = { fill: 'currentColor', fillOpacity: 0.22, stroke: 'none' };
const solid = { fill: 'currentColor', stroke: 'none' };

/* ---------- categories ---------- */

export const IconWaterLeak = (p) => (
  <Svg {...p}>
    <path d="M2 5h9a4 4 0 0 1 4 4v3" />
    <path d="M2 8.5h8a1.5 1.5 0 0 1 1.5 1.5v2" />
    <path d="M10 12h6.5v2.2H10z" />
    <path d="M12.6 14.4l-.7 1.3 1 .6-.6 1.1" strokeWidth="1.2" />
    <path d="M14.2 16.8c-1.1 1.5-1.7 2.5-1.7 3.3a1.7 1.7 0 0 0 3.4 0c0-.8-.6-1.8-1.7-3.3z" {...solid} />
    <circle cx="18.3" cy="19.6" r="0.95" {...solid} />
    <circle cx="17.2" cy="16.4" r="0.6" {...solid} />
  </Svg>
);

export const IconTraffic = (p) => (
  <Svg {...p}>
    <path d="M9 2.5h6v12.5H9z" />
    <circle cx="12" cy="5.4" r="1.35" {...solid} />
    <circle cx="12" cy="8.75" r="1.35" />
    <circle cx="12" cy="12.1" r="1.35" />
    <path d="M9 4.2L6.5 5.2M9 7.6L6.5 8.6M15 4.2l2.5 1M15 7.6l2.5 1" strokeWidth="1.2" />
    <path d="M12 15v6M9 21.5h6" />
  </Svg>
);

export const IconRoad = (p) => (
  <Svg {...p}>
    <path d="M3.5 21.5L9 2.5M20.5 21.5L15 2.5" />
    <path d="M12 3.5v1.6M12 8v1.8" />
    <ellipse cx="12" cy="16.6" rx="3.9" ry="1.9" {...lit} />
    <ellipse cx="12" cy="16.6" rx="3.9" ry="1.9" />
    <path d="M8.3 17.2l-1.6-.9M15.7 17.1l1.9 1.2M12 18.5v2" strokeWidth="1.2" />
  </Svg>
);

export const IconInfrastructure = (p) => (
  <Svg {...p}>
    <path d="M2.5 6.5L21.5 4.5" />
    <path d="M5 6.3V20.5M19 4.8v15.7" />
    <path d="M7.5 8.5h9v6.5h-9z" {...lit} />
    <path d="M7.5 8.5h9v6.5h-9z" />
    <path d="M11 8.5l1.6 2.6-1.4 1.3 1.8 2.6" strokeWidth="1.2" />
    <path d="M7.5 18h9M2 20.5h20" />
  </Svg>
);

export const IconWaste = (p) => (
  <Svg {...p}>
    <path d="M6 8.5h12l-1.3 11H7.3z" />
    <path d="M5 6.5h14v2H5z" />
    <path d="M10 11.5v5.5M14 11.5v5.5" strokeWidth="1.2" />
    <circle cx="8.6" cy="20.9" r="1.1" />
    <path d="M9 6.5c.4-2.2 1.9-3.6 3.6-3.6 1.4 0 2.6.9 3 2.3l.4 1.3z" {...lit} />
    <path d="M9 6.5c.4-2.2 1.9-3.6 3.6-3.6 1.4 0 2.6.9 3 2.3" />
  </Svg>
);

export const IconStreetlight = (p) => (
  <Svg {...p}>
    <path d="M7 21.5V7.5a3.5 3.5 0 0 1 3.5-3.5H15" />
    <path d="M13.5 4h6l-1.3 2.6h-3.4z" {...solid} />
    <path d="M14.6 9.3l-1.3 2.6M16.8 9.5v3M19 9.3l1.3 2.6" strokeWidth="1.2" />
    <path d="M14.5 6.6l-2.5 6h9.6l-2.4-6z" {...lit} />
    <path d="M4.5 21.5h5" />
  </Svg>
);

export const IconUnknown = (p) => (
  <Svg {...p}>
    <path d="M12 2.5l9.5 9.5-9.5 9.5L2.5 12z" />
    <path d="M9.8 9.6a2.3 2.3 0 1 1 3 2.2c-.6.2-.8.6-.8 1.2v.6" />
    <circle cx="12" cy="16.4" r="0.9" {...solid} />
  </Svg>
);


/* ---------- navigation and actions ---------- */

/** Map pin with a plus: "signaler". */
export const IconReport = (p) => (
  <Svg {...p}>
    <path d="M12 21.5s-7-7.2-7-12.2a7 7 0 0 1 14 0c0 5-7 12.2-7 12.2z" />
    <path d="M12 6.3v6M9 9.3h6" />
  </Svg>
);

/** A case folder with a pin on it: "mes incidents". */
export const IconCases = (p) => (
  <Svg {...p}>
    <path d="M2.5 6.5h7l2 2h10v12h-19z" />
    <path d="M2.5 11h19" {...{ strokeWidth: 1.2 }} />
    <path d="M15.5 14.2a2 2 0 1 1 4 0c0 1.4-2 3.4-2 3.4s-2-2-2-3.4z" {...lit} />
    <path d="M15.5 14.2a2 2 0 1 1 4 0c0 1.4-2 3.4-2 3.4s-2-2-2-3.4z" />
  </Svg>
);

/** Municipal loudspeaker: notifications. */
export const IconAnnounce = (p) => (
  <Svg {...p}>
    <path d="M3 9.5h3.5L15 4.5v15l-8.5-5H3z" />
    <path d="M6.5 9.5v5" />
    <path d="M7 14.5l1.3 5h2.4l-1-4.2" />
    <path d="M18 9a4 4 0 0 1 0 6M20.2 6.6a7.4 7.4 0 0 1 0 10.8" strokeWidth="1.3" />
  </Svg>
);

/** Board with columns of different depth, one card moving. */
export const IconBoard = (p) => (
  <Svg {...p}>
    <path d="M2.5 3.5h19v17h-19z" />
    <path d="M8.8 3.5v17M15.2 3.5v17" strokeWidth="1.2" />
    <path d="M4.2 6h3v3.5h-3zM4.2 11h3v2.5h-3zM10.5 6h3v5h-3z" {...lit} />
    <path d="M17 9.5h3v3h-3z" {...solid} />
  </Svg>
);

/** Radar dial: the city dashboard. */
export const IconRadar = (p) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9.5" />
    <circle cx="12" cy="12" r="5.5" strokeWidth="1.2" />
    <path d="M12 12L18.6 5.2" />
    <path d="M12 12L18.6 5.2A9.5 9.5 0 0 1 21.5 12z" {...lit} />
    <circle cx="8.4" cy="15" r="1.1" {...solid} />
    <circle cx="15.8" cy="8.2" r="0.8" {...solid} />
  </Svg>
);

/** Two ID badges: users. */
export const IconBadges = (p) => (
  <Svg {...p}>
    <path d="M7.5 5.5h11v14h-11z" />
    <path d="M5.5 8v13.5h11" strokeWidth="1.2" />
    <circle cx="13" cy="10.5" r="2" {...lit} />
    <circle cx="13" cy="10.5" r="2" />
    <path d="M10 16.5c.6-1.5 1.7-2.2 3-2.2s2.4.7 3 2.2" />
    <path d="M11.5 3.5h3" />
  </Svg>
);

/** Street sign plates: categories. */
export const IconSigns = (p) => (
  <Svg {...p}>
    <path d="M12 2.5v19M8.5 21.5h7" />
    <path d="M12 4h8l1.8 2.2L20 8.4h-8z" {...lit} />
    <path d="M12 4h8l1.8 2.2L20 8.4h-8z" />
    <path d="M12 10.5H4.5L2.7 12.7l1.8 2.2H12z" />
  </Svg>
);

/** Satellite crosshair: locate me. */
export const IconLocate = (p) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="6.5" />
    <circle cx="12" cy="12" r="2.2" {...solid} />
    <path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4" />
  </Svg>
);

/** Camera with a city in the lens: add a photo. */
export const IconPhoto = (p) => (
  <Svg {...p}>
    <path d="M2.5 7h4l1.6-2.5h7.8L17.5 7h4v13h-19z" />
    <circle cx="12" cy="13.3" r="4.2" />
    <path d="M9.6 15.2v-1.7h1.3v-1.6h1.6v1h1.2v2.3" strokeWidth="1.1" />
  </Svg>
);

/** Two pins joining: merge / join a report. */
export const IconJoin = (p) => (
  <Svg {...p}>
    <path d="M7 11.5s-4-4.1-4-7a4 4 0 0 1 8 0c0 2.9-4 7-4 7z" />
    <path d="M17 11.5s-4-4.1-4-7a4 4 0 0 1 8 0c0 2.9-4 7-4 7z" {...lit} />
    <path d="M17 11.5s-4-4.1-4-7a4 4 0 0 1 8 0c0 2.9-4 7-4 7z" />
    <path d="M7 11.5c0 4.5 2.2 6 5 6s5-1.5 5-6M12 17.5v4" />
  </Svg>
);

/** Wrench over a road: work in progress / operator. */
export const IconWorks = (p) => (
  <Svg {...p}>
    <path d="M14.5 3.2a4.2 4.2 0 0 0-4.6 5.6L3 15.7 5.3 18l6.9-6.9a4.2 4.2 0 0 0 5.6-4.6l-2.6 2.6-2.4-.6-.6-2.4z" />
    <path d="M13 21.5h8.5M16 18.5h2.5" />
  </Svg>
);

/** Checked plate: resolved. */
export const IconResolved = (p) => (
  <Svg {...p}>
    <path d="M12 2.5l8 3v6.2c0 4.6-3.3 8.3-8 9.8-4.7-1.5-8-5.2-8-9.8V5.5z" {...lit} />
    <path d="M12 2.5l8 3v6.2c0 4.6-3.3 8.3-8 9.8-4.7-1.5-8-5.2-8-9.8V5.5z" />
    <path d="M8.3 12.2l2.6 2.6 5-5.2" />
  </Svg>
);

/** Hourglass with a dot: average delay. */
export const IconDelay = (p) => (
  <Svg {...p}>
    <path d="M6 2.5h12M6 21.5h12" />
    <path d="M7.5 2.5c0 4.5 4.5 5.5 4.5 9.5s-4.5 5-4.5 9.5M16.5 2.5c0 4.5-4.5 5.5-4.5 9.5s4.5 5 4.5 9.5" />
    <path d="M9 21.5c.5-2 1.6-3 3-3s2.5 1 3 3z" {...solid} />
  </Svg>
);

/** City districts outline: zones covered. */
export const IconDistricts = (p) => (
  <Svg {...p}>
    <path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z" />
    <path d="M9 3v15M15 6v15" strokeWidth="1.2" />
    <path d="M9 3l6 3v15l-6-3z" {...lit} />
  </Svg>
);

/** People talking about a place: citizen reports. */
export const IconVoices = (p) => (
  <Svg {...p}>
    <path d="M2.5 4.5h12v8h-6l-3.5 3v-3H2.5z" />
    <path d="M17 8.5h4.5v8H19v3l-3.5-3h-4v-1.8" {...lit} />
    <path d="M17 8.5h4.5v8H19v3l-3.5-3h-4v-1.8" />
    <path d="M5.5 8.5h6" strokeWidth="1.2" />
  </Svg>
);

/** Exit door: sign out. */
export const IconExit = (p) => (
  <Svg {...p}>
    <path d="M13.5 3.5h-9v17h9" />
    <path d="M10 12h11M17.5 8.5L21 12l-3.5 3.5" />
  </Svg>
);
