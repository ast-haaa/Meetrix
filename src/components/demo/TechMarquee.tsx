import { Camera, Database, Mic } from 'lucide-react';
import { JiraMark, SlackMark } from './FeatureGraphic';

const technologies = [
  ['Linear', <path key="linear" d="M3 12a9 9 0 1 1 9 9Zm.5 3L9 20.5M3 18l3 3" fill="currentColor" stroke="currentColor" />],
  ['Supabase', <path key="supabase" d="M13 2 3 14h8l1 8 9-12h-8Z" fill="currentColor" />],
  ['Notion', <g key="notion" stroke="currentColor" strokeLinejoin="round"><path d="m3 5 14-2 4 3v14l-15 1-3-3Z M6 8l15-2 M6 8 3 5 M6 8v13" fill="none" /><path d="M10 17v-6l6 6v-7" fill="none" strokeWidth="2" /></g>],
  ['Zoom', <Camera key="zoom" x={2} y={2} width={20} height={20} />],
  ['Slack', <SlackMark key="slack" />],
  ['PostgreSQL', <Database key="postgres" x={2} y={2} width={20} height={20} />],
  ['Whisper AI', <Mic key="whisper" x={2} y={2} width={20} height={20} />],
  ['Jira', <JiraMark key="jira" />],
  ['OpenAI', <g key="openai" fill="none" stroke="currentColor" strokeWidth="1.5">{[0, 60, 120, 180, 240, 300].map(angle => <path key={angle} transform={`rotate(${angle} 12 12)`} d="M8 14V7a4 4 0 0 1 7-2" />)}</g>],
  ['Next.js', <g key="next" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="12" cy="12" r="10" /><path d="M8 16V8l10 12M16 8v6" /></g>],
] as const;

export function TechMarquee() {
  return <div className="tech-marquee">
    <div className="tech-marquee-track">
      {[false, true].map(duplicate => <ul key={String(duplicate)} className="tech-marquee-group" aria-hidden={duplicate || undefined}>
        {technologies.map(([name, mark]) => <li key={name}>
          <svg viewBox="0 0 24 24" aria-hidden="true">{mark}</svg>
          <span>{name}</span>
        </li>)}
      </ul>)}
    </div>
  </div>;
}
