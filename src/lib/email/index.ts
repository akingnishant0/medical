/**
 * Transactional email helper powered by Resend (https://resend.com).
 * Fails closed in production if RESEND_API_KEY is not configured.
 */

export function isEmailResetConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export async function sendPasswordResetEmail(params: {
  to: string;
  resetUrl: string;
  accountLabel: string;
}): Promise<{ sent: boolean; devPreviewUrl?: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim() || "MediList <noreply@medilist.in>";

  if (!apiKey) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("RESEND_API_KEY is required in production.");
    }
    if (process.env.NODE_ENV !== "test") {
      console.log(`[DEV PASSWORD RESET EMAIL] ${params.to} (${params.accountLabel}): ${params.resetUrl}`);
    }
    return { sent: true, devPreviewUrl: params.resetUrl };
  }

  const safeLabel = params.accountLabel.replace(/[<>&"]/g, "");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [params.to],
      subject: "MediList.in — पासवर्ड रीसेट लिंक / Password Reset Link",
      html: `
        <div style="font-family:system-ui,-apple-system,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#0f172a">
          <h2 style="color:#0A5A72;margin:0 0 12px">MediList.in — पासवर्ड रीसेट</h2>
          <p style="font-size:14px;line-height:1.6">
            नमस्ते ${safeLabel},<br/>
            आपने अपने MediList खाते का पासवर्ड बदलने का अनुरोध किया है। नया पासवर्ड सेट करने के लिए नीचे दिए बटन पर क्लिक करें:
          </p>
          <p style="margin:20px 0">
            <a href="${params.resetUrl}" style="background:#0FA67A;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:700;display:inline-block">
              नया पासवर्ड सेट करें / Reset Password
            </a>
          </p>
          <p style="font-size:12px;color:#475569;line-height:1.5">
            यह लिंक केवल <strong>15 मिनट</strong> के लिए वैध है और एक बार उपयोग के बाद अपने आप समाप्त हो जाएगा।<br/>
            यदि आपने यह अनुरोध नहीं किया है, तो इस ईमेल को अनदेखा करें।
          </p>
        </div>
      `,
    }),
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Resend error (${res.status}): ${errText.slice(0, 180)}`);
  }

  return { sent: true };
}
