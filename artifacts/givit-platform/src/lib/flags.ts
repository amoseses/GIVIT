// Site-wide feature switches. Each is off unless its env var is exactly "true".

// AutoGift stays in the codebase but is hidden from the site for now: every
// link, menu item and prompt that leads to it checks this first. The routes
// (/concierge, /autogift/recommend) still load by direct URL for the team.
// It never buys or ships anything: it picks, reminds, and sends you to the
// retailer.
export const AUTOGIFT_VISIBLE = import.meta.env.VITE_ENABLE_AUTOGIFT === "true";
