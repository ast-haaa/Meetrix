import { delay } from '@/components/ui/Motion';

export function SlackMark() {
  return <path d="M8 3v7 M3 8h2 M14 3v2 M14 8h7 M21 14h-2 M16 14v7 M10 21v-2 M10 16H3" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />;
}

export function JiraMark() {
  return <path d="M12 2 22 12 12 22 2 12Zm0 6-4 4 4 4 4-4Z" fill="currentColor" fillRule="evenodd" />;
}

export function FeatureGraphic({ index }: { index: number }) {
  return <svg className="feature-graphic" viewBox="0 0 200 64" aria-hidden="true">
    {index === 0 && Array.from({ length: 23 }, (_, i) => {
      const height = Math.round(6 + 44 * Math.abs(Math.sin(i * 1.83) * Math.sin((i + 1) * .13)));
      return <rect key={i} className="motion-wave" x={10 + i * 8} y={32 - height / 2} width={4} height={height} rx={2} fill={i < 12 ? '#6366f1' : '#0d9488'} style={delay(i * -75)} />;
    })}
    {index === 1 && [0, 1, 2].map(i => <g key={i} className="motion-feature-row" style={delay(i * 260)} transform={`translate(32 ${9 + i * 18})`}>
      <rect width="136" height="14" rx="5" fill="#eef2ff" />
      <path d="M8 7l3 3 5-6" stroke="#0d9488" strokeWidth="1.8" fill="none" />
      <path d={`M24 7h${72 - i * 8}`} stroke="#818cf8" strokeWidth="2.5" strokeLinecap="round" />
    </g>)}
    {index === 2 && <g fill="none" strokeWidth="5">
      <circle cx="100" cy="32" r="24" stroke="#e0e7ff" />
      <circle className="motion-draw" cx="100" cy="32" r="24" stroke="#6366f1" pathLength="100" strokeDasharray="79 100" strokeLinecap="round" transform="rotate(-90 100 32)" />
      <path d="m91 32 6 6 12-13" stroke="#0d9488" strokeWidth="3" />
    </g>}
    {index === 3 && <>
      <path d="M25 44 C64 44 55 22 100 32 S143 21 175 18" fill="none" stroke="#c7d2fe" strokeWidth="2" />
      <path className="motion-draw" d="M25 44 C64 44 55 22 100 32 S143 21 175 18" fill="none" stroke="#6366f1" pathLength="100" strokeDasharray="100" strokeWidth="2" />
      {[[25, 44], [100, 32], [175, 18]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="5" fill="#eef2ff" stroke="#4f46e5" strokeWidth="2" />)}
    </>}
    {index === 4 && <>
      <rect x="30" y="7" width="140" height="50" rx="8" fill="#eef2ff" stroke="#c7d2fe" />
      <circle cx="48" cy="22" r="4" stroke="#4f46e5" fill="none" /><path d="m51 25 4 4" stroke="#4f46e5" />
      <path className="motion-draw" d="M64 22h78M44 38h100M44 47h73" stroke="#818cf8" strokeWidth="2.5" strokeLinecap="round" pathLength="100" strokeDasharray="100" />
    </>}
    {index === 5 && <>
      <path d="M58 32h84" stroke="#c7d2fe" strokeWidth="2" />
      <path className="motion-beam-pulse" d="M58 32h84" stroke="#7c3aed" pathLength="24" strokeWidth="2" />
      <g transform="translate(27 20)" color="#7c3aed"><SlackMark /></g>
      <g transform="translate(149 20)" color="#4f46e5"><JiraMark /></g>
    </>}
  </svg>;
}
