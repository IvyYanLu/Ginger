import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { MENU_PHOTOS } from "../lib/photos.js";
import { normalizeMenu } from "../lib/square.js";
import { objects, location, env } from "./fixtures/catalog.js";

// The fixture menu with one item renamed.
function itemNamed(from, to) {
  const objs = structuredClone(objects);
  objs.find((o) => o.item_data?.name === from).item_data.name = to;
  const warn = console.warn;
  console.warn = () => {}; // the fixture's excluded items are expected
  const { menu } = normalizeMenu(objs, location, env);
  console.warn = warn;
  return menu.categories.flatMap((c) => c.items).find((i) => i.name === to);
}

test("an item with no Square photo uses the site's photo for its name", () => {
  const it = itemNamed("Gyoza", "fried gyoza "); // case and spacing don't matter
  assert.equal(it.image, "/img/menu/fried-gyoza.jpg");
  assert.equal(it.images, undefined);
});
test("an item with several site photos lists them all, main photo first", () => {
  const it = itemNamed("Gyoza", "Sashimi Don");
  assert.equal(it.image, "/img/menu/sashimi-don-salmon.jpg");
  assert.deepEqual(it.images, ["/img/menu/sashimi-don-salmon.jpg", "/img/menu/sashimi-don-tuna.jpg"]);
});
test("a Square photo wins over the site's photos", () => {
  const it = itemNamed("Edamame", "Sashimi Don");
  assert.equal(it.image, "https://img.example/edamame.jpg");
  assert.equal(it.images, undefined);
});
test("every listed photo exists, and every photo is listed", () => {
  const listed = [...new Set(Object.values(MENU_PHOTOS).flat())].sort();
  for (const f of listed) assert.ok(existsSync(new URL(`../public/img/menu/${f}`, import.meta.url)), f);
  assert.deepEqual(readdirSync(new URL("../public/img/menu/", import.meta.url)).filter((f) => !f.startsWith(".")).sort(), listed);
});
