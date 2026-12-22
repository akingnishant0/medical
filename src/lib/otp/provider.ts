import { normalizePhone } from "../security";

export interface MobileOtpSendResult {
  sent: boolean;
  devPreviewOtp?: string;
}

export interface MobileOtpProvider {
  name: string;
  sendOtp(params: { phone: string; otp: string; purpose: string }): Promise<MobileOtpSendResult>;
}

/**
 * MSG91 OTP v5 adapter with DLT template ID from environment variables.
 * Kept off unless OTP_PROVIDER=msg91 and MSG91_AUTH_KEY + MSG91_DLT_TEMPLATE_ID are set.
 */
export const msg91OtpProvider: MobileOtpProvider = {
  name: "msg91",
  async sendOtp({ phone, otp }) {
    const authKey = process.env.MSG91_AUTH_KEY?.trim();
    const templateId = process.env.MSG91_DLT_TEMPLATE_ID?.trim();
    if (!authKey || !templateId) {
      throw new Error("MSG91 OTP requires MSG91_AUTH_KEY and MSG91_DLT_TEMPLATE_ID.");
    }

    const res = await fetch("https://control.msg91.com/api/v5/otp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        authkey: authKey,
      },
      body: JSON.stringify({
        template_id: templateId,
        mobile: normalizePhone(phone),
        otp,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`MSG91 error (${res.status}): ${errText.slice(0, 200)}`);
    }

    return { sent: true, devPreviewOtp: undefined };
  },
};

/**
 * Fail-closed "none" provider:
 * - Production: refuses to send ("जल्द आ रहा है").
 * - Local dev: prints OTP to server console only.
 */
export const noneOtpProvider: MobileOtpProvider = {
  name: "none",
  async sendOtp({ phone, otp, purpose }) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("मोबाइल OTP जल्द आ रहा है। कृपया ईमेल और पासवर्ड से लॉगिन करें।");
    }
    if (process.env.NODE_ENV !== "test") {
      console.log(`[DEV MOBILE OTP] ${normalizePhone(phone)} (${purpose}): ${otp} (valid 10 min)`);
    }
    return { sent: true, devPreviewOtp: undefined };
  },
};

export function getMobileOtpStatus(): {
  available: boolean;
  provider: string;
  labelHi: string;
} {
  const name = (process.env.OTP_PROVIDER || "").trim().toLowerCase() || "none";
  if (process.env.NODE_ENV === "production") {
    if (name === "msg91") {
      const ready = Boolean(process.env.MSG91_AUTH_KEY?.trim() && process.env.MSG91_DLT_TEMPLATE_ID?.trim());
      return {
        available: ready,
        provider: "msg91",
        labelHi: ready ? "OTP भेजें" : "जल्द आ रहा है",
      };
    }
    if (name === "whatsapp") {
      const ready = Boolean(process.env.WHATSAPP_TOKEN?.trim() && process.env.WHATSAPP_PHONE_NUMBER_ID?.trim());
      return {
        available: ready,
        provider: "whatsapp",
        labelHi: ready ? "OTP भेजें" : "जल्द आ रहा है",
      };
    }
    return {
      available: false,
      provider: "none",
      labelHi: "जल्द आ रहा है",
    };
  }

  return {
    available: true,
    provider: name,
    labelHi: "OTP भेजें",
  };
}
