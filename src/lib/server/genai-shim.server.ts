// Adapter that keeps the original @google/genai call shape used by the LabelSense API
// handlers while sending every request through the Lovable AI Gateway.
import { GatewayError, generateSpeech, streamChatCompletion } from "@lovable.dev/ai-gateway";

export const PRIMARY_MODEL = "google/gemini-4-hydrogen" as const;
export const FALLBACK_MODEL = "google/gemini-3.1-flash-lite" as const;
export type ChatModel = typeof PRIMARY_MODEL | typeof FALLBACK_MODEL;

export const Type = {
  OBJECT: "object",
  STRING: "string",
  NUMBER: "number",
  INTEGER: "integer",
  BOOLEAN: "boolean",
  ARRAY: "array",
} as const;

export const ThinkingLevel = { LOW: "low", MEDIUM: "medium", HIGH: "high" } as const;

interface GenAiPart {
  text?: string;
  inlineData?: { mimeType: string; data: string };
}
interface GenAiContent {
  role?: string;
  parts: GenAiPart[];
}
export interface GenerateContentParams {
  model: string;
  contents: string | GenAiContent | GenAiContent[];
  config?: {
    systemInstruction?: string;
    responseMimeType?: string;
    responseSchema?: Record<string, unknown>;
    thinkingConfig?: { thinkingLevel?: string };
  };
}

type UserPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };
type ChatMessage =
  | { role: "system"; content: string }
  | { role: "assistant"; content: string }
  | { role: "user"; content: string | UserPart[] };

function toMessages(params: GenerateContentParams): ChatMessage[] {
  const messages: ChatMessage[] = [];
  const system = params.config?.systemInstruction;
  if (system) messages.push({ role: "system", content: system });

  const list: GenAiContent[] =
    typeof params.contents === "string"
      ? [{ role: "user", parts: [{ text: params.contents }] }]
      : Array.isArray(params.contents)
        ? params.contents
        : [params.contents];

  for (const item of list) {
    const text = item.parts
      .map((p) => p.text ?? "")
      .filter(Boolean)
      .join("\n");
    if (item.role === "model") {
      messages.push({ role: "assistant", content: text });
      continue;
    }
    const hasImage = item.parts.some((p) => p.inlineData);
    if (!hasImage) {
      messages.push({ role: "user", content: text });
      continue;
    }
    const parts: UserPart[] = [];
    for (const p of item.parts) {
      if (p.inlineData) {
        parts.push({
          type: "image_url",
          image_url: { url: `data:${p.inlineData.mimeType};base64,${p.inlineData.data}` },
        });
      } else if (p.text) {
        parts.push({ type: "text", text: p.text });
      }
    }
    messages.push({ role: "user", content: parts });
  }
  return messages;
}

function toError(err: unknown): Error {
  if (err instanceof GatewayError) {
    // Keep the status code in the message: the handlers classify failures from it.
    return new Error(`${err.httpStatus ?? ""} ${err.code ?? ""} ${err.message}`.trim());
  }
  return err instanceof Error ? err : new Error(String(err));
}

function resolveModel(model: string): ChatModel {
  return model === FALLBACK_MODEL ? FALLBACK_MODEL : PRIMARY_MODEL;
}

async function* streamText(params: GenerateContentParams): AsyncGenerator<{ text: string }> {
  const model = resolveModel(params.model);
  const messages = toMessages(params);
  const wantsJson = params.config?.responseMimeType === "application/json";
  const schema = params.config?.responseSchema;
  const lowThinking = params.config?.thinkingConfig?.thinkingLevel === "low";

  const shared = {
    messages,
    ...(lowThinking ? { reasoning_effort: "low" as const } : {}),
    ...(wantsJson
      ? schema
        ? {
            response_format: {
              type: "json_schema" as const,
              json_schema: { name: "labelsense_output", schema },
            },
          }
        : { response_format: { type: "json_object" as const } }
      : {}),
  };

  try {
    const stream =
      model === PRIMARY_MODEL
        ? await streamChatCompletion({ model: PRIMARY_MODEL, ...shared })
        : await streamChatCompletion({ model: FALLBACK_MODEL, ...shared });
    for await (const event of stream) {
      if ("error" in event) {
        const failure = event.error as { code?: string | null; message?: string };
        throw new Error(`${failure.code ?? ""} ${failure.message ?? "AI stream failed"}`.trim());
      }
      const delta = event.choices[0]?.delta?.content;
      if (typeof delta === "string" && delta) yield { text: delta };
    }
  } catch (err) {
    throw toError(err);
  }
}

export class GoogleGenAI {
  models = {
    async generateContent(params: GenerateContentParams): Promise<{ text: string }> {
      let text = "";
      for await (const chunk of streamText(params)) text += chunk.text;
      return { text };
    },
    async generateContentStream(
      params: GenerateContentParams,
    ): Promise<AsyncGenerator<{ text: string }>> {
      return streamText(params);
    },
  };
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function pcmToWav(pcm: Uint8Array, sampleRate: number): Uint8Array {
  const header = new ArrayBuffer(44);
  const view = new DataView(header);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + pcm.length, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, pcm.length, true);
  const out = new Uint8Array(44 + pcm.length);
  out.set(new Uint8Array(header), 0);
  out.set(pcm, 44);
  return out;
}

export async function synthesizeSpeech(
  prompt: string,
  voiceName: "Kore",
): Promise<{ audioBase64: string; mimeType: string }> {
  try {
    const result = await generateSpeech({
      model: "google/gemini-3.8-flash-lite-tts",
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
      },
    });
    const contentType = (result.contentType || "").toLowerCase();
    let bytes: Uint8Array = new Uint8Array(await (await result.blob()).arrayBuffer());
    let mimeType = contentType.split(";")[0]?.trim() || "audio/wav";
    const isRiff =
      bytes.length > 4 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46;
    if (isRiff) {
      mimeType = "audio/wav";
    } else if (contentType.includes("l16") || contentType.includes("pcm")) {
      const rate = Number(/rate=(\d+)/.exec(contentType)?.[1] ?? 24000);
      bytes = pcmToWav(bytes, rate);
      mimeType = "audio/wav";
    }
    return { audioBase64: bytesToBase64(bytes), mimeType };
  } catch (err) {
    throw toError(err);
  }
}
