// Dish photos kept in this repo (public/img/menu/), by Square item name.
// Case and outer spaces don't matter. The first file is the main photo; the item
// sheet shows them all. Two items with the same name share the photos.
// A photo set in Square wins over these. Renaming a dish in Square drops its
// photo until the name here is changed too.
export const MENU_PHOTOS = {
  "Ahiru": ["ahiru.jpg"],
  "Beef Negimaki APP": ["beef-negimaki.jpg"],
  "Fried Gyoza": ["fried-gyoza.jpg"],
  "Hamachi Kama": ["hamachi-kama.jpg"],
  "Kanikama Maki": ["kanikama-maki.jpg"],
  "Maki Combo": ["maki-combo.jpg"],
  "Maki Combo Lunch": ["maki-combo-lunch.jpg"],
  "Mango Tango": ["mango-tango.jpg"],
  "Ohitashi": ["ohitashi.jpg"],
  "Salmon Teriyaki D": ["salmon-teriyaki.jpg"],
  "Sashimi Don": ["sashimi-don-salmon.jpg", "sashimi-don-tuna.jpg"],
  "Sexy Tuna": ["sexy-tuna.jpg"],
  "Sweet Potato Maki": ["sweet-potato-maki.jpg"],
  "Tokyo Rose Maki": ["tokyo-rose-maki.jpg"],
  "Tonkotsu Ramen": ["tonkotsu-ramen.jpg"],
  "Tuna Tataki": ["tuna-tataki.jpg"],
  "Yuzu Yellowtail Roll": ["yuzu-yellowtail-roll.jpg", "yuzu-yellowtail-roll-2.jpg"],
};

const key = (name) => (name ?? "").trim().toLowerCase();
const byName = new Map(Object.entries(MENU_PHOTOS).map(([name, files]) => [key(name), files.map((f) => `/img/menu/${f}`)]));

export const sitePhotos = (name) => byName.get(key(name)) ?? [];
