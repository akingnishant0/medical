import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getStore, saveStore, makeId } from "@/lib/store";
import { sanitizeText, verifySessionToken } from "@/lib/security";
import { getFeatureFlags } from "@/lib/features";
import { doesStateRequireClinicEstReg } from "@/config/compliance";
import type { DoctorClinic } from "@/lib/types";

const createDoctorSchema = z.object({
  doctorName: z.string().min(2).max(100),
  qualification: z.string().min(2).max(100),
  registrationNo: z.string().min(3).max(60),
  councilName: z.string().min(2).max(100),
  clinicName: z.string().max(120).optional(),
  clinicAddress: z.string().min(4).max(200),
  district: z.string().max(80).optional().default(""),
  state: z.string().min(2).max(80).default("Uttar Pradesh"),
  timings: z.string().max(100).default("10:00-14:00, 17:00-20:00"),
  feesInr: z.number().nonnegative().nullable().optional(),
  establishmentRegNo: z.string().max(80).nullable().optional(),
});

function sanitizePublicDoctor(d: DoctorClinic) {
  const isVerified = d.verificationStatus === "verified";
  return {
    id: d.id,
    doctorName: d.doctorName,
    qualification: d.qualification,
    councilName: d.councilName,
    // Registration & establishment numbers appear on public pages ONLY after admin verifies them
    registrationNo: isVerified ? d.registrationNo : null,
    establishmentRegNo: isVerified ? d.establishmentRegNo : null,
    clinicName: d.clinicName,
    clinicAddress: d.clinicAddress,
    district: d.district,
    state: d.state,
    timings: d.timings,
    feesInr: d.feesInr,
    verified: isVerified,
    verificationLabel: isVerified ? "एडमिन द्वारा सत्यापित" : "सत्यापन लंबित (स्व-घोषित)",
  };
}

export async function GET(req: NextRequest) {
  if (!getFeatureFlags().FEATURE_DOCTOR_DIRECTORY) {
    return NextResponse.json(
      { error: "डॉक्टर निर्देशिका फ़ीचर अभी बंद है (FEATURE_DOCTOR_DIRECTORY=false)।" },
      { status: 403 }
    );
  }
  const state = getStore();
  const list = state.doctorClinics || [];
  let isAdmin = false;
  try {
    const adm = verifySessionToken(req.cookies.get("dy_admin_session")?.value);
    if (adm && (adm.role === "admin" || adm.role === "ops")) isAdmin = true;
  } catch {
    isAdmin = false;
  }

  if (isAdmin) {
    return NextResponse.json({ doctors: list });
  }
  return NextResponse.json({
    doctors: list.filter((d) => d.verificationStatus !== "rejected").map(sanitizePublicDoctor),
  });
}

export async function POST(req: NextRequest) {
  if (!getFeatureFlags().FEATURE_DOCTOR_DIRECTORY) {
    return NextResponse.json(
      { error: "डॉक्टर निर्देशिका फ़ीचर अभी बंद है (FEATURE_DOCTOR_DIRECTORY=false)।" },
      { status: 403 }
    );
  }
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "अमान्य JSON अनुरोध।" }, { status: 400 });
  }

  const parsed = createDoctorSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "डॉक्टर व क्लिनिक की सभी अनिवार्य जानकारी भरें।" }, { status: 400 });
  }

  if (
    doesStateRequireClinicEstReg(parsed.data.state) &&
    !parsed.data.establishmentRegNo?.trim()
  ) {
    return NextResponse.json(
      { error: `${parsed.data.state} में क्लिनिक एस्टैब्लिशमेंट रजिस्ट्रेशन नंबर अनिवार्य है।` },
      { status: 400 }
    );
  }

  const state = getStore();
  if (!state.doctorClinics) state.doctorClinics = [];

  const doc: DoctorClinic = {
    id: makeId("doc_cl"),
    doctorName: sanitizeText(parsed.data.doctorName, 100),
    qualification: sanitizeText(parsed.data.qualification, 100),
    registrationNo: sanitizeText(parsed.data.registrationNo, 60),
    councilName: sanitizeText(parsed.data.councilName, 100),
    clinicName: sanitizeText(parsed.data.clinicName || "", 120),
    clinicAddress: sanitizeText(parsed.data.clinicAddress, 200),
    district: sanitizeText(parsed.data.district, 80),
    state: sanitizeText(parsed.data.state, 80),
    timings: sanitizeText(parsed.data.timings, 100),
    feesInr: parsed.data.feesInr ?? null,
    establishmentRegNo: parsed.data.establishmentRegNo
      ? sanitizeText(parsed.data.establishmentRegNo, 80)
      : null,
    verificationStatus: "pending",
    verifiedBy: null,
    verifiedAt: null,
    createdAt: new Date().toISOString(),
  };

  state.doctorClinics.push(doc);
  saveStore(state);
  return NextResponse.json({ ok: true, doctor: sanitizePublicDoctor(doc) }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  let adm;
  try {
    adm = verifySessionToken(req.cookies.get("dy_admin_session")?.value);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!adm || (adm.role !== "admin" && adm.role !== "ops")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { id?: string; decision?: "verified" | "rejected" };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const state = getStore();
  const doc = (state.doctorClinics || []).find((d) => d.id === body.id);
  if (!doc) return NextResponse.json({ error: "Doctor/Clinic not found" }, { status: 404 });

  doc.verificationStatus = body.decision === "rejected" ? "rejected" : "verified";
  doc.verifiedBy = adm.name;
  doc.verifiedAt = new Date().toISOString();
  saveStore(state);

  return NextResponse.json({ ok: true, doctor: doc });
}
