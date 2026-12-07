import { asc, eq } from "drizzle-orm";
import {
  cateringPackages as cateringSeed,
  featuredDishIds,
  menuCategories as staticCategories,
} from "@/data/menu";
import type { CateringPackage, MenuCategory, MenuItem, PriceVariant } from "@/data/menu";
import { getDb, isDatabaseConfigured } from "@/lib/db";
import {
  cateringPackages,
  menuCategories,
  menuItems,
  type MenuPrice,
} from "@/lib/db/schema";

export type EditableMenuItem = MenuItem & {
  featured: boolean;
  sortOrder: number;
};

export type EditableMenuCategory = Omit<MenuCategory, "items"> & {
  items: EditableMenuItem[];
};

export type PublicMenu = {
  categories: MenuCategory[];
  featured: MenuItem[];
  catering: CateringPackage[];
};

export type AdminMenu = {
  categories: EditableMenuCategory[];
  catering: CateringPackage[];
};

const FEATURED = new Set<string>(featuredDishIds);

function staticPublicMenu(): PublicMenu {
  const categories = staticCategories;
  const all = categories.flatMap((category) => category.items);
  const featured = featuredDishIds
    .map((id) => all.find((item) => item.id === id))
    .filter((item): item is MenuItem => Boolean(item));
  return { categories, featured, catering: cateringSeed };
}

function staticAdminMenu(): AdminMenu {
  const pub = staticPublicMenu();
  return {
    categories: pub.categories.map((category) => ({
      ...category,
      items: category.items.map((item, index) => ({
        ...item,
        featured: FEATURED.has(item.id),
        sortOrder: index,
      })),
    })),
    catering: pub.catering,
  };
}

function slugify(value: string) {
  const base = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return base || "item";
}

export function parsePrices(raw: unknown): PriceVariant[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 8) return null;
  const prices: PriceVariant[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") return null;
    const label = String((entry as { label?: unknown }).label ?? "").trim().slice(0, 12);
    const amount = Number((entry as { amount?: unknown }).amount);
    if (!Number.isFinite(amount) || amount < 0 || amount > 9999) return null;
    prices.push({ label, amount: Math.round(amount * 100) / 100 });
  }
  return prices;
}

async function nextId(prefix: string, taken: Set<string>) {
  let id = prefix;
  let n = 2;
  while (taken.has(id)) {
    id = `${prefix}-${n}`;
    n += 1;
  }
  return id;
}

export async function ensureMenuSeeded() {
  if (!isDatabaseConfigured()) return;
  const db = getDb();
  const existing = await db.select({ id: menuCategories.id }).from(menuCategories).limit(1);
  if (existing.length > 0) return;

  for (const [index, category] of staticCategories.entries()) {
    await db.insert(menuCategories).values({
      id: category.id,
      title: category.title,
      group: category.group === "drinks" ? "drinks" : "food",
      blurb: category.blurb ?? null,
      sortOrder: index,
      sourcePage: category.sourcePage,
    });
    for (const [itemIndex, item] of category.items.entries()) {
      const featuredIndex = featuredDishIds.indexOf(
        item.id as (typeof featuredDishIds)[number],
      );
      await db.insert(menuItems).values({
        id: item.id,
        categoryId: category.id,
        name: item.name,
        description: item.description ?? null,
        dietary: item.dietary ?? null,
        note: item.note ?? null,
        prices: item.prices as MenuPrice[],
        featured: featuredIndex >= 0,
        featuredOrder: featuredIndex >= 0 ? featuredIndex : 0,
        sortOrder: itemIndex,
        sourcePage: item.sourcePage,
      });
    }
  }

  for (const [index, pkg] of cateringSeed.entries()) {
    await db.insert(cateringPackages).values({
      id: pkg.id,
      title: pkg.title,
      dietary: pkg.dietary,
      pricePerHead: pkg.pricePerHead,
      minPeopleNote: pkg.minPeopleNote,
      items: pkg.items,
      surchargeNote: pkg.surchargeNote ?? null,
      sortOrder: index,
      sourcePage: pkg.sourcePage,
    });
  }
}

