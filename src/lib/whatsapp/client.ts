import { getStore, saveStore, makeId } from "../store";
import type { WhatsappMessage } from "../types";

export interface OutboundWhatsappInput {
  to: string;
  body: string;
  messageType?: "text" | "interactive" | "template";
  template?: {
    name: string;
    languageCode?: string;
    parameters?: string[];
  };
  metadata?: Record<string, unknown>;
}

/**
 * Send a WhatsApp message via Meta Cloud API when configured,
 * and always log it locally so the Admin/Simulator UI shows exact conversation history.
 */
export async function sendWhatsappMessage(input: OutboundWhatsappInput): Promise<WhatsappMessage> {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;

  if (token && phoneNumberId) {
    try {
      const payload =
        input.messageType === "template" && input.template
          ? {
              messaging_product: "whatsapp",
              to: input.to,
              type: "template",
              template: {
                name: input.template.name,
                language: { code: input.template.languageCode || "hi" },
                components: input.template.parameters?.length
                  ? [
                      {
                        type: "body",
                        parameters: input.template.parameters.map((text) => ({
                          type: "text",
                          text,
                        })),
                      },
                    ]
                  : undefined,
              },
            }
          : {
              messaging_product: "whatsapp",
              to: input.to,
              type: "text",
              text: { body: input.body },
            };

      await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
    } catch (err) {
      console.error("WhatsApp Cloud API send failed:", err);
    }
  }

  const state = getStore();
  const msg: WhatsappMessage = {
    id: makeId("wa"),
    phone: input.to,
    direction: "outbound",
    messageType: input.messageType === "template" ? "interactive" : input.messageType || "text",
    body: input.body,
    metadata: input.template ? { ...input.metadata, template: input.template } : input.metadata,
    createdAt: new Date().toISOString(),
  };
  state.whatsappMessages.push(msg);
  saveStore(state);
  return msg;
}

export function logInboundWhatsappMessage(
  phone: string,
  body: string,
  messageType: "text" | "audio" | "image" = "text",
  metadata?: Record<string, unknown>
): WhatsappMessage {
  const state = getStore();
  const msg: WhatsappMessage = {
    id: makeId("wa"),
    phone,
    direction: "inbound",
    messageType,
    body,
    metadata,
    createdAt: new Date().toISOString(),
  };
  state.whatsappMessages.push(msg);
  saveStore(state);
  return msg;
}
