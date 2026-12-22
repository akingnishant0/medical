import { NextRequest, NextResponse } from "next/server";
import {
  UP_DISTRICTS,
  UP_DIVISIONS,
  findUpDistrictCandidates,
  isValidUpPincode,
} from "@/data/up-districts";

/**
 * Public, lightweight list of all 75 Uttar Pradesh districts and 18 divisions.
 * Note: Uses district HQ representative PINs plus select major towns; full locality PIN
 * coverage requires importing the official India Post dataset.
 */
export async function GET(req: NextRequest) {
  const division = req.nextUrl.searchParams.get("division");
  const pincode = (req.nextUrl.searchParams.get("pincode") || "").trim();
  const q = (req.nextUrl.searchParams.get("q") || "").trim().toLowerCase();

  if (pincode) {
    if (!isValidUpPincode(pincode)) {
      return NextResponse.json(
        { error: "अमान्य उत्तर प्रदेश पिन कोड (20xxxx–28xxxx)।" },
        { status: 400 }
      );
    }
    const result = findUpDistrictCandidates(pincode);
    return NextResponse.json(
      {
        state: "Uttar Pradesh",
        stateHi: "उत्तर प्रदेश",
        pincode,
        exact: result.exact || null,
        ambiguous: result.ambiguous,
        candidates: result.candidates,
        note: "Representative HQ PIN mapping — confirm district when ambiguous.",
      },
      { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=86400" } }
    );
  }

  const districts = UP_DISTRICTS.filter((d) => {
    if (division && d.divisionEn.toLowerCase() !== division.toLowerCase()) return false;
    if (
      q &&
      !d.nameEn.toLowerCase().includes(q) &&
      !d.nameHi.includes(q) &&
      !d.pincode.includes(q) &&
      !(d.additionalPincodes?.some((p) => p.includes(q)) ?? false) &&
      !d.slug.includes(q)
    ) {
      return false;
    }
    return true;
  });

  return NextResponse.json(
    {
      state: "Uttar Pradesh",
      stateHi: "उत्तर प्रदेश",
      totalDistricts: UP_DISTRICTS.length,
      divisions: UP_DIVISIONS,
      districts,
    },
    { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=86400" } }
  );
}
