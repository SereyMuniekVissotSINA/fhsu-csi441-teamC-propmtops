// Which AI company ("brand") a model ID belongs to.
//
// The database stores only the model string the provider or the reporting app
// gave us (e.g. "gpt-4o-mini", "claude-sonnet-4", "openai/gpt-4o",
// "cx/gpt-5.5"). The brand is derived from that string, never stored, so a new
// rule here re-labels history without a migration. Import-free: the analytics
// page and the tests both read it.

export type Provider = { id: string; label: string };

// Order matters: the first rule whose pattern matches wins.
const RULES: { id: string; label: string; pattern: RegExp }[] = [
  { id: "anthropic", label: "Anthropic", pattern: /\bclaude\b|anthropic/ },
  { id: "openai", label: "OpenAI", pattern: /\bgpt|chatgpt|\bo[134](-|$)|davinci|openai|text-embedding|whisper|dall-?e/ },
  { id: "google", label: "Google", pattern: /gemini|gemma|palm|bison|google/ },
  { id: "meta", label: "Meta", pattern: /llama|meta-/ },
  { id: "mistral", label: "Mistral", pattern: /mistral|mixtral|codestral|pixtral|ministral/ },
  { id: "deepseek", label: "DeepSeek", pattern: /deepseek/ },
  { id: "alibaba", label: "Alibaba (Qwen)", pattern: /qwen|qwq/ },
  { id: "xai", label: "xAI", pattern: /grok|x-ai|xai/ },
  { id: "cohere", label: "Cohere", pattern: /command-|cohere/ },
  { id: "microsoft", label: "Microsoft", pattern: /\bphi-?\d|microsoft/ },
  { id: "nvidia", label: "NVIDIA", pattern: /nemotron|nvidia/ },
  { id: "moonshot", label: "Moonshot (Kimi)", pattern: /kimi|moonshot/ },
  { id: "zhipu", label: "Zhipu (GLM)", pattern: /\bglm|zhipu/ },
];

export const UNKNOWN_PROVIDER: Provider = { id: "other", label: "Other / unknown" };

/** The provider a model ID belongs to, or "Other / unknown". */
export function providerOf(model: string | null | undefined): Provider {
  const id = (model ?? "").trim().toLowerCase();
  if (!id) return UNKNOWN_PROVIDER;
  for (const rule of RULES) {
    if (rule.pattern.test(id)) return { id: rule.id, label: rule.label };
  }
  return UNKNOWN_PROVIDER;
}
