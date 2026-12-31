export const launchTiers = [
  {
    id: "standard",
    name: "Standard Queue",
    price: "$0",
    amount: 0,
    blurb: "Standard review queue (estimated 4–8 weeks).",
  },
  {
    id: "fast-track",
    name: "Skip the Queue",
    price: "$19 one-time",
    amount: 1900,
    blurb: "Priority review & live publication within hours + instant active status (skip the 4–8 week standard queue).",
  },
  {
    id: "pinned",
    name: "Homepage Pinned Spot",
    price: "$49 / 30 days",
    amount: 4900,
    blurb: "Everything in Skip the Queue + pinned at the top of the homepage & right sidebar for 30 days.",
  },
] as const;

export type LaunchTierId = (typeof launchTiers)[number]["id"];
