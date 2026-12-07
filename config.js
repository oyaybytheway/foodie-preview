// Foodie config. Optional Google Places (New) browser key.
// Leave empty to use the free OpenStreetMap sources only.
// The key must be restricted in Google Cloud to: Places API (New) + HTTP referrers
// https://foodieapp.app/* (and www). Daily quota cap: 32 per method. No key is committed: this stays empty (free OpenStreetMap sources only) until a restricted key is added.
const GOOGLE_PLACES_KEY = "AIzaSyDjU7npo4GMywz_oW5N9d2V9gT3yTiDw4o";

// Memberships (no secrets here; Stripe and session secrets live only in the Worker).
// FOODIE_API_BASE: where the Foodie membership Worker answers.
//   null = no Worker yet (members features show join teasers)   "" = same site (Worker route foodieapp.app/api/*)
// Production Worker (foodie-api) is on api.foodieapp.app: same site as foodieapp.app, so the Lax session cookie works.
// GitHub Pages preview and local dev talk to the TEST Worker so checkout stays in Stripe test mode.
const FOODIE_API_BASE = (typeof location !== "undefined" && (
  location.hostname === "localhost" ||
  location.hostname === "127.0.0.1" ||
  /(?:^|\.)github\.io$/i.test(location.hostname)
)) ? "https://foodie-api-test.oyaymusic.workers.dev" : "https://api.foodieapp.app";
const CHECKOUT_ENABLED = true;
