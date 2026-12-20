'use strict';

/**
 * Seed script — populates every table with the data from the frontend's
 * static TypeScript files, translated verbatim to plain JavaScript.
 *
 * Run ONCE after migration:  npm run seed
 * Safe to re-run:  all inserts use INSERT IGNORE so duplicates are skipped.
 */

require('dotenv').config();
const bcrypt = require('bcryptjs');
const { pool, testConnection } = require('./connection');

// ═══════════════════════════════════════════════════════════════════════════════
//  DATA — mirrors data/gemstones.ts and data/site.ts exactly
// ═══════════════════════════════════════════════════════════════════════════════

// ── Gem Groups ────────────────────────────────────────────────────────────────
const GEM_GROUPS = [
  {
    id: 'zodiac', slug: 'zodiac', sort_order: 0,
    title: 'Zodiac Stones (Rashi Ratna)',
    tagline: 'Traditional birthstones of Vedic astrology',
    description: 'Explore gemstones traditionally associated with planetary influences in Vedic astrology.',
    image_gem: 'Blue Sapphire',
    hero_prompt: 'Traditional Vedic astrology gemstones arranged around a golden zodiac wheel on a dark background, luxury photography',
    items: [
      'Blue Sapphire (Neelam Stone)', 'Cats Eye', 'Emerald (Panna Stone)',
      'Hessonite (Gomed Stone)', 'Pearl (Moti)', 'Ruby (Manik Stone)',
      'Red Coral (Moonga)', 'White Sapphire', 'Yellow Sapphire (Pukhraj Stone)',
    ],
  },
  {
    id: 'vedic', slug: 'vedic', sort_order: 1,
    title: 'Popular Vedic Gems',
    tagline: 'Celebrated stones of culture and symbolism',
    description: 'Discover gemstones celebrated for their natural beauty, cultural significance and traditional symbolism.',
    image_gem: 'Amethyst',
    hero_prompt: 'Colourful assorted loose gemstones in a shallow dish on dark velvet, luxury jewellery photography',
    items: [
      'Amethyst', 'Citrine (Sunela)', 'Fire Opal', 'Garnet', 'Iolite (Neeli)',
      'Navratna', 'Opal', 'Peridot', 'Pitambari Neelam', 'Turquoise',
      'White Coral', 'Yellow Topaz', 'Zircon',
    ],
  },
  {
    id: 'exclusive', slug: 'exclusive', sort_order: 2,
    title: 'Exclusive Gemstones',
    tagline: 'Rare varieties of exceptional character',
    description: 'Exceptional varieties valued for their colour, rarity, origin and distinctive character.',
    image_gem: 'Colombian Emerald',
    hero_prompt: 'A rare high-end faceted emerald and sapphire duo on a black background, cinematic luxury gem photography',
    items: [
      'Alexandrite', 'Burmese Ruby', 'Colombian Emerald', 'Cornflower Blue Sapphire',
      'Kashmir Blue Sapphire', 'No Oil Emerald', 'Panjshir Emerald',
      'Padparadscha Sapphire', 'Paraiba Tourmaline', 'Pigeon Blood Ruby',
      'Pink Sapphire', 'Royal Blue Sapphire', 'Tanzanite', 'Vivid Green Emerald',
    ],
  },
  {
    id: 'other', slug: 'other', sort_order: 3,
    title: 'Other Gemstones',
    tagline: 'A diverse world of colour and character',
    description: 'Explore a diverse world of fascinating gemstones, colours and natural patterns.',
    image_gem: 'Aquamarine',
    hero_prompt: 'An assortment of colourful semi-precious gemstones including aquamarine and moonstone on dark velvet',
    items: [
      'Amber', 'Ametrine', 'Aquamarine', 'Blue Topaz', 'Kyanite',
      'Lapis Lazuli', 'Moldavite', 'Moonstone', 'Star Ruby',
      'Tourmaline', 'Spinel', 'Blue Zircon',
    ],
  },
];

// ── Lookup tables (from data/gemstones.ts) ────────────────────────────────────
const COLOR_BY_NAME = {
  'Blue Sapphire': 'blue', 'Kashmir Blue Sapphire': 'blue', 'Cornflower Blue Sapphire': 'blue',
  'Royal Blue Sapphire': 'blue', 'White Sapphire': 'blue', 'Yellow Sapphire': 'yellow',
  'Pitambari Neelam': 'yellow', 'Yellow Topaz': 'yellow', 'Citrine': 'yellow',
  'Hessonite': 'yellow', 'Cats Eye': 'yellow', 'Padparadscha Sapphire': 'yellow',
  'Amber': 'yellow', 'Ruby': 'ruby', 'Burmese Ruby': 'ruby', 'Pigeon Blood Ruby': 'ruby',
  'Star Ruby': 'ruby', 'Pink Sapphire': 'ruby', 'Garnet': 'ruby', 'Spinel': 'ruby',
  'Red Coral': 'ruby', 'Emerald': 'emerald', 'Colombian Emerald': 'emerald',
  'No Oil Emerald': 'emerald', 'Panjshir Emerald': 'emerald', 'Vivid Green Emerald': 'emerald',
  'Peridot': 'emerald', 'Tourmaline': 'emerald', 'Moldavite': 'emerald',
  'Alexandrite': 'emerald', 'Amethyst': 'purple', 'Iolite': 'purple',
  'Tanzanite': 'purple', 'Ametrine': 'purple', 'Aquamarine': 'aqua', 'Turquoise': 'aqua',
  'Paraiba Tourmaline': 'aqua', 'Pearl': 'opal', 'Fire Opal': 'opal',
  'Moonstone': 'opal', 'White Coral': 'opal', 'Kyanite': 'blue', 'Blue Topaz': 'blue',
  'Zircon': 'blue', 'Blue Zircon': 'blue', 'Lapis Lazuli': 'blue',
};

