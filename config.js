// Foodie config. Optional Google Places (New) browser key.
// Leave empty to use the free OpenStreetMap sources only.
// The key must be restricted in Google Cloud to: Places API (New) + HTTP referrers
// https://oyaybytheway.github.io/* and https://foodieapp.app/* (and www). Daily quota cap: 32 per method.
const GOOGLE_PLACES_KEY = "AIzaSyDjU7npo4GMywz_oW5N9d2V9gT3yTiDw4o";

// Memberships (no secrets here; Stripe and session secrets live only in the Worker).
// FOODIE_API_BASE: where the Foodie membership Worker answers.
//   null = no Worker yet (members features show join teasers)   "" = same site (Worker route foodieapp.app/api/*)
//   "https://foodie-api.<acct>.workers.dev" = a separate origin (then also set COOKIE_SAMESITE="None" on the Worker)
const FOODIE_API_BASE = "https://foodie-api-test.oyaymusic.workers.dev"; // PREVIEW ONLY: TEST-mode Worker
// Flip to true only after Oyay says go (Stripe test mode first, live later).
const CHECKOUT_ENABLED = true; // PREVIEW ONLY
