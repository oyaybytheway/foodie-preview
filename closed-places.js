// Permanently closed restaurants that free map data (OpenStreetMap) still lists.
// Foodie hides these everywhere. Updated by the twice-monthly refresh (tools/refresh_places.py + agent check).
// Only add a place with a source showing it is permanently closed.
const FOODIE_CLOSED = [
  { name: "JoTo Japanese Steak House", alt: ["Jo-To Japanese Steakhouse", "Jo-To Japanese Steak House", "JoTo Japanese Steakhouse", "Joto Japanese Steak House & Sushi", "JoTo"], lat: 27.9251, lng: -82.2700, address: "905 Lithia Pinecrest Rd, Brandon, FL 33511", closedSource: "https://www.restaurantji.com/fl/brandon/jo-to-japanese-steak-house-/", checked: "2026-11-30" }
];