const COLOR_ORDER = ['blue', 'emerald', 'ruby', 'yellow', 'purple', 'opal', 'aqua'];

const ORIGIN_BY_NAME = {
  'Blue Sapphire': 'Sri Lanka, Madagascar, Myanmar', 'White Sapphire': 'Sri Lanka',
  'Yellow Sapphire': 'Sri Lanka, Thailand', 'Pink Sapphire': 'Sri Lanka, Madagascar',
  'Padparadscha Sapphire': 'Sri Lanka', 'Kashmir Blue Sapphire': 'Kashmir, India',
  'Cornflower Blue Sapphire': 'Sri Lanka, Madagascar', 'Royal Blue Sapphire': 'Sri Lanka, Myanmar',
  'Pitambari Neelam': 'Sri Lanka', 'Ruby': 'Myanmar, Mozambique', 'Burmese Ruby': 'Myanmar (Burma)',
  'Pigeon Blood Ruby': 'Myanmar (Burma)', 'Star Ruby': 'Sri Lanka, India',
  'Emerald': 'Colombia, Zambia, Brazil', 'Colombian Emerald': 'Colombia',
  'No Oil Emerald': 'Colombia', 'Panjshir Emerald': 'Panjshir Valley, Afghanistan',
  'Vivid Green Emerald': 'Colombia, Zambia', 'Red Coral': 'Mediterranean, Japan',
  'White Coral': 'Pacific, Indian Ocean', 'Pearl': 'Persian Gulf, Japan, Australia',
  'Cats Eye': 'Sri Lanka, Brazil', 'Hessonite': 'Sri Lanka, India',
  'Amethyst': 'Brazil, Zambia, Uruguay', 'Citrine': 'Brazil, Madagascar',
  'Ametrine': 'Bolivia', 'Fire Opal': 'Mexico', 'Opal': 'Australia, Ethiopia',
  'Garnet': 'India, Tanzania, Madagascar', 'Iolite': 'India, Sri Lanka',
  'Peridot': 'Pakistan, Myanmar, USA', 'Turquoise': 'Iran, USA, Tibet',
  'Yellow Topaz': 'Brazil, Sri Lanka', 'Zircon': 'Sri Lanka, Cambodia',
  'Blue Zircon': 'Cambodia, Sri Lanka', 'Alexandrite': 'Brazil, Sri Lanka, Russia',
  'Tanzanite': 'Tanzania', 'Tourmaline': 'Brazil, Nigeria, Madagascar',
  'Paraiba Tourmaline': 'Brazil, Mozambique', 'Amber': 'Baltic region, Dominican Republic',
  'Aquamarine': 'Brazil, Madagascar, Nigeria', 'Blue Topaz': 'Brazil, Nigeria',
  'Kyanite': 'Nepal, Brazil, India', 'Lapis Lazuli': 'Afghanistan, Chile',
  'Moldavite': 'Czech Republic', 'Moonstone': 'Sri Lanka, India',
  'Spinel': 'Myanmar, Tanzania, Vietnam', 'Navratna': 'Multiple origins',
};

const HARDNESS_BY_NAME = {
  'Blue Sapphire': '9', 'White Sapphire': '9', 'Yellow Sapphire': '9',
  'Pink Sapphire': '9', 'Padparadscha Sapphire': '9', 'Kashmir Blue Sapphire': '9',
  'Cornflower Blue Sapphire': '9', 'Royal Blue Sapphire': '9', 'Pitambari Neelam': '9',
  'Ruby': '9', 'Burmese Ruby': '9', 'Pigeon Blood Ruby': '9', 'Star Ruby': '9',
  'Emerald': '7.5 – 8', 'Colombian Emerald': '7.5 – 8', 'No Oil Emerald': '7.5 – 8',
  'Panjshir Emerald': '7.5 – 8', 'Vivid Green Emerald': '7.5 – 8',
  'Red Coral': '3 – 4', 'White Coral': '3 – 4', 'Pearl': '2.5 – 4.5',
  'Cats Eye': '8.5', 'Hessonite': '6.5 – 7.5', 'Amethyst': '7', 'Citrine': '7',
  'Ametrine': '7', 'Fire Opal': '5.5 – 6.5', 'Opal': '5.5 – 6.5',
  'Garnet': '6.5 – 7.5', 'Iolite': '7 – 7.5', 'Peridot': '6.5 – 7',
  'Turquoise': '5 – 6', 'Yellow Topaz': '8', 'Zircon': '7.5', 'Blue Zircon': '7.5',
  'Alexandrite': '8.5', 'Tanzanite': '6 – 7', 'Tourmaline': '7 – 7.5',
  'Paraiba Tourmaline': '7 – 7.5', 'Amber': '2 – 2.5', 'Aquamarine': '7.5 – 8',
  'Blue Topaz': '8', 'Kyanite': '4.5 – 7', 'Lapis Lazuli': '5 – 6',
  'Moldavite': '5.5', 'Moonstone': '6 – 6.5', 'Spinel': '8',
  'Navratna': 'Mixed (per stone)',
};

