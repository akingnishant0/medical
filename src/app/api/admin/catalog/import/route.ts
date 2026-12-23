import { NextRequest, NextResponse } from "next/server";
import { parseCatalogCsv } from "@/lib/csv";
import { importCatalogItemsRepo } from "@/lib/repo";
import { requireAdminSession } from "@/lib/security";

export async function POST(req: NextRequest) {
  const session = requireAdminSession(req.cookies.get("dy_admin_session")?.value);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: { csvText?: string };
  try {
    body = (await req.json()) as { csvText?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const { csvText } = body;
  if (!csvText || typeof csvText !== "string" || !csvText.trim()) {
    return NextResponse.json({ error: "कृपया CSV फ़ाइल चुनें या डेटा पेस्ट करें।" }, { status: 400 });
  }

  const { items, errors } = parseCatalogCsv(csvText);
  if (items.length === 0) {
    return NextResponse.json({ error: "CSV में कोई सही आइटम नहीं मिला।", errors }, { status: 400 });
  }

  const result = await importCatalogItemsRepo(items);
  return NextResponse.json({ ok: true, ...result, errors });
}
