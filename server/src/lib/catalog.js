// Static catalog data shared by the API and validated on the server.
// Prices are indicative, in INR.

export const SLOTS = ['morning', 'afternoon', 'evening'];

export const SLOT_LABELS = {
  morning: 'Morning (8am to 12pm)',
  afternoon: 'Afternoon (12:30pm to 4:30pm)',
  evening: 'Evening (6pm to 11pm)',
};

export const SAFETY_CHECK_TYPES = [
  'cctv', 'security_guard', 'female_staff', 'secure_parking',
  'fire_extinguisher', 'first_aid_kit', 'emergency_exit', 'washroom_cleanliness',
];

export const SAFETY_CHECK_LABELS = {
  cctv: 'CCTV coverage',
  security_guard: 'Security guard on duty',
  female_staff: 'Female staff available',
  secure_parking: 'Secure parking',
  fire_extinguisher: 'Fire extinguishers',
  first_aid_kit: 'First-aid kit',
  emergency_exit: 'Marked emergency exit',
  washroom_cleanliness: 'Clean washrooms',
};

export const SAFETY_DISCLAIMER =
  'Safety information is provided by the venue and verified on the date shown. It is not a guarantee.';

export const VENDOR_CATEGORIES = ['catering', 'decoration', 'cake', 'dj', 'games_host', 'photography', 'return_gifts'];

export const ADD_ONS = [
  { code: 'decoration', name: 'Theme decoration', price: 4000, unit: 'per_event' },
  { code: 'dj', name: 'DJ and sound (3 hrs)', price: 6000, unit: 'per_event' },
  { code: 'games_host', name: 'Games host (tambola, housie, quizzes)', price: 2500, unit: 'per_event' },
  { code: 'cake', name: 'Custom cake (2 kg)', price: 2200, unit: 'per_event' },
  { code: 'photography', name: 'Photographer (2 hrs)', price: 5000, unit: 'per_event' },
  { code: 'return_gifts', name: 'Return gifts', price: 150, unit: 'per_head' },
  { code: 'welcome_drinks', name: 'Welcome mocktails', price: 120, unit: 'per_head' },
];

export const KITTY_PACKAGES = [
  {
    code: 'kitty_basic',
    name: 'Chai & Chat',
    price_per_head: 450,
    min_guests: 10,
    includes: ['3-hour slot', 'Tea or coffee with 4 snacks', 'Reserved seating', 'Housie tickets'],
  },
  {
    code: 'kitty_classic',
    name: 'Classic Kitty',
    price_per_head: 750,
    min_guests: 12,
    includes: ['4-hour slot', 'Welcome drink', '2 starters + buffet lunch', 'Dessert', 'Basic table decor', 'Housie with prizes'],
  },
  {
    code: 'kitty_premium',
    name: 'Premium Soirée',
    price_per_head: 1200,
    min_guests: 15,
    includes: ['5-hour private section', 'Mocktail bar', '4 starters + premium buffet', 'Live dessert counter', 'Theme decor', 'Games host'],
  },
];

export function estimateTotal({ pricePerHead, guestCount, addOnCodes }) {
  let total = pricePerHead * guestCount;
  for (const code of addOnCodes) {
    const addOn = ADD_ONS.find((a) => a.code === code);
    if (!addOn) continue;
    total += addOn.unit === 'per_head' ? addOn.price * guestCount : addOn.price;
  }
  return total;
}