const ZODIAC_BY_NAME = {
  'Blue Sapphire':  { planet: 'Shani (Saturn)', rashi: 'Vrishchika / Makara' },
  'Yellow Sapphire': { planet: 'Guru (Jupiter)', rashi: 'Dhanu / Meena' },
  'Pitambari Neelam': { planet: 'Guru (Jupiter)', rashi: 'Dhanu / Meena' },
  'Ruby':           { planet: 'Surya (Sun)', rashi: 'Simha' },
  'Emerald':        { planet: 'Budh (Mercury)', rashi: 'Mithuna / Kanya' },
  'Red Coral':      { planet: 'Mangal (Mars)', rashi: 'Mesha / Vrishchika' },
  'Pearl':          { planet: 'Chandra (Moon)', rashi: 'Karka' },
  'Hessonite':      { planet: 'Rahu', rashi: 'Kumbha' },
  'Cats Eye':       { planet: 'Ketu', rashi: 'Vrishchika' },
  'White Sapphire': { planet: 'Shukra (Venus)', rashi: 'Vrishabha / Tula' },
};

const MEANING_BY_NAME = {
  'Blue Sapphire':  'Traditionally associated with discipline, focus and rapid positive change.',
  'Yellow Sapphire': 'Traditionally associated with wisdom, prosperity and good fortune.',
  'Pitambari Neelam': 'Traditionally associated with wisdom and steady good fortune.',
  'Ruby':           'Traditionally associated with vitality, courage and confidence.',
  'Emerald':        'Traditionally associated with intellect, communication and steady growth.',
  'Red Coral':      'Traditionally associated with energy, courage and protection.',
  'Pearl':          'Traditionally associated with calm, emotional balance and purity.',
  'Hessonite':      'Traditionally associated with progress and overcoming obstacles.',
  'Cats Eye':       'Traditionally associated with intuition and protection from negativity.',
  'White Sapphire': 'Traditionally associated with clarity, refinement and peaceful luxury.',
};

const MEANING_BY_GROUP = {
  zodiac:    'Traditionally worn to align with planetary influences.',
  vedic:     'Associated with well-being, clarity and traditional symbolism.',
  exclusive: 'Prized by collectors for rarity, provenance and distinctive beauty.',
  other:     'Valued for its colour, character and everyday elegance.',
};

const COLOR_PHRASE = {
  blue:    'It shows the deep blue tones prized in this variety.',
  ruby:    'It shows the rich red tones prized in this variety.',
  emerald: 'It shows the vivid green tones prized in this variety.',
  yellow:  'It shows warm golden-yellow tones.',
  purple:  'It shows rich violet-purple tones.',
  opal:    'It is admired for its shifting play-of-colour.',
  aqua:    'It shows soft sea-blue tones.',
};

const COLOR_DESCRIPTION = {
  blue: 'Blue to violet-blue', ruby: 'Red to pinkish-red', emerald: 'Green',
  yellow: 'Yellow to golden', purple: 'Purple to violet',
  opal: 'Play-of-colour', aqua: 'Light blue to sea-blue',
};

const EMERALD_BASE = new Set(['Emerald','Colombian Emerald','No Oil Emerald','Panjshir Emerald','Vivid Green Emerald']);
const HEATED_BASE  = new Set(['Blue Topaz','Tanzanite','Citrine','Ametrine','Zircon','Blue Zircon']);
const HEAT_ACCEPTED = new Set([
  'Ruby','Burmese Ruby','Pigeon Blood Ruby','Star Ruby','Blue Sapphire','White Sapphire',
  'Yellow Sapphire','Pink Sapphire','Padparadscha Sapphire','Kashmir Blue Sapphire',
  'Cornflower Blue Sapphire','Royal Blue Sapphire','Pitambari Neelam',
]);

function slugify(v) {
  return v.toLowerCase().replace(/&/g,'-and-').replace(/[()]/g,' ')
    .replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
}

function baseName(n) { return n.replace(/\s*\([^)]*\)/g,'').trim(); }

function treatmentFor(base) {
  if (EMERALD_BASE.has(base))  return 'Commonly oiled or resin-filled to improve clarity; full disclosure provided. Certified "no oil" stones are untreated.';
  if (HEATED_BASE.has(base))   return 'Typically heat treated to enhance colour.';
  if (HEAT_ACCEPTED.has(base)) return 'Heating is common and accepted for this variety; unheated stones are certified as such.';
  return 'Usually untreated; any enhancement is disclosed on the accompanying report.';
}

