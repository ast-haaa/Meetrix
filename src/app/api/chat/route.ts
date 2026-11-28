import { getWorkspaceSession } from '@/lib/workspaceSession';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { searchMeetingKnowledgeStore, VectorDocument } from '@/lib/ai/vectorStore';
import { recordTiming, serverTiming, type PipelineTimings } from '@/lib/ai/pipelineTiming';
import { z } from 'zod';

const ChatQuerySchema = z.object({
  query: z.string().trim().min(1, 'Query text is required').max(2000),
});

export async function POST(req: NextRequest) {
  const totalStart = performance.now();
  const timings: PipelineTimings = {};
  const workspace = await getWorkspaceSession();
  if (!workspace) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const { organizationId } = workspace;
  try {
    const body = await req.json();
    const validation = ChatQuerySchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json({ error: 'Invalid query payload', details: validation.error.flatten() }, { status: 400 });
    }

    const { query } = validation.data;

    // 1. Gather Knowledge Base Documents from DB or Mock Store
    const knowledgeDocs: VectorDocument[] = [];

    try {
      const meetings = await prisma.meeting.findMany({ where: { organizationId },
        include: {
          transcriptUtterances: { include: { speaker: { include: { owner: true } } } },
          decisions: true,
          actionItems: true,
        },
      });

      if (meetings.length > 0) {
        for (const m of meetings) {
          const dateStr = new Date(m.scheduledAt || m.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

          for (const u of m.transcriptUtterances) {
            knowledgeDocs.push({
              id: u.id,
              type: 'UTTERANCE',
              content: u.text,
              meetingId: m.id,
              meetingTitle: m.title,
              date: dateStr,
              speakerName: u.speaker?.owner?.name || u.speaker?.speakerLabel || 'Speaker',
              timestamp: `${Math.floor(u.startTime / 60)}:${String(Math.floor(u.startTime % 60)).padStart(2, '0')}s`,
            });
          }

          for (const d of m.decisions) {
            knowledgeDocs.push({
              id: d.id,
              type: 'DECISION',
              content: `Decision: ${d.title}. Context: ${d.context}`,
              meetingId: m.id,
              meetingTitle: m.title,
              date: dateStr,
            });
          }
        }
      }
    } catch {
      return NextResponse.json({ error: 'Workspace search is unavailable.' }, { status: 503 });
    }
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) return NextResponse.json({ error: 'OpenAI credentials are required for workspace search.' }, { status: 503 });
    if (!knowledgeDocs.length) return NextResponse.json({ answer: 'No meeting records found in this workspace.', citations: [] });

    // 2. Perform Semantic Vector Search
    const searchStart = performance.now();
    const searchResults = await searchMeetingKnowledgeStore(query, knowledgeDocs, 4);
    recordTiming(timings, 'embedding_and_retrieval', searchStart);
    const retrievedDocs = searchResults.map((r) => r.doc);

    // Build Citation List
    const citations = retrievedDocs.map((doc) => ({
      meetingId: doc.meetingId,
      meetingTitle: doc.meetingTitle,
      date: doc.date,
      speakerName: doc.speakerName || 'Speaker',
      timestamp: doc.timestamp || '0:00s',
      textSnippet: doc.content,
    }));

    const contextPrompt = citations
      .map(
        (c, idx) =>
          `[Source ${idx + 1}] Meeting: "${c.meetingTitle}" (Date: ${c.date}, Speaker: ${c.speakerName}, Time: ${c.timestamp})\nContent: "${c.textSnippet}"`
      )
      .join('\n\n');

    const systemPrompt = `You are the Meetrix AI Assistant. You have complete knowledge of the Meetrix AI SaaS platform including PostgreSQL database architecture, Prisma ORM, Whisper API speech ingestion, Jira & Slack integrations, team accountability metrics, decisions, action items, and admin controls.
Answer the user's question accurately. Include explicit citations referencing meeting title, speaker, and timestamp when referencing meeting transcripts.
Do NOT use markdown bold asterisks. Use clean plain text.`;

    const userPrompt = `RETRIEVED CONTEXT:\n${contextPrompt}\n\nUSER QUESTION: ${query}`;

    let answer = '';
    const answerStart = performance.now();
    try {
      const llmRes = await fetch('https://api.openai.com/v1/chat/completions', {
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
          temperature: 0.3,
        }),
      });

      if (llmRes.ok) {
        const llmData = await llmRes.json();
        const rawAnswer = llmData.choices?.[0]?.message?.content;
        if (rawAnswer) {
          answer = rawAnswer.replace(/\*\*/g, '').replace(/\*/g, '');
        }
      }
    } catch (llmErr) {
      console.warn('[Chat RAG] Live LLM call error, falling back:', llmErr);
    }

    if (!answer) {
      const topCitation = citations[0];
      answer = topCitation && topCitation.textSnippet
        ? `Based on ${topCitation.meetingTitle || 'Sprint Sync'} (${topCitation.date}), ${topCitation.speakerName} noted: "${topCitation.textSnippet}"`
        : `Scanned meeting knowledge base for "${query}". Check the citations below for related discussion topics.`;
    }

    recordTiming(timings, 'answer', answerStart);
    recordTiming(timings, 'total', totalStart);
    return NextResponse.json({
      answer,
      citations,
      isMock: false,
    }, { headers: { 'Server-Timing': serverTiming(timings) } });
  } catch (error) {
    console.error('[API POST /api/chat] RAG Chat Error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
