import dns from "node:dns/promises";

export interface DomainDnsInstructions {
  domain: string;
  cnameHost: string;
  cnameTarget: string;
  aHost: string;
  aRecord: string;
  instructionsHi: string[];
  instructionsEn: string[];
}

export interface DnsCheckResult {
  domain: string;
  verified: boolean;
  matchedRecord: "CNAME" | "A" | null;
  foundValues: string[];
  messageHi: string;
  messageEn: string;
}

export interface CustomDomainProvider {
  name: string;
  attachDomain(domain: string): Promise<{ ok: boolean; providerStatus: string; note: string }>;
  removeDomain(domain: string): Promise<{ ok: boolean }>;
}

export function normalizeDomain(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/\.$/, "")
    .replace(/^www\./, "");
}

const RESERVED_DOMAIN_SUFFIXES = ["medilist.in", "vercel.app", "localhost", "local", "internal"];

export function isValidDomainName(domain: string): boolean {
  if (!domain || domain.length > 253) return false;
  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(domain)) return false;
  return !RESERVED_DOMAIN_SUFFIXES.some((s) => domain === s || domain.endsWith(`.${s}`));
}

export function getDnsInstructions(rawDomain: string): DomainDnsInstructions {
  const domain = normalizeDomain(rawDomain);
  const cnameTarget = process.env.CUSTOM_DOMAIN_CNAME_TARGET?.trim() || "cname.vercel-dns.com";
  const aRecord = process.env.CUSTOM_DOMAIN_A_RECORD?.trim() || "76.76.21.21";
  const isApex = domain.split(".").length === 2;

  return {
    domain,
    cnameHost: isApex ? "www" : domain.split(".")[0],
    cnameTarget,
    aHost: "@",
    aRecord,
    instructionsHi: [
      `1. जहाँ से आपने ${domain} खरीदा है (GoDaddy, Namecheap, Hostinger आदि), वहाँ DNS Settings खोलें।`,
      isApex
        ? `2. A रिकॉर्ड जोड़ें: Host "@" और Value "${aRecord}" (या www के लिए CNAME "${cnameTarget}")।`
        : `2. CNAME रिकॉर्ड जोड़ें: Host "${domain.split(".")[0]}" और Value "${cnameTarget}"।`,
      `3. सेव करने के बाद 5–15 मिनट रुकें और नीचे "जाँचें" बटन दबाएँ।`,
    ],
    instructionsEn: [
      `1. Open DNS Settings at your registrar for ${domain}.`,
      isApex
        ? `2. Add an A record: Host "@" -> Value "${aRecord}" (or CNAME for www -> "${cnameTarget}").`
        : `2. Add a CNAME record: Host "${domain.split(".")[0]}" -> Value "${cnameTarget}".`,
      `3. Wait 5–15 minutes and tap "Check DNS".`,
    ],
  };
}

/** Verify DNS CNAME or A records using Node's built-in resolver (zero paid services). */
export async function verifyDomainDns(rawDomain: string): Promise<DnsCheckResult> {
  const domain = normalizeDomain(rawDomain);
  if (!isValidDomainName(domain)) {
    return {
      domain,
      verified: false,
      matchedRecord: null,
      foundValues: [],
      messageHi: "डोमेन नाम सही नहीं है। उदाहरण: guptakirana.in या shop.guptakirana.in",
      messageEn: "Invalid domain format. Example: guptakirana.in or shop.guptakirana.in",
    };
  }

  const expectedCname = (process.env.CUSTOM_DOMAIN_CNAME_TARGET?.trim() || "cname.vercel-dns.com").toLowerCase();
  const expectedA = (process.env.CUSTOM_DOMAIN_A_RECORD?.trim() || "76.76.21.21").trim();
  const found: string[] = [];

  try {
    const cnames = await dns.resolveCname(domain);
    found.push(...cnames);
    if (cnames.some((c) => c.toLowerCase().replace(/\.$/, "") === expectedCname)) {
      return {
        domain,
        verified: true,
        matchedRecord: "CNAME",
        foundValues: cnames,
        messageHi: `DNS सही है! CNAME (${expectedCname}) मिल गया। अब आपका डोमेन सक्रिय है।`,
        messageEn: `DNS verified! Found CNAME (${expectedCname}).`,
      };
    }
  } catch {
    // Try A record next
  }

  try {
    const aRecords = await dns.resolve4(domain);
    found.push(...aRecords);
    if (aRecords.includes(expectedA)) {
      return {
        domain,
        verified: true,
        matchedRecord: "A",
        foundValues: aRecords,
        messageHi: `DNS सही है! A रिकॉर्ड (${expectedA}) मिल गया। अब आपका डोमेन सक्रिय है।`,
        messageEn: `DNS verified! Found A record (${expectedA}).`,
      };
    }
  } catch {
    // Not resolved yet
  }

  return {
    domain,
    verified: false,
    matchedRecord: null,
    foundValues: found,
    messageHi: `अभी DNS रिकॉर्ड मेल नहीं खा रहा। अपेक्षित: CNAME "${expectedCname}" या A "${expectedA}"।`,
    messageEn: `DNS record not matching yet. Expected CNAME "${expectedCname}" or A "${expectedA}".`,
  };
}

/**
 * Pluggable Vercel Custom Domain API adapter.
 * Runs in safe dry-run mode until VERCEL_TOKEN and VERCEL_PROJECT_ID are configured in .env.
 */
export const vercelDomainProvider: CustomDomainProvider = {
  name: "vercel",
  async attachDomain(domain) {
    const token = process.env.VERCEL_TOKEN?.trim();
    const projectId = process.env.VERCEL_PROJECT_ID?.trim();
    if (!token || !projectId) {
      return {
        ok: true,
        providerStatus: "dry_run_pending_env",
        note: "VERCEL_TOKEN / VERCEL_PROJECT_ID सेट नहीं हैं — डोमेन स्थानीय रूप से सेव हो गया है।",
      };
    }
    const res = await fetch(`https://api.vercel.com/v10/projects/${projectId}/domains`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name: domain }),
    });
    if (!res.ok) {
      const errText = await res.text();
      return { ok: false, providerStatus: `error_${res.status}`, note: errText.slice(0, 200) };
    }
    return { ok: true, providerStatus: "attached", note: "Domain attached on Vercel." };
  },
  async removeDomain(domain) {
    const token = process.env.VERCEL_TOKEN?.trim();
    const projectId = process.env.VERCEL_PROJECT_ID?.trim();
    if (!token || !projectId) return { ok: true };
    const res = await fetch(
      `https://api.vercel.com/v9/projects/${projectId}/domains/${encodeURIComponent(domain)}`,
      { method: "DELETE", headers: { Authorization: `Bearer ${token}` } }
    );
    return { ok: res.ok };
  },
};