function buildGem(name, group, index) {
  const base    = baseName(name);
  const color   = COLOR_BY_NAME[base] ?? COLOR_ORDER[index % COLOR_ORDER.length];
  const origin  = ORIGIN_BY_NAME[base] ?? 'Sri Lanka, Brazil';
  const hardness = HARDNESS_BY_NAME[base] ?? '6.5 – 7.5';
  const zodiac  = ZODIAC_BY_NAME[base] ?? { planet: '—', rashi: '—' };
  const meaning = MEANING_BY_NAME[base] ?? MEANING_BY_GROUP[group.id];
  const treatment = treatmentFor(base);

  const summary = `A natural ${base.toLowerCase()} sourced from ${origin}, offered with certification options and worldwide enquiry support.`;
  const description = `This ${base.toLowerCase()} is sourced from ${origin}. ${COLOR_PHRASE[color]} ${meaning} Every piece is inspected before dispatch and can be accompanied by an independent gemmological report on request.`;

  const highlights = [
    `${hardness} on the Mohs scale`,
    `Origin: ${origin}`,
    COLOR_DESCRIPTION[color],
    'Independent certification available',
  ];

  const specs = {
    origin,
    colour: COLOR_DESCRIPTION[color],
    clarity: EMERALD_BASE.has(base)
      ? 'Typically included; eye-clean examples are rare and prized'
      : 'Eye-clean to slightly included (typical for natural stones)',
    cut: 'Faceted — oval, cushion, round, pear and emerald cuts available',
    carat: 'Available in a range of sizes; enquire for current stock',
    dimensions: 'Varies by stone; exact millimetre dimensions provided per piece',
    hardness,
    treatment,
    certification: 'Independent laboratory report available on request (GIA, GRS, IGI or Gübelin)',
  };

  const care = [
    'Store separately in a soft pouch to avoid scratches from harder stones.',
    'Clean with lukewarm water and a soft cloth; dry fully before storing.',
    'Avoid harsh chemicals, perfume and ultrasonic cleaners unless advised.',
    'Remove before sports or heavy manual work.',
    EMERALD_BASE.has(base)
      ? 'Avoid steam and ultrasonic cleaning, which can affect oiled stones.'
      : 'Have the setting checked periodically if the stone is worn in jewellery.',
  ];

  return { slug: slugify(name), name, color, summary, description, highlights, specs, zodiac: { ...zodiac, meaning }, care };
}

// ── Special Collections ───────────────────────────────────────────────────────
const SPECIAL_COLLECTIONS = [
  { title: 'Matched Pairs', description: 'Perfectly matched gemstone pairs for earrings and symmetric jewellery designs.', image_prompt: 'Two identical perfectly matched loose gemstones side by side on dark velvet, luxury jewellery photography', sort_order: 0 },
  { title: 'Gemstone Sets', description: 'Coordinated sets of gemstones in complementary colours and sizes.', image_prompt: 'A coordinated set of three matching loose gemstones arranged on dark velvet, jewellery design photography', sort_order: 1 },
  { title: 'Parcel Lots', description: 'Curated parcel lots of natural gemstones for trade buyers and collectors.', image_prompt: 'A collection of assorted loose gemstones in a small tray, wholesale parcel lot, gem trade photography', sort_order: 2 },
  { title: 'Fancy Cuts', description: 'Gemstones in unusual or artistic cuts beyond the standard round and oval.', image_prompt: 'An assortment of unusually cut gemstones — trillion, kite, hexagon and portrait cuts on dark surface', sort_order: 3 },
  { title: 'Carved Gemstones', description: 'Hand-carved gemstone pieces including cameos, intaglios and decorative carvings.', image_prompt: 'A hand-carved gemstone figurine and cameo on a dark velvet background, artisan gem carving photography', sort_order: 4 },
  { title: 'Coral Ganesha', description: 'Sacred coral carvings of Ganesha, traditionally auspicious and sought after.', image_prompt: 'A hand-carved red coral Ganesha figurine on a dark background, traditional Indian sacred gemstone carving', sort_order: 5 },
];

// ── Categories ────────────────────────────────────────────────────────────────
const CATEGORIES = [
  { slug: 'zodiac',    title: 'Zodiac Stones (Rashi Ratna)', tagline: 'Traditional birthstones of Vedic astrology', kind: 'gemstones', group_id: 'zodiac',    sort_order: 0 },
  { slug: 'vedic',     title: 'Popular Vedic Gems',          tagline: 'Celebrated stones of culture and symbolism', kind: 'gemstones', group_id: 'vedic',     sort_order: 1 },
  { slug: 'exclusive', title: 'Exclusive Gemstones',         tagline: 'Rare varieties of exceptional character',   kind: 'gemstones', group_id: 'exclusive', sort_order: 2 },
  { slug: 'other',     title: 'Other Gemstones',             tagline: 'A diverse world of colour and character',   kind: 'gemstones', group_id: 'other',     sort_order: 3 },
  { slug: 'special-collections', title: 'Special Collections', tagline: 'Pairs, sets, parcels and carvings', kind: 'collections', group_id: null, sort_order: 4 },
];

// ── Trust Badges ──────────────────────────────────────────────────────────────
const TRUST_BADGES = [
  { icon: '✧', title: 'Carefully Curated',       text: 'Thoughtfully selected collections',       sort_order: 0 },
  { icon: '◇', title: 'Certification Options',   text: 'Independent reports where available',     sort_order: 1 },
  { icon: '♧', title: 'Worldwide Enquiries',     text: 'Support for global customers',            sort_order: 2 },
  { icon: '▣', title: 'Secure Shopping',         text: 'Protected checkout integration-ready',    sort_order: 3 },
];

