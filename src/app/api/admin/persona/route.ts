import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getStore, saveStore } from "@/lib/store";
import { verifySessionToken } from "@/lib/security";

const personaSchema = z.object({
  personaPrompt: z.string().min(20).max(4000),
  defaultCheckinTime: z.string().regex(/^\d{2}:\d{2}$/),
});

export async function POST(req: NextRequest) {
  const session = verifySessionToken(req.cookies.get("dy_admin_session")?.value);
  if (!session || session.role !== "admin") {
    return NextResponse.json({ error: "Admin role required" }, { status: 403 });
  }
  const parsed = personaSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid persona input" }, { status: 400 });
  }
  const state = getStore();
  state.assistantConfig = {
    key: "default",
    personaPrompt: parsed.data.personaPrompt,
    defaultCheckinTime: parsed.data.defaultCheckinTime,
    updatedAt: new Date().toISOString(),
  };
  saveStore(state);
  return NextResponse.json({ ok: true, assistantConfig: state.assistantConfig });
}
