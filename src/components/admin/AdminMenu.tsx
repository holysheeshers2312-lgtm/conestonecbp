"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import { formatPrice, type PriceVariant } from "@/data/menu";
import type { AdminMenu as AdminMenuData, EditableMenuItem } from "@/lib/menu-store";

type Draft = {
  id: string | null;
  categoryId: string;
  name: string;
  description: string;
  note: string;
  dietary: "" | "veg" | "nonveg";
  featured: boolean;
  prices: PriceVariant[];
};

const emptyDraft = (categoryId: string): Draft => ({
  id: null,
  categoryId,
  name: "",
  description: "",
  note: "",
  dietary: "",
  featured: false,
  prices: [{ label: "", amount: 0 }],
});

function priceLabel(prices: PriceVariant[]) {
  return prices
    .map((price) =>
      price.label ? `${price.label} ${formatPrice(price.amount)}` : formatPrice(price.amount),
    )
    .join(" · ");
}

export function AdminMenu() {
  const [menu, setMenu] = useState<AdminMenuData | null>(null);
  const [tab, setTab] = useState<"dishes" | "catering">("dishes");
  const [categoryId, setCategoryId] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [categoryTitle, setCategoryTitle] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [newGroup, setNewGroup] = useState<"food" | "drinks">("food");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const draftRef = useRef<HTMLFormElement>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/menu");
    const data = await res.json();
    if (!res.ok || !data.ok) {
      setMessage(data.error || "Could not load the menu.");
      return;
    }
    setMenu(data.menu);
    setCategoryId((current) => current || data.menu.categories[0]?.id || "");
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const category = useMemo(
    () => menu?.categories.find((row) => row.id === categoryId) ?? menu?.categories[0],
    [menu, categoryId],
  );

  useEffect(() => {
    setCategoryTitle(category?.title ?? "");
  }, [category?.id, category?.title]);

  async function save(action: string, payload: Record<string, unknown>) {
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/admin/menu", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...payload }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setMessage(data.error || "Could not save.");
        return false;
      }
      setMenu(data.menu);
      setMessage("Saved. The public site is updated.");
      return true;
    } catch {
      setMessage("Could not reach the server.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  function openItem(item?: EditableMenuItem) {
    if (!category) return;
    if (!item) {
      setDraft(emptyDraft(category.id));
    } else {
      setDraft({
        id: item.id,
        categoryId: category.id,
        name: item.name,
        description: item.description ?? "",
        note: item.note ?? "",
        dietary: item.dietary ?? "",
        featured: item.featured,
        prices: item.prices.map((price) => ({ ...price })),
      });
    }
    requestAnimationFrame(() => {
      draftRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      draftRef.current?.querySelector<HTMLInputElement>("input")?.focus();
    });
  }

  async function onSaveItem(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    const ok = await save(draft.id ? "update-item" : "create-item", {
      id: draft.id,
      categoryId: draft.categoryId,
      name: draft.name,
      description: draft.description,
      note: draft.note,
      dietary: draft.dietary,
      featured: draft.featured,
      prices: draft.prices,
    });
    if (ok) setDraft(null);
  }

  if (!menu) {
    return <p className="text-sm text-muted">{message || "Loading menu…"}</p>;
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl text-ink md:text-4xl">Menu</h1>
          <p className="mt-1 text-sm text-muted">
            Edit dishes, prices, and catering. Guests see the change on the site right away.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            className="admin-chip"
            data-active={tab === "dishes"}
            onClick={() => setTab("dishes")}
          >
            Dishes
          </button>
          <button
            type="button"
            className="admin-chip"
            data-active={tab === "catering"}
            onClick={() => setTab("catering")}
          >
            Catering
          </button>
        </div>
      </div>

      {message ? <p className="mb-4 text-sm text-ink">{message}</p> : null}

      {tab === "catering" ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {menu.catering.map((pkg) => (
            <CateringEditor
              key={pkg.id}
              pkg={pkg}
              busy={busy}
              onSave={(payload) => void save("update-package", payload)}
            />
          ))}
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
          <div className="space-y-2">
            {menu.categories.map((row) => (
              <button
                key={row.id}
                type="button"
                onClick={() => {
                  setCategoryId(row.id);
                  setDraft(null);
                }}
                className={`admin-nav-item w-full ${row.id === category?.id ? "is-active" : ""}`}
              >
                <span className="min-w-0 flex-1 truncate text-left">{row.title}</span>
                <span className="text-xs text-muted">{row.items.length}</span>
              </button>
            ))}
            <form
              className="mt-4 space-y-2 border-t border-ink/10 pt-4"
              onSubmit={(event) => {
                event.preventDefault();
                if (!newCategory.trim()) return;
                void save("create-category", { title: newCategory, group: newGroup });
                setNewCategory("");
              }}
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">New category</p>
              <input
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="Category name"
                className="admin-menu-field"
              />
              <select
                value={newGroup}
                onChange={(e) => setNewGroup(e.target.value === "drinks" ? "drinks" : "food")}
                className="admin-menu-field"
              >
                <option value="food">Food</option>
                <option value="drinks">Drinks</option>
              </select>
              <button type="submit" className="admin-chip" disabled={busy}>
                Add category
              </button>
            </form>
          </div>

          <div>
            {category ? (
              <>
                <form
                  className="mb-4 flex flex-wrap items-center gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void save("update-category", { id: category.id, title: categoryTitle });
                  }}
                >
                  <input
                    value={categoryTitle}
                    onChange={(e) => setCategoryTitle(e.target.value)}
                    className="admin-menu-field min-w-[16rem] flex-1"
                    aria-label="Category name"
                  />
                  <button type="submit" className="admin-chip" disabled={busy}>
                    Rename
                  </button>
                  <button
                    type="button"
                    className="admin-chip"
                    disabled={busy}
                    onClick={() => {
                      if (!window.confirm(`Delete “${category.title}” and its dishes?`)) return;
                      void save("delete-category", { id: category.id });
                      setCategoryId("");
                      setDraft(null);
                    }}
                  >
                    Delete category
                  </button>
                </form>

                {draft ? (
                  <form
                    ref={draftRef}
                    onSubmit={onSaveItem}
                    className="mb-4 space-y-3 rounded-2xl border border-ink/15 bg-paper p-4 shadow-[0_12px_32px_-20px_color-mix(in_srgb,var(--ink)_35%,transparent)]"
                  >
                    <p className="font-display text-xl text-ink">{draft.id ? "Edit dish" : "New dish"}</p>
                    <label className="block text-sm text-ink">
                      Name
                      <input
                        required
                        value={draft.name}
                        onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                        className="admin-menu-field mt-1"
                      />
                    </label>
                    <label className="block text-sm text-ink">
                      Description
                      <textarea
                        value={draft.description}
                        onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                        rows={2}
                        className="admin-menu-field mt-1"
                      />
                    </label>
                    <label className="block text-sm text-ink">
                      Note
                      <input
                        value={draft.note}
                        onChange={(e) => setDraft({ ...draft, note: e.target.value })}
                        className="admin-menu-field mt-1"
                      />
                    </label>
                    <div className="flex flex-wrap gap-3">
                      <label className="text-sm text-ink">
                        Category
                        <select
                          value={draft.categoryId}
                          onChange={(e) => setDraft({ ...draft, categoryId: e.target.value })}
                          className="admin-menu-field mt-1"
                        >
                          {menu.categories.map((row) => (
                            <option key={row.id} value={row.id}>
                              {row.title}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-sm text-ink">
                        Dietary
                        <select
                          value={draft.dietary}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              dietary: e.target.value === "veg" || e.target.value === "nonveg" ? e.target.value : "",
                            })
                          }
                          className="admin-menu-field mt-1"
                        >
                          <option value="">None</option>
                          <option value="veg">Veg</option>
                          <option value="nonveg">Non-veg</option>
                        </select>
                      </label>
                      <label className="flex items-center gap-2 self-end pb-2 text-sm text-ink">
                        <input
                          type="checkbox"
                          checked={draft.featured}
                          onChange={(e) => setDraft({ ...draft, featured: e.target.checked })}
                        />
                        Show in homepage highlights
                      </label>
                    </div>
                    <div className="space-y-2">
                      <p className="text-sm text-ink">Prices</p>
                      {draft.prices.map((price, index) => (
                        <div key={index} className="flex gap-2">
                          <input
                            value={price.label}
                            placeholder="Size (optional)"
                            onChange={(e) => {
                              const prices = draft.prices.map((row, i) =>
                                i === index ? { ...row, label: e.target.value } : row,
                              );
                              setDraft({ ...draft, prices });
                            }}
                            className="admin-menu-field w-32"
                          />
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            required
                            value={Number.isFinite(price.amount) ? price.amount : ""}
                            onChange={(e) => {
                              const raw = e.target.value;
                              const amount = raw === "" ? Number.NaN : Number(raw);
                              const prices = draft.prices.map((row, i) =>
                                i === index ? { ...row, amount } : row,
                              );
                              setDraft({ ...draft, prices });
                            }}
                            className="admin-menu-field w-32"
                          />
                          <button
                            type="button"
                            className="admin-chip"
                            disabled={draft.prices.length === 1}
                            onClick={() =>
                              setDraft({
                                ...draft,
                                prices: draft.prices.filter((_, i) => i !== index),
                              })
                            }
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        className="admin-chip"
                        onClick={() =>
                          setDraft({ ...draft, prices: [...draft.prices, { label: "", amount: 0 }] })
                        }
                      >
                        Add price
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <button type="submit" className="admin-chip" data-active="true" disabled={busy}>
                        Save dish
                      </button>
                      <button type="button" className="admin-chip" onClick={() => setDraft(null)}>
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : null}

                <div className="admin-table-wrap">
                  <table className="admin-table admin-table--menu">
                    <thead>
                      <tr>
                        <th>Dish</th>
                        <th>Price</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {category.items.length === 0 ? (
                        <tr>
                          <td colSpan={3} className="py-8 text-center text-sm text-muted">
                            No dishes in this category yet.
                          </td>
                        </tr>
                      ) : (
                        category.items.map((item, index) => (
                          <tr key={item.id}>
                            <td>
                              <p className="font-medium text-ink">{item.name}</p>
                              {item.description ? (
                                <p className="mt-1 max-w-md text-xs text-muted">{item.description}</p>
                              ) : null}
                            </td>
                            <td className="whitespace-nowrap text-sm">{priceLabel(item.prices)}</td>
                            <td>
                              <div className="flex justify-end gap-1">
                                <button
                                  type="button"
                                  className="admin-icon-btn"
                                  aria-label="Move up"
                                  disabled={busy || index === 0}
                                  onClick={() => void save("move-item", { id: item.id, direction: "up" })}
                                >
                                  <ChevronUp className="size-4" />
                                </button>
                                <button
                                  type="button"
                                  className="admin-icon-btn"
                                  aria-label="Move down"
                                  disabled={busy || index === category.items.length - 1}
                                  onClick={() => void save("move-item", { id: item.id, direction: "down" })}
                                >
                                  <ChevronDown className="size-4" />
                                </button>
                                <button type="button" className="admin-chip" onClick={() => openItem(item)}>
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  className="admin-icon-btn"
                                  aria-label={`Delete ${item.name}`}
                                  onClick={() => {
                                    if (!window.confirm(`Delete “${item.name}”?`)) return;
                                    void save("delete-item", { id: item.id });
                                  }}
                                >
                                  <Trash2 className="size-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <button
                  type="button"
                  className="admin-chip mt-2 inline-flex items-center gap-1"
                  onClick={() => openItem()}
                >
                  <Plus className="size-4" />
                  Add dish
                </button>
              </>
            ) : (
              <p className="text-sm text-muted">Add a category to start.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function CateringEditor({
  pkg,
  busy,
  onSave,
}: {
  pkg: AdminMenuData["catering"][number];
  busy: boolean;
  onSave: (payload: Record<string, unknown>) => void;
}) {
  const [title, setTitle] = useState(pkg.title);
  const [price, setPrice] = useState(String(pkg.pricePerHead));
  const [minPeopleNote, setMinPeopleNote] = useState(pkg.minPeopleNote);
  const [items, setItems] = useState(pkg.items.join("\n"));
  const [surchargeNote, setSurchargeNote] = useState(pkg.surchargeNote ?? "");

  useEffect(() => {
    setTitle(pkg.title);
    setPrice(String(pkg.pricePerHead));
    setMinPeopleNote(pkg.minPeopleNote);
    setItems(pkg.items.join("\n"));
    setSurchargeNote(pkg.surchargeNote ?? "");
  }, [pkg]);

  return (
    <form
      className="space-y-3 rounded-2xl border border-ink/10 bg-paper p-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSave({
          id: pkg.id,
          title,
          pricePerHead: Number(price),
          minPeopleNote,
          items: items.split("\n"),
          surchargeNote,
        });
      }}
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">
        {pkg.dietary === "veg" ? "Veg" : "Non-veg"}
      </p>
      <input value={title} onChange={(e) => setTitle(e.target.value)} className="admin-menu-field" />
      <label className="block text-sm text-ink">
        Price per head
        <input
          type="number"
          min={0}
          step="0.01"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          className="admin-menu-field mt-1"
        />
      </label>
      <label className="block text-sm text-ink">
        Who it is for
        <input
          value={minPeopleNote}
          onChange={(e) => setMinPeopleNote(e.target.value)}
          className="admin-menu-field mt-1"
        />
      </label>
      <label className="block text-sm text-ink">
        Dishes (one per line)
        <textarea
          value={items}
          onChange={(e) => setItems(e.target.value)}
          rows={8}
          className="admin-menu-field mt-1"
        />
      </label>
      <label className="block text-sm text-ink">
        Surcharge note
        <textarea
          value={surchargeNote}
          onChange={(e) => setSurchargeNote(e.target.value)}
          rows={2}
          className="admin-menu-field mt-1"
        />
      </label>
      <button type="submit" className="admin-chip" data-active="true" disabled={busy}>
        Save package
      </button>
    </form>
  );
}