// ── FAQs ──────────────────────────────────────────────────────────────────────
const FAQS = [
  { question: 'Are all gemstones natural?', answer: 'Gemstones may be natural, laboratory-grown or imitation. Product listings should clearly identify the material and disclose relevant treatments.', sort_order: 0 },
  { question: 'What is a certified gemstone?', answer: "A gemstone laboratory report documents findings about the submitted stone. The report's scope varies by laboratory and report type.", sort_order: 1 },
  { question: 'What is the difference between natural and synthetic gemstones?', answer: 'Natural gemstones form in nature; synthetic gemstones are manufactured in laboratories and may share similar chemical and physical properties.', sort_order: 2 },
  { question: 'Which gemstone is suitable for my zodiac sign?', answer: "Vedic gemstone recommendations may depend on an individual's complete horoscope. Please consult a qualified practitioner if you follow this tradition.", sort_order: 3 },
  { question: 'Do gemstones have healing powers?', answer: 'Gemstones have cultural and traditional associations, but reliable scientific evidence does not establish that wearing them treats medical conditions.', sort_order: 4 },
  { question: 'Can I enquire about wholesale or parcel lots?', answer: 'Yes. Use the contact form and select Wholesale Enquiry or Parcel Lots to discuss availability and requirements.', sort_order: 5 },
];

// ── Guide Points ──────────────────────────────────────────────────────────────
const GUIDE_POINTS = [
  { title: 'Colour',         text: "Understand hue, tone and saturation, which play an important role in a gemstone's appearance.", sort_order: 0 },
  { title: 'Clarity',        text: 'Learn about natural inclusions, transparency and clarity characteristics.', sort_order: 1 },
  { title: 'Cut & Shape',    text: "Explore how proportions, symmetry and cutting style influence a gemstone's appearance.", sort_order: 2 },
  { title: 'Carat Weight',   text: 'Understand gemstone weight and how it relates to dimensions and overall value.', sort_order: 3 },
  { title: 'Treatments',     text: 'Learn about common enhancements and why transparent treatment disclosure matters.', sort_order: 4 },
  { title: 'Certification',  text: 'Understand what an independent gemological report can and cannot confirm.', sort_order: 5 },
];

// ── Hero Slides ───────────────────────────────────────────────────────────────
const HERO_SLIDES = [
  {
    eyebrow: 'A world of natural treasures',
    title: "Discover the Beauty of Nature's Finest Gemstones",
    description: 'Explore an extraordinary collection of natural gemstones, rare precious stones and exclusive gems.',
    primary_cta_label: 'Explore Gemstones →', primary_cta_href: '#collections',
    secondary_cta_label: 'Discover Exclusive Collection', secondary_cta_href: '#exclusive',
    sort_order: 0,
  },
  {
    eyebrow: 'Vedic & astrological gemstones',
    title: 'Gemstones Aligned with the Stars',
    description: 'Discover Vedic gemstones traditionally associated with the planets and zodiac signs.',
    primary_cta_label: 'Explore Vedic Gems →', primary_cta_href: '#vedic',
    secondary_cta_label: 'Read the Gemstone Guide', secondary_cta_href: '/guide',
    sort_order: 1,
  },
  {
    eyebrow: 'For collectors & connoisseurs',
    title: 'The Art of Trust & Rare Beauty',
    description: 'Exceptional sapphires, rubies, emeralds and rare tourmalines — hand-selected for collectors.',
    primary_cta_label: 'Explore Exclusive Collection →', primary_cta_href: '#exclusive',
    secondary_cta_label: 'Browse All Gemstones', secondary_cta_href: '/shop',
    sort_order: 2,
  },
];

