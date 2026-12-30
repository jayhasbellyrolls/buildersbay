export const launchTiers = [
  {
    id: "standard",
    name: "Standard Queue",
    price: "$0",
    amount: 0,
    blurb: "Standard directory listing. Current estimated review wait: 4–6 weeks due to high submission volume.",
  },
  {
    id: "fast-track",
    name: "Skip the Queue",
    price: "$19 one-time",
    amount: 1900,
    blurb: "Reviewed & published within a few hours + permanent profile page & structured listing + AI/JSON-LD schema.",
  },
  {
    id: "pinned",
    name: "Homepage Pinned Spot",
    price: "$49 / 30 days",
    amount: 4900,
    blurb: "Everything in Skip the Queue + pinned in the Featured section at the top of the homepage.",
  },
] as const;

export type LaunchTierId = (typeof launchTiers)[number]["id"];
