import type { ProviderName } from "../../../types/models";

import openaiSvg from "@lobehub/icons-static-svg/icons/openai.svg";
import claudeColorSvg from "@lobehub/icons-static-svg/icons/claude-color.svg";
import groqSvg from "@lobehub/icons-static-svg/icons/groq.svg";
import huggingfaceColorSvg from "@lobehub/icons-static-svg/icons/huggingface-color.svg";
import ollamaSvg from "@lobehub/icons-static-svg/icons/ollama.svg";
import deepseekColorSvg from "@lobehub/icons-static-svg/icons/deepseek-color.svg";
import awsColorSvg from "@lobehub/icons-static-svg/icons/aws-color.svg";

export interface ProviderLogoEntry {
  src: string;
  /** Single-colour dark SVGs are inverted to white in dark mode. */
  monochrome?: boolean;
}

/**
 * Centralized provider-to-logo mapping using @lobehub/icons-static-svg.
 * Providers omitted here (e.g. Sarvam, Others) automatically fall back to letter avatars.
 */
export const PROVIDER_LOGOS: Partial<Record<ProviderName, ProviderLogoEntry>> = {
  OpenAI: { src: openaiSvg, monochrome: true },
  Claude: { src: claudeColorSvg },
  Groq: { src: groqSvg, monochrome: true },
  HuggingFace: { src: huggingfaceColorSvg },
  Ollama: { src: ollamaSvg, monochrome: true },
  DeepSeek: { src: deepseekColorSvg },
  Amazon: { src: awsColorSvg },
};