// ── Site Settings (singleton content blocks) ──────────────────────────────────
const SITE_SETTINGS = {
  site: {
    name: 'ZENVORA GEMS',
    tagline: 'THE ART OF TRUST & RARE BEAUTY',
    description: 'Discover a world of precious gemstones, exclusive collections and timeless natural beauty.',
    topbarNotice: '✦ Certified Natural Gemstones   |   Trusted Quality   |   Worldwide Shipping',
    helpPrefix: 'Need Help?',
    whatsapp: '+91 89576 88035',
    whatsappNumber: '918957688035',
    phones: ['9936678692', '9335149288', '9335842961'],
    email: 'support@zenvoragems.com',
    copyright: '© 2026 ZENVORA GEMS. All Rights Reserved.',
  },
  headings: {
    collections: {
      title: 'Explore Our Gemstone Collection',
      description: 'Find your preferred gemstone across our carefully organised collections.',
    },
    featured: { title: 'Our Most Loved Gemstones', linkLabel: 'View All Gemstones →', linkHref: '/shop' },
    browse: { title: 'Browse Gemstones', description: 'Search the collection by gemstone name.' },
    guide: { title: 'Your Gemstone Guide', description: 'Learn what to look for when choosing a gemstone.' },
    meanings: {
      title: 'Gemstones with Meaning',
      description:
        'Explore traditional symbolism and cultural associations. These meanings are not scientific guarantees or medical claims.',
    },
    faq: { title: 'Frequently Asked Questions', description: 'Helpful information before choosing your gemstone.' },
    specialCollections: {
      title: 'Special Collections',
      description: 'Curated gemstone collections for jewellery designers, collectors and enthusiasts.',
    },
    catalogColumns: ['Explore Collection', 'More Varieties', 'Discover More'],
  },
  promoBanner: {
    eyebrow: 'For collectors & connoisseurs',
    title: 'The World of Rare & Exclusive Gemstones',
    description: 'Discover exceptional sapphires, rubies, emeralds and rare tourmalines.',
    ctaLabel: 'Explore Exclusive Collection →',
    ctaHref: '#exclusive',
    imageUrl: '',
  },
  certifiedPanel: {
    eyebrow: 'Confidence in every gem',
    title: 'Certified Gemstones',
    description:
      'Explore selected gemstones accompanied by independent laboratory reports from recognised gemological laboratories, where available.',
    labs: ['GIA', 'GRS', 'Gübelin', 'IGI'],
    ctaLabel: 'Explore Certified Gems →',
    ctaHref: '#special',
    imageUrl: '',
  },
  aboutBand: {
    eyebrow: 'The art of trust & rare beauty',
    title: 'More Than Just Beautiful Stones',
    paragraphs: [
      'At ZENVORA GEMS, we believe gemstones represent individuality, craftsmanship, heritage and timeless elegance. Our aim is to make gemstone discovery simple and informative through curated collections, clear product details and a thoughtful shopping experience.',
    ],
    promise: 'quality-focused collections, transparent descriptions and customer support at every step.',
    ctaLabel: 'Know More About Us →',
    ctaHref: '/about',
    imageUrl: '',
    imageAlt: 'Zenvora Gems emerald and gold brand artwork',
  },
  meanings: {
    items: [
      {
        title: 'Astrological Significance',
        text: 'Learn about traditional associations between gemstones, zodiac signs and planetary influences.',
        imageUrl: '',
      },
      {
        title: 'Traditional Symbolism',
        text: 'Explore meanings associated with courage, prosperity, wisdom, love, peace and confidence.',
        imageUrl: '',
      },
      {
        title: 'Birthstones',
        text: 'Discover gemstones traditionally connected with each month of the year.',
        imageUrl: '',
      },
    ],
  },
  contact: {
    title: "Let's Find Your Perfect Gemstone",
    description: 'Ask us about a gemstone, certification, availability or a special collection.',
    intro:
      'For product information, wholesale enquiries and special gemstone requirements, send us a message and our team will get back to you.',
    heading: 'Connect with Zenvora Gems',
    enquiryOptions: [
      'Product Information', 'Gemstone Certification', 'Wholesale Enquiry',
      'Custom Gemstone Requirements', 'Order Support',
    ],
    imageUrl: '',
  },
  footer: {
    columns: [
      {
        heading: 'Shop',
        links: [
          { label: 'Zodiac Stones', href: '/category/zodiac' },
          { label: 'Popular Vedic Gems', href: '/category/vedic' },
          { label: 'Exclusive Gemstones', href: '/category/exclusive' },
          { label: 'Other Gemstones', href: '/category/other' },
          { label: 'Special Collections', href: '/category/special-collections' },
          { label: 'All Gemstones', href: '/shop' },
        ],
      },
      {
        heading: 'Discover',
        links: [
          { label: 'About Us', href: '/about' },
          { label: 'Gemstone Guide', href: '/guide' },
          { label: 'Certification', href: '/guide' },
          { label: 'FAQs', href: '/faq' },
        ],
      },
      {
        heading: 'Customer Care',
        links: [
          { label: 'Contact Us', href: '/contact' },
          { label: 'Shipping Policy', href: '/policies/shipping' },
          { label: 'Returns & Replacement Policy', href: '/policies' },
          { label: 'Privacy Policy', href: '/policies/privacy' },
          { label: 'Terms & Conditions', href: '/policies/terms' },
        ],
      },
    ],
  },
  nav: {
    items: [
      { label: 'Home', href: '/' },
      { label: 'Shop Gemstones', href: '/shop' },
      { label: 'Popular Vedic Gems', href: '/category/vedic' },
      { label: 'Exclusive Gemstones', href: '/category/exclusive' },
      { label: 'Other Gemstones', href: '/category/other' },
      { label: 'Special Collections', href: '/category/special-collections' },
      { label: 'Gemstone Guide', href: '/guide' },
      { label: 'About Us', href: '/about' },
      { label: 'Contact Us', href: '/contact' },
    ],
  },
  whatsapp: {
    defaultMessage: 'Hello Zenvora Gems, I would like to enquire about a gemstone.',
  },
};

// ── Featured Gems (names only — IDs resolved after gemstone insert) ───────────
const FEATURED_GEM_NAMES = [
  'Blue Sapphire (Neelam Stone)', 'Ruby (Manik Stone)', 'Emerald (Panna Stone)',
  'Yellow Sapphire (Pukhraj Stone)', 'Amethyst', 'Colombian Emerald',
  'Burmese Ruby', 'Tanzanite',
];

// ═══════════════════════════════════════════════════════════════════════════════
//  SEED FUNCTION
// ═══════════════════════════════════════════════════════════════════════════════

