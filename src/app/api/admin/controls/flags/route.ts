import { NextRequest, NextResponse } from "next/server";
import { requireAdminCapability, isGuardResponse } from "@/lib/admin/guard";
import { flagWarnings, listFlagsForAdmin } from "@/lib/admin/flags";
import { getFeatureFlags } from "@/lib/features";

/** Read-only. Flags come only from env and are changed in Vercel. */
export async function GET(req: NextRequest) {
  const admin = requireAdminCapability(req, "view");
  if (isGuardResponse(admin)) return admin;
  const flags = getFeatureFlags();
  return NextResponse.json({
    readOnly: true,
    noteHi: "Vercel में बदलें",
    flags: listFlagsForAdmin(flags),
    warnings: flagWarnings(flags),
  });
}

export async function POST() {
  return NextResponse.json(
    { error: "फ़ीचर फ़्लैग यहाँ से नहीं बदलते। Vercel में बदलें।" },
    { status: 405 }
  );
}