async function loadAdminMenu(): Promise<AdminMenu> {
  const db = getDb();
  const categories = await db
    .select()
    .from(menuCategories)
    .orderBy(asc(menuCategories.sortOrder), asc(menuCategories.title));
  const items = await db
    .select()
    .from(menuItems)
    .orderBy(asc(menuItems.sortOrder), asc(menuItems.name));
  const packages = await db
    .select()
    .from(cateringPackages)
    .orderBy(asc(cateringPackages.sortOrder));

  return {
    categories: categories.map((category) => ({
      id: category.id,
      title: category.title,
      group: category.group === "drinks" ? "drinks" : "food",
      blurb: category.blurb ?? undefined,
      sourcePage: category.sourcePage,
      items: items
        .filter((item) => item.categoryId === category.id)
        .map((item) => ({
          id: item.id,
          name: item.name,
          description: item.description ?? undefined,
          dietary:
            item.dietary === "veg" || item.dietary === "nonveg"
              ? item.dietary
              : undefined,
          note: item.note ?? undefined,
          prices: item.prices,
          sourcePage: item.sourcePage,
          featured: item.featured,
          sortOrder: item.sortOrder,
        })),
    })),
    catering: packages.map((pkg) => ({
      id: pkg.id,
      title: pkg.title,
      dietary: pkg.dietary === "veg" ? "veg" : "nonveg",
      pricePerHead: pkg.pricePerHead,
      minPeopleNote: pkg.minPeopleNote,
      items: pkg.items,
      surchargeNote: pkg.surchargeNote ?? undefined,
      sourcePage: pkg.sourcePage,
    })),
  };
}

function toPublic(menu: AdminMenu): PublicMenu {
  const categories: MenuCategory[] = menu.categories.map((category) => ({
    id: category.id,
    title: category.title,
    group: category.group,
    blurb: category.blurb,
    sourcePage: category.sourcePage,
    items: category.items.map(({ featured: _featured, sortOrder: _sort, ...item }) => item),
  }));
  const featured = menu.categories
    .flatMap((category) => category.items)
    .filter((item) => item.featured)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const featuredOrdered = [...featured].sort((a, b) => {
    const ai = featuredDishIds.indexOf(a.id as (typeof featuredDishIds)[number]);
    const bi = featuredDishIds.indexOf(b.id as (typeof featuredDishIds)[number]);
    if (ai === -1 && bi === -1) return a.name.localeCompare(b.name);
    if (ai === -1) return 1;
    if (bi === -1) return -1;
    return ai - bi;
  });
  return {
    categories,
    featured: featuredOrdered.map(({ featured: _f, sortOrder: _s, ...item }) => item),
    catering: menu.catering,
  };
}

export async function getPublicMenu(): Promise<PublicMenu> {
  if (!isDatabaseConfigured()) return staticPublicMenu();
  try {
    await ensureMenuSeeded();
    return toPublic(await loadAdminMenu());
  } catch {
    return staticPublicMenu();
  }
}

export async function getAdminMenu(): Promise<AdminMenu> {
  if (!isDatabaseConfigured()) return staticAdminMenu();
  await ensureMenuSeeded();
  return loadAdminMenu();
}

export async function createCategory(input: {
  title: string;
  group: "food" | "drinks";
  blurb?: string;
}) {
  const db = getDb();
  const rows = await db.select({ id: menuCategories.id, sortOrder: menuCategories.sortOrder }).from(menuCategories);
  const taken = new Set(rows.map((row) => row.id));
  const id = await nextId(slugify(input.title), taken);
  const sortOrder = rows.reduce((max, row) => Math.max(max, row.sortOrder), -1) + 1;
  await db.insert(menuCategories).values({
    id,
    title: input.title.trim(),
    group: input.group,
    blurb: input.blurb?.trim() || null,
    sortOrder,
    sourcePage: 0,
  });
  return id;
}

