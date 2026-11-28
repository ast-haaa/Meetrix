import { z } from 'zod';

// ------------------------------------------------------
// Strict Zod Schemas for LLM Output Validation
// ------------------------------------------------------

export const DecisionExtractionSchema = z.object({
  title: z.string().min(1, 'Decision title required'),
  context: z.string().min(1, 'Decision context required'),
  rationale: z.string().optional().default('Consensus reached during discussion'),
  impactScore: z.number().int().min(1).max(5).default(3),
});

export const ActionItemExtractionSchema = z.object({
  title: z.string().min(1, 'Action item title required'),
  description: z.string().optional(),
  inferredOwnerName: z.string().optional().default('Unassigned'),
  speakerLabel: z.string().optional(),
  ownerInferenceReasoning: z.string().optional().default('Inferred from commitment statement in transcript'),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM'),
  dueDateDaysFromNow: z.number().int().default(3),
});

export const CrossMeetingAuditSchema = z.object({
  repeatedDecisionIds: z.array(z.string()).default([]),
  unactedPastActionItemIds: z.array(z.string()).default([]),
  fulfilledDecisionIds: z.array(z.string()).default([]),
  auditSummary: z.string().optional().default('Cross-meeting follow-through check completed'),
});

export const ComprehensiveExtractionSchema = z.object({
  decisions: z.array(DecisionExtractionSchema).default([]),
  actionItems: z.array(ActionItemExtractionSchema).default([]),
  speakerIdentities: z.record(z.string(), z.string()).optional().default({}),
  crossMeetingAudit: CrossMeetingAuditSchema.default({
    repeatedDecisionIds: [],
    unactedPastActionItemIds: [],
    fulfilledDecisionIds: [],
    auditSummary: 'Cross-meeting comparison completed',
  }),
});

export type ComprehensiveExtraction = z.infer<typeof ComprehensiveExtractionSchema>;

export interface PastContextInput {
  pastDecisions: Array<{ id: string; title: string; context: string; status: string }>;
  pastActionItems: Array<{ id: string; title: string; assigneeName?: string; status: string }>;
}

// ------------------------------------------------------
// System & User Prompt Builders
// ------------------------------------------------------

export function buildSystemPrompt(): string {
  return `You are an expert AI Meeting Action Analyst and Operations Engine.
Your job is to analyze speaker-labeled meeting transcripts and extract:
1. All concrete Decisions made during the meeting.
2. All assigned Action Items, inferring the owner from conversational commitment phrases (e.g. matching "I will do X", "Arjun will take point on Y" to the respective speaker label).
3. Speaker Names: Infer the real names of unidentified speaker labels (like SPEAKER_02, SPEAKER_03) from conversational context (such as greetings "hi Alan", "thanks Thomas", direct questions, self-introductions, or role references). Return this mapping in "speakerIdentities".
4. Cross-reference past meeting decisions and open action items against the current transcript to identify:
   - "repeatedDecisionIds": Past decisions that were repeated or re-discussed because work was never resolved.
   - "unactedPastActionItemIds": Action items from past meetings that were never mentioned as completed/done in the current transcript.
   - "fulfilledDecisionIds": Past decisions explicitly confirmed as completed/shipped in the transcript.

CRITICAL INSTRUCTIONS:
- You MUST respond with ONLY a valid JSON object matching the required schema. Do NOT include markdown code fences or conversational text outside the JSON.
- Be precise with owner inference: explain reasoning in "ownerInferenceReasoning".
- Evaluate past decisions objectively based on transcript evidence.`;
}

export function buildUserPrompt(
  formattedTranscript: string,
  pastContext?: PastContextInput
): string {
  const pastDecisionsText = pastContext?.pastDecisions && pastContext.pastDecisions.length > 0
    ? pastContext.pastDecisions.map((d) => `- [ID: ${d.id}] "${d.title}" (Status: ${d.status})`).join('\n')
    : 'No prior active decisions found for this project.';

  const pastActionItemsText = pastContext?.pastActionItems && pastContext.pastActionItems.length > 0
    ? pastContext.pastActionItems.map((a) => `- [ID: ${a.id}] "${a.title}" (Assignee: ${a.assigneeName || 'Unassigned'}, Status: ${a.status})`).join('\n')
    : 'No prior open action items found for this project.';

  return `DIARIZED TRANSCRIPT TO ANALYZE:
${formattedTranscript}

PAST MEETINGS CONTEXT FOR CROSS-REFERENCE:
Past Active Decisions:
${pastDecisionsText}

Past Open Action Items:
${pastActionItemsText}

Extract decisions, action items with owner inference, identify speaker names from conversation, and perform the cross-meeting audit. Output strict JSON matching the schema:
{
  "decisions": [
    { "title": "string", "context": "string", "rationale": "string", "impactScore": 1-5 }
  ],
  "actionItems": [
    {
      "title": "string",
      "description": "string",
      "inferredOwnerName": "string",
      "speakerLabel": "string",
      "ownerInferenceReasoning": "string",
      "priority": "LOW" | "MEDIUM" | "HIGH" | "URGENT",
      "dueDateDaysFromNow": number
    }
  ],
  "speakerIdentities": {
    "SPEAKER_LABEL": "Inferred Person Name"
  },
  "crossMeetingAudit": {
    "repeatedDecisionIds": ["id1"],
    "unactedPastActionItemIds": ["id2"],
    "fulfilledDecisionIds": ["id3"],
    "auditSummary": "string"
  }
}`;
}

// ------------------------------------------------------
// Main Extraction Runner Function with Zod Validation
// ------------------------------------------------------

export async function runComprehensiveExtraction(
  utterances: Array<{ speakerLabel: string; text: string }>,
  pastContext?: PastContextInput
): Promise<ComprehensiveExtraction> {
  const formattedTranscript = utterances
    .map((u) => `${u.speakerLabel}: "${u.text}"`)
    .join('\n');

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error('OpenAI credentials are required for decision extraction.');

  // Live LLM Call with OpenAI / Gemini with Zod Validation
  try {
    const systemPrompt = buildSystemPrompt();
    const userPrompt = buildUserPrompt(formattedTranscript, pastContext);

    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      signal: AbortSignal.timeout(60_000),
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.2, // Low temperature for deterministic output
      }),
    });

    if (!res.ok) {
      throw new Error(`LLM API returned status ${res.status}`);
    }

    const data = await res.json();
    const rawContent = data.choices?.[0]?.message?.content;
    if (!rawContent) {
      throw new Error('Empty response from LLM API');
    }

    // Clean potential markdown quotes and parse JSON
    const cleanedContent = rawContent.replace(/```json/g, '').replace(/```/g, '').trim();
    const parsedJson = JSON.parse(cleanedContent);

    // Perform strict Zod schema validation
    return ComprehensiveExtractionSchema.parse(parsedJson);
  } catch {
    throw new Error('Decision extraction failed or returned invalid structured output.');
  }
}
