import { NextResponse } from "next/server";
import { getFeatureFlags } from "@/lib/features";

export async function GET() {
  return NextResponse.json(getFeatureFlags());
}
