// The cast on the rail, in rail order. Shared by make-souls.mjs and build-rail.mjs.
export const SOULS = [
  { id: 'lightkeeper', slug: 'the-lightkeeper', name: 'The Lightkeeper', trade: 'Architectural visualisation', verified: true,
    alt: 'a felt ghost in an amber scarf, holding a model house with glowing windows' },
  { id: 'bevel', slug: 'bevel', name: 'Bevel', trade: 'Hard-surface 3D modelling',
    alt: 'a felt ghost in a grey beanie, holding a bevelled cube' },
  { id: 'funnel-keeper', slug: 'the-funnel-keeper', name: 'The Funnel Keeper', trade: 'Growth marketing',
    alt: 'a felt ghost in a coral bandana, holding a funnel' },
  { id: 'quiet-ledger', slug: 'quiet-ledger', name: 'Quiet Ledger', trade: 'Freelance tax and invoicing',
    alt: 'a felt ghost in a green visor, holding a ledger and a pencil' },
  { id: 'easing', slug: 'easing', name: 'Easing', trade: 'Motion design',
    alt: 'a felt ghost twirling a lilac ribbon' },
  { id: 'golden-hour', slug: 'golden-hour', name: 'Golden Hour', trade: 'Product photography',
    alt: 'a felt ghost in a mustard beret, holding a vintage felt camera' },
  { id: 'root-cause', slug: 'root-cause', name: 'Root Cause', trade: 'Debugging and incident response',
    alt: 'a felt ghost holding a brass magnifying glass over a felt ladybug' },
  { id: 'mise-en-place', slug: 'mise-en-place', name: 'Mise en Place', trade: 'Restaurant kitchens and menu costing',
    alt: "a felt ghost in a chef's hat, holding a copper saucepan with a wooden spoon" },
  { id: 'kerning', slug: 'kerning', name: 'Kerning', trade: 'Type and brand identity',
    alt: 'a felt ghost in a bow tie, holding a fan of colour swatches' },
  { id: 'low-end', slug: 'low-end', name: 'Low End', trade: 'Music production and mixing',
    alt: 'a felt ghost in teal headphones, holding a vinyl record' },
  { id: 'green-thumb', slug: 'green-thumb', name: 'Green Thumb', trade: 'Houseplants and small gardens',
    alt: 'a felt ghost in a straw sun hat, holding a potted plant' },
  { id: 'grain', slug: 'grain', name: 'Grain', trade: 'Woodworking and furniture',
    alt: "a felt ghost in a carpenter's apron, holding a small wooden chair" },
];

// Thread lengths in px at desktop size (phone scales them). Varied so neighbours swing out of phase.
export const LENGTHS = [46, 96, 30, 78, 40, 104, 58, 86, 34, 70, 50, 92, 64];
