import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { isDatabaseConfigured } from "@/lib/db";
import {
  createCategory,
  createItem,
  deleteCategory,
  deleteItem,
  getAdminMenu,
  moveItem,
  parsePrices,
  updateCategory,
  updateItem,
  updatePackage,
} from "@/lib/menu-store";

function unauthorized() {
  return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
}

function bad(error: string) {
  return NextResponse.json({ ok: false, error }, { status: 400 });
}

export async function GET() {
  const session = await getAdminSession();
  if (!session) return unauthorized();
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { ok: false, error: "DATABASE_URL is not configured." },
      { status: 503 },
    );
  }
  const menu = await getAdminMenu();
  return NextResponse.json({ ok: true, menu });
}

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) return unauthorized();
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { ok: false, error: "DATABASE_URL is not configured." },
      { status: 503 },
    );
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body.action !== "string") return bad("Missing action.");

  try {
    switch (body.action) {
      case "create-category":
      case "update-category": {
        const title = String(body.title ?? "").trim();
        if (title.length < 2 || title.length > 80) return bad("Category name is required.");
        const blurb = String(body.blurb ?? "").trim().slice(0, 240);
        if (body.action === "create-category") {
          const group = body.group === "drinks" ? "drinks" : body.group === "food" ? "food" : null;
          if (!group) return bad("Choose food or drinks.");
          await createCategory({ title, group, blurb });
        } else {
          const id = String(body.id ?? "");
          if (!id) return bad("Missing category.");
          await updateCategory(id, { title, blurb });
        }
        break;
      }
      case "delete-category": {
        const id = String(body.id ?? "");
        if (!id) return bad("Missing category.");
        await deleteCategory(id);
        break;
      }
      case "create-item":
      case "update-item": {
        const name = String(body.name ?? "").trim();
        if (name.length < 1 || name.length > 80) return bad("Dish name is required.");
        const categoryId = String(body.categoryId ?? "");
        if (!categoryId) return bad("Choose a category.");
        const prices = parsePrices(body.prices);
        if (!prices) return bad("Add at least one valid price.");
        const dietary =
          body.dietary === "veg" || body.dietary === "nonveg" ? body.dietary : "";
        const input = {
          categoryId,
          name,
          description: String(body.description ?? "").slice(0, 400),
          note: String(body.note ?? "").slice(0, 200),
          dietary,
          prices,
          featured: Boolean(body.featured),
        } as const;
        if (body.action === "create-item") await createItem(input);
        else {
          const id = String(body.id ?? "");
          if (!id) return bad("Missing dish.");
          await updateItem(id, input);
        }
        break;
      }
      case "delete-item": {
        const id = String(body.id ?? "");
        if (!id) return bad("Missing dish.");
        await deleteItem(id);
        break;
      }
      case "move-item": {
        const id = String(body.id ?? "");
        const direction = body.direction === "up" || body.direction === "down" ? body.direction : null;
        if (!id || !direction) return bad("Missing move.");
        await moveItem(id, direction);
        break;
      }
      case "update-package": {
        const id = String(body.id ?? "");
        const title = String(body.title ?? "").trim();
        const pricePerHead = Number(body.pricePerHead);
        const minPeopleNote = String(body.minPeopleNote ?? "").trim();
        const items = Array.isArray(body.items)
          ? body.items.map((item) => String(item).trim()).filter(Boolean).slice(0, 20)
          : [];
        if (!id || title.length < 2) return bad("Package name is required.");
        if (!Number.isFinite(pricePerHead) || pricePerHead < 0 || pricePerHead > 999) {
          return bad("Enter a valid price per head.");
        }
        if (!minPeopleNote || items.length === 0) return bad("Add the package note and at least one dish.");
        await updatePackage(id, {
          title,
          pricePerHead: Math.round(pricePerHead * 100) / 100,
          minPeopleNote: minPeopleNote.slice(0, 120),
          items: items.map((item) => item.slice(0, 180)),
          surchargeNote: String(body.surchargeNote ?? "").slice(0, 240),
        });
        break;
      }
      default:
        return bad("Unknown action.");
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save the menu.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }

  revalidatePath("/");
  const menu = await getAdminMenu();
  return NextResponse.json({ ok: true, menu });
}