async function seed() {
  await testConnection();
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    // ── 1. Gem Groups ──────────────────────────────────────────────────────────
    console.log('\n📦  Seeding gem_groups…');
    for (const g of GEM_GROUPS) {
      await conn.query(
        `INSERT IGNORE INTO gem_groups (id,slug,title,tagline,description,image_gem,hero_prompt,sort_order)
         VALUES (?,?,?,?,?,?,?,?)`,
        [g.id, g.slug, g.title, g.tagline, g.description, g.image_gem, g.hero_prompt, g.sort_order],
      );
    }
    console.log('  ✔  %d groups', GEM_GROUPS.length);

    // ── 2. Gemstones ──────────────────────────────────────────────────────────
    console.log('\n💎  Seeding gemstones…');
    const slugToId = {};

    for (const group of GEM_GROUPS) {
      for (let i = 0; i < group.items.length; i++) {
        const name = group.items[i];
        const gem  = buildGem(name, group, i);

        // gemstone row
        const [gRes] = await conn.query(
          `INSERT IGNORE INTO gemstones (slug,name,group_id,color,summary,description,sort_order)
           VALUES (?,?,?,?,?,?,?)`,
          [gem.slug, gem.name, group.id, gem.color, gem.summary, gem.description, i],
        );

        // If INSERT IGNORE skipped (duplicate), look up existing id
        let gemId;
        if (gRes.insertId && gRes.insertId > 0) {
          gemId = gRes.insertId;
        } else {
          const [[existing]] = await conn.query('SELECT id FROM gemstones WHERE slug = ?', [gem.slug]);
          gemId = existing.id;
        }
        slugToId[gem.slug] = gemId;

        // highlights
        await conn.query('DELETE FROM gem_highlights WHERE gemstone_id = ?', [gemId]);
        for (let h = 0; h < gem.highlights.length; h++) {
          await conn.query(
            'INSERT INTO gem_highlights (gemstone_id,highlight,sort_order) VALUES (?,?,?)',
            [gemId, gem.highlights[h], h],
          );
        }

        // specifications
        await conn.query(
          `INSERT INTO gem_specifications
             (gemstone_id,origin,colour,clarity,cut,carat,dimensions,hardness,treatment,certification)
           VALUES (?,?,?,?,?,?,?,?,?,?)
           ON DUPLICATE KEY UPDATE
             origin=VALUES(origin),colour=VALUES(colour),clarity=VALUES(clarity),
             cut=VALUES(cut),carat=VALUES(carat),dimensions=VALUES(dimensions),
             hardness=VALUES(hardness),treatment=VALUES(treatment),certification=VALUES(certification)`,
          [gemId, gem.specs.origin, gem.specs.colour, gem.specs.clarity, gem.specs.cut,
           gem.specs.carat, gem.specs.dimensions, gem.specs.hardness, gem.specs.treatment,
           gem.specs.certification],
        );

        // zodiac
        await conn.query(
          `INSERT INTO gem_zodiac (gemstone_id,rashi,planet,meaning) VALUES (?,?,?,?)
           ON DUPLICATE KEY UPDATE rashi=VALUES(rashi),planet=VALUES(planet),meaning=VALUES(meaning)`,
          [gemId, gem.zodiac.rashi, gem.zodiac.planet, gem.zodiac.meaning],
        );

        // care
        await conn.query('DELETE FROM gem_care WHERE gemstone_id = ?', [gemId]);
        for (let c = 0; c < gem.care.length; c++) {
          await conn.query(
            'INSERT INTO gem_care (gemstone_id,instruction,sort_order) VALUES (?,?,?)',
            [gemId, gem.care[c], c],
          );
        }
      }
    }
    console.log('  ✔  %d gemstones', Object.keys(slugToId).length);

    // ── 3. Related gems ───────────────────────────────────────────────────────
    console.log('\n🔗  Building gem_related…');
    const [allGems] = await conn.query('SELECT id, slug, group_id FROM gemstones');
    for (const gem of allGems) {
      await conn.query('DELETE FROM gem_related WHERE gemstone_id = ?', [gem.id]);
      const sameGroup = allGems.filter(g => g.group_id === gem.group_id && g.id !== gem.id);
      const others    = allGems.filter(g => g.group_id !== gem.group_id);
      const related   = [...sameGroup, ...others].slice(0, 4);
      for (let r = 0; r < related.length; r++) {
        await conn.query(
          'INSERT IGNORE INTO gem_related (gemstone_id,related_gemstone_id,sort_order) VALUES (?,?,?)',
          [gem.id, related[r].id, r],
        );
      }
    }
    console.log('  ✔  related links built');

    // ── 4. Categories ─────────────────────────────────────────────────────────
    console.log('\n🗂   Seeding categories…');
    for (const c of CATEGORIES) {
      const desc = GEM_GROUPS.find(g => g.id === c.group_id)?.description || '';
      const longDesc = desc
        ? `${desc} Browse every ${c.title.toLowerCase()} we currently list, each with its full specification, certification options and enquiry support.`
        : 'Curated gemstone collections for jewellery designers, collectors and enthusiasts.';
      await conn.query(
        `INSERT IGNORE INTO categories (slug,title,tagline,description,long_description,kind,group_id,sort_order)
         VALUES (?,?,?,?,?,?,?,?)`,
        [c.slug, c.title, c.tagline, desc, longDesc, c.kind, c.group_id, c.sort_order],
      );
    }
    console.log('  ✔  %d categories', CATEGORIES.length);

    // ── 5. Special Collections ────────────────────────────────────────────────
    console.log('\n✨  Seeding special_collections…');
    for (const sc of SPECIAL_COLLECTIONS) {
      await conn.query(
        `INSERT IGNORE INTO special_collections (title,description,image_prompt,sort_order)
         VALUES (?,?,?,?)`,
        [sc.title, sc.description, sc.image_prompt, sc.sort_order],
      );
    }
    console.log('  ✔  %d collections', SPECIAL_COLLECTIONS.length);

    // ── 6. Featured Gems ──────────────────────────────────────────────────────
    console.log('\n⭐  Seeding featured_gems…');
    for (let i = 0; i < FEATURED_GEM_NAMES.length; i++) {
      const name = FEATURED_GEM_NAMES[i];
      const slug = slugify(name);
      const id   = slugToId[slug];
      if (!id) { console.warn('  ⚠  Could not find featured gem:', name); continue; }
      await conn.query('UPDATE gemstones SET is_featured = 1 WHERE id = ?', [id]);
      await conn.query(
        'INSERT IGNORE INTO featured_gems (gemstone_id, sort_order) VALUES (?,?)', [id, i],
      );
    }
    console.log('  ✔  featured gems marked');

    // ── 7. Trust Badges ───────────────────────────────────────────────────────
    console.log('\n🏅  Seeding trust_badges…');
    // These tables have no unique key, so INSERT IGNORE cannot dedupe on re-run.
    // Only seed when empty to keep the seed idempotent and preserve admin edits.
    const [[{ n: badgeCount }]] = await conn.query('SELECT COUNT(*) AS n FROM trust_badges');
    if (badgeCount === 0) {
      for (const b of TRUST_BADGES) {
        await conn.query(
          'INSERT INTO trust_badges (icon,title,text,sort_order) VALUES (?,?,?,?)',
          [b.icon, b.title, b.text, b.sort_order],
        );
      }
      console.log('  ✔  %d badges', TRUST_BADGES.length);
    } else {
      console.log('  ℹ  trust_badges already seeded (%d rows), skipped.', badgeCount);
    }

    // ── 8. FAQs ───────────────────────────────────────────────────────────────
    console.log('\n❓  Seeding faqs…');
    const [[{ n: faqCount }]] = await conn.query('SELECT COUNT(*) AS n FROM faqs');
    if (faqCount === 0) {
      for (const f of FAQS) {
        await conn.query(
          'INSERT INTO faqs (question,answer,sort_order) VALUES (?,?,?)',
          [f.question, f.answer, f.sort_order],
        );
      }
      console.log('  ✔  %d FAQs', FAQS.length);
    } else {
      console.log('  ℹ  faqs already seeded (%d rows), skipped.', faqCount);
    }

    // ── 9. Guide Points ───────────────────────────────────────────────────────
    console.log('\n📖  Seeding guide_points…');
    const [[{ n: guideCount }]] = await conn.query('SELECT COUNT(*) AS n FROM guide_points');
    if (guideCount === 0) {
      for (const p of GUIDE_POINTS) {
        await conn.query(
          'INSERT INTO guide_points (title,text,sort_order) VALUES (?,?,?)',
          [p.title, p.text, p.sort_order],
        );
      }
      console.log('  ✔  %d guide points', GUIDE_POINTS.length);
    } else {
      console.log('  ℹ  guide_points already seeded (%d rows), skipped.', guideCount);
    }

    // ── 10. Hero Slides ───────────────────────────────────────────────────────
    console.log('\n🖼   Seeding hero_slides…');
    const [[{ n: slideCount }]] = await conn.query('SELECT COUNT(*) AS n FROM hero_slides');
    if (slideCount === 0) {
      for (const s of HERO_SLIDES) {
        await conn.query(
          `INSERT INTO hero_slides
             (eyebrow,title,description,primary_cta_label,primary_cta_href,secondary_cta_label,secondary_cta_href,sort_order)
           VALUES (?,?,?,?,?,?,?,?)`,
          [s.eyebrow, s.title, s.description,
           s.primary_cta_label, s.primary_cta_href,
           s.secondary_cta_label, s.secondary_cta_href, s.sort_order],
        );
      }
      console.log('  ✔  %d slides', HERO_SLIDES.length);
    } else {
      console.log('  ℹ  hero_slides already seeded (%d rows), skipped.', slideCount);
    }

    // ── 11. Site Settings ─────────────────────────────────────────────────────
    console.log('\n⚙️   Seeding site_settings…');
    for (const [key, value] of Object.entries(SITE_SETTINGS)) {
      await conn.query(
        'INSERT IGNORE INTO site_settings (setting_key, value) VALUES (?, ?)',
        [key, JSON.stringify(value)],
      );
    }
    console.log('  ✔  %d setting blocks', Object.keys(SITE_SETTINGS).length);

    // ── 12. Default Super Admin ───────────────────────────────────────────────
    console.log('\n👤  Seeding default super admin…');
    const defaultEmail = 'admin@zenvoragems.com';
    const defaultPass  = 'ChangeMe@2026!';
    const hash = await bcrypt.hash(defaultPass, 12);
    const [adminRes] = await conn.query(
      `INSERT IGNORE INTO admins (name, email, password_hash, role) VALUES (?,?,?,?)`,
      ['Zenvora Admin', defaultEmail, hash, 'super'],
    );
    if (adminRes.affectedRows > 0) {
      console.log('  ✔  Admin created: %s  password: %s', defaultEmail, defaultPass);
      console.log('  ⚠   Change this password immediately after first login!');
    } else {
      console.log('  ℹ  Admin already exists, skipped.');
    }

    await conn.commit();
    console.log('\n✅  Seed complete.\n');

  } catch (err) {
    await conn.rollback();
    console.error('\n❌  Seed failed:', err.message);
    throw err;
  } finally {
    conn.release();
    await pool.end();
  }
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
