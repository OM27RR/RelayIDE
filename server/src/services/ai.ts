import type { AiActionMode, AiChatContext, AiChatResponse } from '@devsync/shared';

interface ChatHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';

function clampText(value: string | undefined, maxChars: number): string {
  if (!value) return '';
  const trimmed = value.trim();
  if (trimmed.length <= maxChars) return trimmed;
  return `${trimmed.slice(0, maxChars)}\n... [truncated ${trimmed.length - maxChars} chars]`;
}

export function getAiConfigStatus(): { configured: boolean; model: string } {
  const apiKey = process.env.OPENAI_API_KEY?.trim() || '';
  const model = process.env.OPENAI_MODEL?.trim() || DEFAULT_OPENAI_MODEL;
  return {
    configured: apiKey.length > 0,
    model,
  };
}

function buildContextBlock(mode: AiActionMode, context?: AiChatContext): string {
  const parts: string[] = [`Requested action mode: ${mode}`];
  if (context?.projectId) parts.push(`Project: ${context.projectId}`);
  if (context?.filePath) parts.push(`Active file: ${context.filePath}`);
  if (context?.language) parts.push(`Language: ${context.language}`);

  const selected = clampText(context?.selectedCode, 8000);
  if (selected) {
    parts.push(`Selected snippet:\n\`\`\`\n${selected}\n\`\`\``);
  }

  const fileContent = clampText(context?.fileContent, 24000);
  if (fileContent) {
    parts.push(`Full active file content:\n\`\`\`\n${fileContent}\n\`\`\``);
  }

  const lastError = clampText(context?.lastError, 4000);
  if (lastError) {
    parts.push(`Latest execution error output:\n\`\`\`\n${lastError}\n\`\`\``);
  }

  return parts.join('\n\n');
}

export async function generateAiReply(params: {
  mode: AiActionMode;
  prompt: string;
  history?: ChatHistoryTurn[];
  context?: AiChatContext;
}): Promise<AiChatResponse> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  const model = process.env.OPENAI_MODEL?.trim() || DEFAULT_OPENAI_MODEL;

  if (!apiKey) {
    throw new Error(
      'OpenAI is not configured on the server (missing OPENAI_API_KEY).',
    );
  }

  const systemPrompt = [
    'You are DevSync AI, an expert coding assistant inside the DevSync collaborative cloud IDE.',
    'Be concise, direct, and accurate. Reference specific symbols or line logic from the provided workspace context.',
    'When providing updated or new code that the developer may apply directly into their editor, place the complete replacement code inside a single clean fenced markdown code block (```language ... ```).',
  ].join(' ');

  const contextBlock = buildContextBlock(params.mode, params.context);
  const recentHistory = (params.history ?? []).slice(-10).map((turn) => ({
    role: turn.role,
    content: clampText(turn.content, 6000),
  }));

  const messages = [
    { role: 'system' as const, content: systemPrompt },
    ...recentHistory,
    {
      role: 'user' as const,
      content: `${contextBlock}\n\nUser request:\n${clampText(params.prompt, 4000)}`,
    },
  ];

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.2,
    }),
    signal: AbortSignal.timeout(45000),
  });

  const data = (await response.json().catch(() => ({}))) as {
    choices?: Array<{ message?: { content?: string | null } }>;
    error?: { message?: string };
    model?: string;
  };

  if (!response.ok) {
    const errMsg =
      data.error?.message || `OpenAI API request failed (${response.status}).`;
    throw new Error(errMsg);
  }

  const reply = data.choices?.[0]?.message?.content?.trim();
  if (!reply) {
    throw new Error('OpenAI returned an empty response.');
  }

  return {
    reply,
    model: data.model || model,
  };
}
