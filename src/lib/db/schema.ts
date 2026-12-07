import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export type MenuPrice = { label: string; amount: number };

export const reservations = pgTable(
  "reservations",
  {
    id: text("id").primaryKey(),
    code: text("code").notNull().unique(),
    date: text("date").notNull(),
    guests: text("guests").notNull(),
    guestCount: integer("guest_count").notNull(),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    phoneDigits: text("phone_digits").notNull(),
    email: text("email").notNull(),
    notes: text("notes"),
    status: text("status").notNull().default("submitted"),
    staffNote: text("staff_note"),
    updatedBy: text("updated_by"),
    capacityFlag: integer("capacity_flag").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
  },
  (table) => [
    index("reservations_date_idx").on(table.date),
    index("reservations_status_idx").on(table.status),
    index("reservations_phone_date_idx").on(table.phoneDigits, table.date),
  ],
);

export type ReservationRow = typeof reservations.$inferSelect;
export type NewReservationRow = typeof reservations.$inferInsert;

export const menuCategories = pgTable("menu_categories", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  group: text("group").notNull(),
  blurb: text("blurb"),
  sortOrder: integer("sort_order").notNull().default(0),
  sourcePage: integer("source_page").notNull().default(0),
});

export const menuItems = pgTable(
  "menu_items",
  {
    id: text("id").primaryKey(),
    categoryId: text("category_id").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    dietary: text("dietary"),
    note: text("note"),
    prices: jsonb("prices").$type<MenuPrice[]>().notNull(),
    featured: boolean("featured").notNull().default(false),
    featuredOrder: integer("featured_order").notNull().default(0),
    sortOrder: integer("sort_order").notNull().default(0),
    sourcePage: integer("source_page").notNull().default(0),
  },
  (table) => [index("menu_items_category_idx").on(table.categoryId)],
);

export const cateringPackages = pgTable("catering_packages", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  dietary: text("dietary").notNull(),
  pricePerHead: doublePrecision("price_per_head").notNull(),
  minPeopleNote: text("min_people_note").notNull(),
  items: jsonb("items").$type<string[]>().notNull(),
  surchargeNote: text("surcharge_note"),
  sortOrder: integer("sort_order").notNull().default(0),
  sourcePage: integer("source_page").notNull().default(0),
});
