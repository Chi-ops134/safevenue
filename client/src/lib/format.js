export const inr = (n) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n || 0);

export const fmtDate = (iso) => {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const SLOT_SHORT = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' };
export const FOOD_LABEL = { veg: 'Pure veg', non_veg: 'Non-veg', both: 'Veg & non-veg' };
export const SETTING_LABEL = { indoor: 'Indoor', outdoor: 'Outdoor', both: 'Indoor & outdoor' };
export const CATEGORY_LABEL = {
  catering: 'Catering', decoration: 'Decoration', cake: 'Cakes', dj: 'DJ', games_host: 'Games host',
  photography: 'Photography', return_gifts: 'Return gifts',
};
export const PRICE_UNIT = { per_event: 'per event', per_head: 'per head', per_hour: 'per hour', per_piece: 'per piece' };
export const METHOD_LABEL = { site_visit: 'On-site visit', document_review: 'Document review', video_call: 'Video walkthrough' };

export const todayIso = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
export const addDays = (iso, n) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + n);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