export async function updateCategory(id: string, input: { title: string; blurb?: string }) {
  const db = getDb();
  await db
    .update(menuCategories)
    .set({
      title: input.title.trim(),
      blurb: input.blurb?.trim() || null,
    })
    .where(eq(menuCategories.id, id));
}

export async function deleteCategory(id: string) {
  const db = getDb();
  await db.delete(menuItems).where(eq(menuItems.categoryId, id));
  await db.delete(menuCategories).where(eq(menuCategories.id, id));
}

export async function createItem(input: {
  categoryId: string;
  name: string;
  description?: string;
  dietary?: "veg" | "nonveg" | "";
  note?: string;
  prices: PriceVariant[];
  featured: boolean;
}) {
  const db = getDb();
  const rows = await db.select({ id: menuItems.id, sortOrder: menuItems.sortOrder, categoryId: menuItems.categoryId }).from(menuItems);
  const taken = new Set(rows.map((row) => row.id));
  const id = await nextId(slugify(input.name), taken);
  const inCategory = rows.filter((row) => row.categoryId === input.categoryId);
  const sortOrder = inCategory.reduce((max, row) => Math.max(max, row.sortOrder), -1) + 1;
  await db.insert(menuItems).values({
    id,
    categoryId: input.categoryId,
    name: input.name.trim(),
    description: input.description?.trim() || null,
    dietary: input.dietary || null,
    note: input.note?.trim() || null,
    prices: input.prices,
    featured: input.featured,
    featuredOrder: input.featured ? 100 : 0,
    sortOrder,
    sourcePage: 0,
  });
  return id;
}

export async function updateItem(
  id: string,
  input: {
    categoryId: string;
    name: string;
    description?: string;
    dietary?: "veg" | "nonveg" | "";
    note?: string;
    prices: PriceVariant[];
    featured: boolean;
  },
) {
  const db = getDb();
  await db
    .update(menuItems)
    .set({
      categoryId: input.categoryId,
      name: input.name.trim(),
      description: input.description?.trim() || null,
      dietary: input.dietary || null,
      note: input.note?.trim() || null,
      prices: input.prices,
      featured: input.featured,
    })
    .where(eq(menuItems.id, id));
}

export async function deleteItem(id: string) {
  const db = getDb();
  await db.delete(menuItems).where(eq(menuItems.id, id));
}

export async function moveItem(id: string, direction: "up" | "down") {
  const db = getDb();
  const current = await db.select().from(menuItems).where(eq(menuItems.id, id)).limit(1);
  const item = current[0];
  if (!item) return;
  const siblings = await db
    .select()
    .from(menuItems)
    .where(eq(menuItems.categoryId, item.categoryId))
    .orderBy(asc(menuItems.sortOrder), asc(menuItems.name));
  const index = siblings.findIndex((row) => row.id === id);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= siblings.length) return;
  const ordered = [...siblings];
  const [moved] = ordered.splice(index, 1);
  ordered.splice(target, 0, moved);
  for (const [order, row] of ordered.entries()) {
    if (row.sortOrder !== order) {
      await db.update(menuItems).set({ sortOrder: order }).where(eq(menuItems.id, row.id));
    }
  }
}

export async function updatePackage(
  id: string,
  input: {
    title: string;
    pricePerHead: number;
    minPeopleNote: string;
    items: string[];
    surchargeNote?: string;
  },
) {
  const db = getDb();
  await db
    .update(cateringPackages)
    .set({
      title: input.title.trim(),
      pricePerHead: input.pricePerHead,
      minPeopleNote: input.minPeopleNote.trim(),
      items: input.items,
      surchargeNote: input.surchargeNote?.trim() || null,
    })
    .where(eq(cateringPackages.id, id));
}
