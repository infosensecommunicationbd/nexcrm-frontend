import i18n from '../i18n';

// Canonical 1–5 star ↔ rating-string mapping. Mirrors HrReview::starsToRating /
// ratingToStars on the backend. The star widget is the source of truth in the
// form; the rating string is derived for display and for legacy/score-less rows.

export function starsToRating(stars) {
  const n = Number(stars) || 0;
  if (n >= 4) return 'Exceeds expectations';
  if (n === 3) return 'Meets expectations';
  if (n === 2) return 'Needs support';
  if (n === 1) return 'At risk';
  return 'Meets expectations';
}

export function ratingToStars(rating) {
  switch (rating) {
    case 'Exceeds expectations':
      return 5;
    case 'Meets expectations':
      return 3;
    case 'Needs support':
      return 2;
    case 'At risk':
      return 1;
    default:
      return 3;
  }
}

// Tone for the rating string (used to colour the rating pill).
export function ratingBadgeColor(rating) {
  switch (rating) {
    case 'Exceeds expectations':
      return 'green';
    case 'Meets expectations':
      return 'blue';
    case 'Needs support':
      return 'yellow';
    case 'At risk':
      return 'red';
    default:
      return 'gray';
  }
}

// i18n phase 2: the canonical strings above are VALUES (the backend mirrors
// them and ratingToStars/ratingBadgeColor switch on them), so they stay
// English. Use ratingLabel() for DISPLAY text in the active language.
const RATING_LABEL_KEYS = {
  'Exceeds expectations': 'exceeds',
  'Meets expectations': 'meets',
  'Needs support': 'needsSupport',
  'At risk': 'atRisk',
};

export function ratingLabel(rating) {
  const key = RATING_LABEL_KEYS[rating];
  return key ? i18n.t(`common:ratings.${key}`) : rating;
}
