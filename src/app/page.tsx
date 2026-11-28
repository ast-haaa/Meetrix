'use client';

import { FeatureGraphic } from '@/components/demo/FeatureGraphic';
import { HeroAtmosphere, HomepageMotion, NumberTicker, delay } from '@/components/ui/Motion';
import { TechMarquee } from '@/components/demo/TechMarquee';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Zap,
  Mic,
  ShieldCheck,
  Mail,
  Lock,
  User,
  CheckCircle2,
  GitCommit,
  Award,
  Database,
  Play,
  Check,
  Search,
  MessageSquare,
  FileText,
  Layers,
  Cpu,
  Globe,
  Users,
  Radio,
  Star,
  Plus,
  Terminal,
  Activity,
  TrendingUp,
  AlertTriangle,
  BellRing,
} from 'lucide-react';
import { MeetrixLogo } from '@/components/brand/MeetrixLogo';
import { TranscriptTaskDemo } from '@/components/demo/TranscriptTaskDemo';
import { LiveAudioDiarizationStudio } from '@/components/demo/LiveAudioDiarizationStudio';
import { StitchThreadVisualizer } from '@/components/demo/StitchThreadVisualizer';
import { InteractiveRagQueryWidget } from '@/components/demo/InteractiveRagQueryWidget';

const WORKFLOW_FEATURES = [
  {
    icon: Mic,
    title: 'Speaker Recognition',
    desc: 'Tells speakers apart automatically and marks who said what with exact timestamps.',
  },
  {
    icon: Zap,
    title: 'Automatic Action Items',
    desc: 'Picks out decisions and promises from your conversation and creates clear tasks.',
  },
  {
    icon: Award,
    title: 'Follow-Through Scores',
    desc: 'Shows how often team members finish what they promised on time.',
  },
  {
    icon: GitCommit,
    title: 'Meeting-to-Meeting History',
    desc: 'Connects tasks across meetings so nothing slips through the cracks over time.',
  },
  {
    icon: Database,
    title: 'Smart Meeting Search',
    desc: 'Ask questions in plain English to quickly find what was decided and who owns it.',
  },
  {
    icon: ShieldCheck,
    title: 'Slack & Jira Sync',
    desc: 'Sends action items straight to your team channels and project boards.',
  },
];

const TEAM_LEADERBOARD = [
  { name: 'Alex Rivera', role: 'Product Lead', score: '94.2%', closed: 18, pending: 1, avatar: 'AR', color: 'from-[#4F46E5] to-[#6366F1]' },
  { name: 'Sarah Chen', role: 'Lead Architect', score: '91.8%', closed: 14, pending: 2, avatar: 'SC', color: 'from-[#0D9488] to-[#2DD4BF]' },
  { name: 'David Kim', role: 'Backend Engineer', score: '88.5%', closed: 12, pending: 2, avatar: 'DK', color: 'from-[#7C3AED] to-[#A855F7]' },
];

export default function HomePage() {
  const [authMode, setAuthMode] = useState<'signin' | 'signup' | 'forgot'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // Waitlist state
  const [waitlistEmail, setWaitlistEmail] = useState('');
  const [waitlistJoined, setWaitlistJoined] = useState(false);

  const router = useRouter();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccessMessage('');

    if (authMode === 'forgot') {
      setTimeout(() => {
        setLoading(false);
        setSuccessMessage(`Password reset link dispatched to ${email || 'your email'}! Check your inbox.`);
      }, 600);
      return;
    }

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, name, mode: authMode }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Authentication failed');
      }

      window.location.href = data.redirectUrl || '/dashboard';
    } catch (err: any) {
      setError(err.message || 'Authentication failed');
      setLoading(false);
    }
  };

  const handleWaitlistSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!waitlistEmail.trim()) return;
    setWaitlistJoined(true);
  };

  return (
    <div className="min-h-screen bg-[#EEF2FF] text-[#1E1B4B] flex flex-col justify-between selection:bg-[#4F46E5]/20 selection:text-[#3730A3] relative overflow-hidden">
      
      {/* ─────────────────────────────────────────────────────────────
          1. Ethereal Luminous Frost Background (Generated Art)
      ───────────────────────────────────────────────────────────── */}
      <div className="absolute top-0 left-0 right-0 h-[1050px] pointer-events-none z-0 overflow-hidden">
        {/* Frost Glass Hero Visual */}
        <div className="absolute inset-0 opacity-80">
          <img
            src="/images/frost-hero-bg.png"
            alt="Frosted Glass Cybernetic Background"
            className="w-full h-full object-cover object-center"
          />
        </div>

        {/* Soft Fade Overlay */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#EEF2FF]/40 via-[#EEF2FF]/80 to-[#EEF2FF]" />
        <HeroAtmosphere />
        <HomepageMotion />
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[950px] h-[550px] bg-gradient-to-r from-[#818CF8]/25 via-[#6366F1]/20 to-[#2DD4BF]/15 rounded-full blur-[150px] animate-pulse-glow" />
      </div>

      {/* ─────────────────────────────────────────────────────────────
          2. Top Glass Navigation Bar
      ───────────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-50 glass-nav-frost transition-all duration-300">
        <nav className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link href="/" className="hover:opacity-90 transition">
            <MeetrixLogo size="md" />
          </Link>

          <div className="hidden lg:flex items-center space-x-9 text-xs font-sans font-semibold text-[#1E1B4B]">
            <a href="#capabilities" className="hover:text-[#4F46E5] transition duration-200">Capabilities</a>
            <a href="#demo" className="hover:text-[#4F46E5] transition duration-200">Interactive Demo</a>
            <a href="#accountability" className="hover:text-[#4F46E5] transition duration-200">Team Reliability</a>
            <a href="#auth-section" onClick={() => setAuthMode('signin')} className="hover:text-[#4F46E5] transition duration-200">Sign In</a>
          </div>

          <div className="flex items-center space-x-3.5">
            <details className="relative lg:hidden">
              <summary className="list-none cursor-pointer rounded-xl px-2 py-2 text-xs font-semibold text-[#1E1B4B]">Menu</summary>
              <div className="motion-dropdown absolute right-0 top-full mt-2 grid w-44 gap-1 rounded-xl border border-indigo-100 bg-white p-2 text-xs font-semibold text-[#1E1B4B] shadow-lg"
                onClick={(event) => {
                  if (event.target instanceof HTMLAnchorElement) event.currentTarget.closest('details')?.removeAttribute('open');
                }}>
                <a className="rounded-lg px-3 py-2 hover:bg-indigo-50" href="#capabilities">Capabilities</a>
                <a className="rounded-lg px-3 py-2 hover:bg-indigo-50" href="#demo">Interactive Demo</a>
                <a className="rounded-lg px-3 py-2 hover:bg-indigo-50" href="#accountability">Team Reliability</a>
                <a className="rounded-lg px-3 py-2 hover:bg-indigo-50" href="#auth-section" onClick={() => setAuthMode('signin')}>Sign In</a>
              </div>
            </details>
            <a
              href="/login?mode=signup"
              className="inline-flex px-4 sm:px-5 py-2.5 rounded-full motion-magnetic btn-indigo-glow text-xs font-bold transition"
            >
              Get Started
            </a>
            <Link
              href="/meetings/upload"
              className="hidden sm:flex px-5 py-2.5 rounded-full btn-white-frost text-xs font-bold transition items-center space-x-2"
            >
              <Zap className="w-3.5 h-3.5 text-[#4F46E5]" />
              <span>Ingest Audio Sync</span>
            </Link>
          </div>
        </nav>
      </header>

      {/* ─────────────────────────────────────────────────────────────
          3. HERO SECTION (Executive Title + Stats + Interactive RAG Widget)
      ───────────────────────────────────────────────────────────── */}
      <section className="relative pt-16 lg:pt-24 pb-16 px-6 max-w-6xl mx-auto w-full text-center space-y-9 z-20">
        
        {/* Hero Title */}
        <h1 className="text-4xl sm:text-6xl lg:text-7xl font-sans font-extrabold text-[#1E1B4B] tracking-tight leading-[1.12] max-w-4xl mx-auto drop-shadow-sm motion-hero-heading">
          <span className="motion-heading-part">AI Engine That Turns</span>{' '}
          <span className="font-serif italic font-normal text-gradient-indigo block sm:inline motion-heading-part">
            Spoken Meetings
          </span>{' '}
          <span className="motion-heading-part">Into Tracked Decisions & Action Items.</span>
        </h1>

        {/* Subtitle */}
        <p className="text-base sm:text-lg font-sans text-[#475569] max-w-2xl mx-auto leading-relaxed font-medium motion-hero-support">
          Meetrix AI ingests spoken audio, diarizes speaker speech, extracts explicit commitments using structured Zod JSON schemas, and calculates owner reliability indexes.
        </p>

        {/* Floating Waitlist Glass Pill Bar */}
        <div className="pt-2 max-w-2xl mx-auto motion-hero-actions">
          {!waitlistJoined ? (
            <form 
              onSubmit={handleWaitlistSubmit}
              className="p-2 rounded-full glass-input-frost flex items-center justify-between border-white shadow-[0_20px_50px_rgba(79,70,229,0.15)] group hover:border-[#4F46E5]/40 transition duration-300"
            >
              <div className="min-w-0 flex-1 flex items-center pl-4 pr-2 space-x-3">
                <Mail className="w-4 h-4 text-[#4F46E5]" />
                <input
                  type="email"
                  required
                  placeholder="Enter your work email address"
                  value={waitlistEmail}
                  onChange={(e) => setWaitlistEmail(e.target.value)}
                  className="w-full bg-transparent text-sm text-[#1E1B4B] placeholder-[#64748B] focus:outline-none font-sans font-medium"
                />
              </div>
              <button
                type="submit"
                className="px-3 sm:px-8 py-3.5 rounded-full motion-magnetic btn-indigo-glow text-xs font-bold tracking-wide transition flex items-center space-x-2 shrink-0"
              >
                <span>Join Waitlist</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </form>
          ) : (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-mono font-bold flex items-center justify-center space-x-2 shadow-md animate-in fade-in zoom-in duration-300">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>You&apos;re on the priority waitlist! Check your inbox for early access.</span>
            </div>
          )}
        </div>

        {/* Dual Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-2 motion-hero-actions">
          <Link
            href="/meetings/upload"
            className="w-full sm:w-auto px-8 py-4 rounded-2xl motion-magnetic btn-indigo-glow text-sm font-bold flex items-center justify-center space-x-2.5 transition"
          >
            <Mic className="w-4 h-4" />
            <span>Ingest Audio Sync</span>
            <ArrowRight className="w-4 h-4" />
          </Link>

          <a
            href="/login?mode=signup"
            className="w-full sm:w-auto px-8 py-4 rounded-2xl btn-white-frost text-[#1E1B4B] font-bold text-sm transition inline-flex items-center justify-center"
          >
            Get Started
          </a>
        </div>

        {/* Hero Performance Stats Bar */}
        <p className="text-[11px] font-mono text-[#475569]">Sample performance metrics</p>
        <div className="pt-8 max-w-6xl mx-auto w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-left">
          
          {/* Stat 1: Follow-Through Rate */}
          <div className="glass-card-elevated-frost rounded-3xl p-5 border-white shadow-md hover:shadow-xl hover:border-indigo-200 transition-all duration-300 flex flex-col justify-between group">
            <div className="flex items-center justify-between pb-3 border-b border-indigo-100/80">
              <div className="w-9 h-9 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-[#4F46E5] group-hover:scale-110 transition duration-300 shadow-2xs">
                <TrendingUp className="w-4 h-4" />
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-[10px] font-mono font-bold text-emerald-700 border border-emerald-200">
                +12.4% MoM
              </span>
            </div>
            <div className="pt-3 space-y-1">
              <div className="text-3xl font-extrabold font-mono text-[#1E1B4B] tracking-tight"><NumberTicker value={84.2} digits={1} suffix="%" /></div>
              <div className="text-xs font-sans font-bold text-[#3730A3]">Follow-Through Rate</div>
              <p className="text-[11px] font-sans text-[#64748B] leading-tight">Autonomous multi-sync resolution</p>
            </div>
          </div>

          {/* Stat 2: Decision Parse Latency */}
          <div className="glass-card-elevated-frost rounded-3xl p-5 border-white shadow-md hover:shadow-xl hover:border-emerald-200 transition-all duration-300 flex flex-col justify-between group">
            <div className="flex items-center justify-between pb-3 border-b border-indigo-100/80">
              <div className="w-9 h-9 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 group-hover:scale-110 transition duration-300 shadow-2xs">
                <Zap className="w-4 h-4" />
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-[10px] font-mono font-bold text-[#4338CA] border border-indigo-200">
                Real-Time
              </span>
            </div>
            <div className="pt-3 space-y-1">
              <div className="text-3xl font-extrabold font-mono text-emerald-700 tracking-tight"><NumberTicker value={240} suffix="ms" /></div>
              <div className="text-xs font-sans font-bold text-[#1E1B4B]">Decision Parse Latency</div>
              <p className="text-[11px] font-sans text-[#64748B] leading-tight">Instant audio-to-Zod extraction</p>
            </div>
          </div>

          {/* Stat 3: Zod Schema Validated */}
          <div className="glass-card-elevated-frost rounded-3xl p-5 border-white shadow-md hover:shadow-xl hover:border-indigo-200 transition-all duration-300 flex flex-col justify-between group">
            <div className="flex items-center justify-between pb-3 border-b border-indigo-100/80">
              <div className="w-9 h-9 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-[#4F46E5] group-hover:scale-110 transition duration-300 shadow-2xs">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-[10px] font-mono font-bold text-emerald-700 border border-emerald-200">
                Zero Drift
              </span>
            </div>
            <div className="pt-3 space-y-1">
              <div className="text-3xl font-extrabold font-mono text-[#1E1B4B] tracking-tight"><NumberTicker value={100} suffix="%" /></div>
              <div className="text-xs font-sans font-bold text-[#3730A3]">Zod Schema Validated</div>
              <p className="text-[11px] font-sans text-[#64748B] leading-tight">Deterministic structured contracts</p>
            </div>
          </div>

          {/* Stat 4: Active Tracked Owners */}
          <div className="glass-card-elevated-frost rounded-3xl p-5 border-white shadow-md hover:shadow-xl hover:border-indigo-200 transition-all duration-300 flex flex-col justify-between group">
            <div className="flex items-center justify-between pb-3 border-b border-indigo-100/80">
              <div className="w-9 h-9 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-[#4F46E5] group-hover:scale-110 transition duration-300 shadow-2xs">
                <Users className="w-4 h-4" />
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-[10px] font-mono font-bold text-[#4338CA] border border-indigo-200">
                Multi-Tenant
              </span>
            </div>
            <div className="pt-3 space-y-1">
              <div className="text-3xl font-extrabold font-mono text-[#4F46E5] tracking-tight"><NumberTicker value={18} /></div>
              <div className="text-xs font-sans font-bold text-[#1E1B4B]">Active Tracked Owners</div>
              <p className="text-[11px] font-sans text-[#64748B] leading-tight">Diarized speaker attribution</p>
            </div>
          </div>

        </div>

        {/* Interactive RAG Semantic Search Query Studio */}
        <div className="pt-4 max-w-6xl mx-auto w-full">
          <InteractiveRagQueryWidget />
        </div>

      </section>

      {/* ─────────────────────────────────────────────────────────────
          4. LIVE AUDIO DIARIZATION STUDIO (Interactive Component A)
      ───────────────────────────────────────────────────────────── */}
      <section data-motion-section className="py-16 px-6 max-w-6xl mx-auto w-full z-20 space-y-8">
        <div className="text-center space-y-4">
          <div className="inline-block mb-1 sm:mb-2">
            <span className="px-4 py-1.5 rounded-full bg-indigo-100 text-xs font-mono font-bold text-[#4338CA] uppercase tracking-wider border border-indigo-200 shadow-2xs">
              SPEECH DIARIZATION ENGINE
            </span>
          </div>
          <h2 className="text-3xl sm:text-5xl font-sans font-extrabold text-[#1E1B4B]">
            Real-Time Multi-Speaker Audio Diarization
          </h2>
          <p className="text-sm font-sans text-[#475569] max-w-xl mx-auto font-medium">
            Illustrative speaker turns and decision extraction from a sample meeting.
          </p>
        </div>

        <LiveAudioDiarizationStudio />
      </section>

      {/* ─────────────────────────────────────────────────────────────
          5. ENTERPRISE TECH MARQUEE
      ───────────────────────────────────────────────────────────── */}
      <section data-motion-section className="py-12 border-y border-indigo-100 bg-white/70 backdrop-blur-xl overflow-hidden z-20">
        <div className="max-w-7xl mx-auto px-6 text-center space-y-6">
          <p className="text-xs font-mono font-bold text-[#475569] uppercase tracking-widest">
            BUILT WITH ENTERPRISE & OPEN-SOURCE TECH STACK
          </p>

          <TechMarquee />
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────
          6. CROSS-MEETING STITCH TIMELINE (Interactive Component B)
      ───────────────────────────────────────────────────────────── */}
      <section data-motion-section className="py-16 px-6 max-w-6xl mx-auto w-full z-20 space-y-8">
        <div className="text-center space-y-4">
          <div className="inline-block mb-1 sm:mb-2">
            <span className="px-4 py-1.5 rounded-full bg-indigo-100 text-xs font-mono font-bold text-[#4338CA] uppercase tracking-wider border border-indigo-200 shadow-2xs">
              AUDIT TRAIL STITCHING
            </span>
          </div>
          <h2 className="text-3xl sm:text-5xl font-sans font-extrabold text-[#1E1B4B]">
            Track Decisions Across Sequential Team Syncs
          </h2>
          <p className="text-sm font-sans text-[#475569] max-w-xl mx-auto font-medium">
            See how Meetrix AI stitches commitments from origin meeting to resolution.
          </p>
        </div>

        <StitchThreadVisualizer />
      </section>

      {/* ─────────────────────────────────────────────────────────────
          7. SIGNATURE INTERACTIVE DEMO SECTION
      ───────────────────────────────────────────────────────────── */}
      <section data-motion-section id="demo" className="py-16 px-6 max-w-6xl mx-auto w-full z-20 space-y-10">
        <div className="text-center space-y-4">
          <div className="inline-block mb-1 sm:mb-2">
            <span className="px-4 py-1.5 rounded-full bg-indigo-100 text-xs font-mono font-bold text-[#4338CA] uppercase tracking-wider border border-indigo-200 shadow-2xs">
              LIVE EXTRACTION ENGINE PIPELINE
            </span>
          </div>
          <h2 className="text-3xl sm:text-5xl font-sans font-extrabold text-[#1E1B4B]">
            Watch Spoken Words Turn into Owned Task Cards
          </h2>
          <p className="text-sm font-sans text-[#475569] max-w-xl mx-auto font-medium">
            Experience our instant speech-to-decision pipeline in action below.
          </p>
        </div>

        <TranscriptTaskDemo />
      </section>

      {/* ─────────────────────────────────────────────────────────────
          8. CAPABILITIES & FEATURES GRID
      ───────────────────────────────────────────────────────────── */}
      <section data-motion-section id="capabilities" className="py-20 px-6 max-w-6xl mx-auto w-full z-20 space-y-12">
        <div className="text-center space-y-4">
          <div className="inline-block mb-1 sm:mb-2">
            <span className="px-4 py-1.5 rounded-full bg-indigo-100 text-xs font-mono font-bold text-[#4338CA] uppercase tracking-wider border border-indigo-200 shadow-2xs">
              CORE ENGINE ARCHITECTURE
            </span>
          </div>
          <h2 className="text-3xl sm:text-5xl font-sans font-extrabold text-[#1E1B4B]">
            Built specifically for meeting memory & owner follow-through.
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {WORKFLOW_FEATURES.map((feat, idx) => {
            const Icon = feat.icon;
            return (
              <div
                key={idx}
                style={delay(idx * 65)}
                className="glass-card-frost rounded-3xl p-7 space-y-4 relative group overflow-hidden border-white motion-feature"
              >
                {/* Icon Badge */}
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-[#4F46E5] flex items-center justify-center text-white group-hover:scale-110 transition duration-300 shadow-md">
                    <Icon className="w-6 h-6" />
                  </div>
                </div>

                <FeatureGraphic index={idx} />
                <h3 className="text-lg font-sans font-bold text-[#1E1B4B] group-hover:text-[#4F46E5] transition">
                  {feat.title}
                </h3>
                <p className="text-xs font-sans text-[#475569] leading-relaxed font-medium">
                  {feat.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────
          9. TEAM RELIABILITY & DECISION AUDIT SHOWCASE
      ───────────────────────────────────────────────────────────── */}
      <section data-motion-section id="accountability" className="py-20 px-6 max-w-6xl mx-auto w-full z-20 space-y-12">
        <div className="text-center space-y-4">
          <div className="inline-block mb-1 sm:mb-2">
            <span className="px-4 py-1.5 rounded-full bg-indigo-100 text-xs font-mono font-bold text-[#4338CA] uppercase tracking-wider border border-indigo-200 shadow-2xs">
              AUTONOMOUS OWNER ACCOUNTABILITY
            </span>
          </div>
          <h2 className="text-3xl sm:text-5xl font-sans font-extrabold text-[#1E1B4B]">
            Real-Time Follow-Through Index & Decision Audit
          </h2>
          <p className="text-sm font-sans text-[#475569] max-w-xl mx-auto font-medium">
            Meetrix AI automatically scores team member completion ratios, tracks decision velocity, and flags stale unacted commitments. The examples below use sample data.
          </p>
        </div>

        {/* Accountability Cards Showcase */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-stretch">
          
          {/* Owner Leaderboard Card */}
          <div className="glass-card-frost rounded-3xl p-7 space-y-5 border-white flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-indigo-100 pb-3">
                <span className="text-xs font-mono font-bold text-[#4338CA] uppercase">Team Leaderboard</span>
                <Award className="w-4 h-4 text-emerald-600" />
              </div>

              <div className="space-y-3">
                {TEAM_LEADERBOARD.map((member, idx) => (
                  <div key={member.name} style={delay(idx * 85)} className="motion-list-row p-3 rounded-2xl bg-white border border-indigo-100 flex items-center justify-between shadow-sm">
                    <div className="flex items-center space-x-3">
                      <div className={`w-8 h-8 rounded-xl bg-gradient-to-tr ${member.color} text-white font-bold text-xs flex items-center justify-center font-mono shadow-sm`}>
                        {member.avatar}
                      </div>
                      <div>
                        <p className="text-xs font-sans font-bold text-[#1E1B4B]">{member.name}</p>
                        <p className="text-[10px] text-[#64748B] font-mono">{member.role}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-mono font-bold text-emerald-700"><NumberTicker value={parseFloat(member.score)} digits={1} suffix="%" /></p>
                      <p className="text-[10px] text-[#64748B] font-mono">{member.closed} Closed</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <Link
              href="/accountability"
              className="w-full py-3 rounded-xl btn-white-frost text-xs font-bold text-center block transition"
            >
              View Full Team Reliability Index
            </Link>
          </div>

          {/* Decision Velocity Card */}
          <div className="glass-card-elevated-frost rounded-3xl p-7 space-y-5 border-indigo-200 shadow-[0_20px_60px_rgba(79,70,229,0.15)] flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-indigo-100 pb-3">
                <span className="text-xs font-mono font-bold text-[#4338CA] uppercase">Decision Velocity</span>
                <TrendingUp className="w-4 h-4 text-[#4F46E5]" />
              </div>

              <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 text-center space-y-1">
                <span className="text-4xl font-extrabold text-[#1E1B4B] font-mono"><NumberTicker value={2.4} digits={1} suffix=" Days" /></span>
                <p className="text-xs font-sans text-[#4338CA] font-bold">Average Decision Resolution Time</p>
                <svg className="motion-trend" viewBox="0 0 150 28" role="img" aria-label="Illustrative downward trend"><title>Illustrative resolution time trend</title><path className="motion-draw" d="M2 5l22 5 17-3 22 11 20-7 24 10 21-3 20 7" stroke="#6366f1" strokeWidth="2" fill="none" pathLength="100" strokeDasharray="100" /></svg>
                <p className="text-[11px] text-emerald-700 font-mono pt-1">↑ 35% Faster than Benchmark</p>
              </div>

              <div className="space-y-2 text-xs font-sans text-[#475569]">
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-indigo-100">
                  <span>Cross-Meeting Stitch Threads:</span>
                  <span className="font-mono font-bold text-[#1E1B4B]"><NumberTicker value={12} suffix=" Connected" /></span>
                </div>
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-indigo-100">
                  <span>Auto-Escalated Stale Alerts:</span>
                  <span className="font-mono font-bold text-amber-700"><NumberTicker value={2} suffix=" Pending" /></span>
                </div>
              </div>
            </div>

            <Link
              href="/decisions"
              className="w-full py-3.5 rounded-xl motion-magnetic btn-indigo-glow text-xs font-bold text-center block transition shadow-md"
            >
              Explore Decision Audit Trail
            </Link>
          </div>

          {/* Real-time Alerts & Slack Sync Card */}
          <div className="glass-card-frost rounded-3xl p-7 space-y-5 border-white flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-indigo-100 pb-3">
                <span className="text-xs font-mono font-bold text-[#4338CA] uppercase">Webhook Integration</span>
                <BellRing className="w-4 h-4 text-amber-600" />
              </div>

              <div className="space-y-3">
                <div className="motion-list-row motion-dispatch p-3.5 rounded-2xl bg-white border border-indigo-100 space-y-1.5 shadow-sm">
                  <div className="flex items-center justify-between text-xs font-mono text-[#3730A3] font-bold">
                    <span>Slack Alert Dispatch</span>
                    <span className="text-[10px] text-emerald-600">Active</span>
                  </div>
                  <p className="text-xs text-[#475569] leading-relaxed">
                    &quot;⚡ Decision #DEC-104 assigned to Alex Rivera is approaching 14-day SLA deadline. Auto-escalated to channel.&quot;
                  </p>
                </div>

                <div className="motion-list-row motion-dispatch p-3.5 rounded-2xl bg-white border border-indigo-100 space-y-1.5 shadow-sm">
                  <div className="flex items-center justify-between text-xs font-mono text-[#3730A3] font-bold">
                    <span>Jira Issue Sync</span>
                    <span className="text-[10px] text-emerald-600">Active</span>
                  </div>
                  <p className="text-xs text-[#475569] leading-relaxed">
                    &quot;📌 Decision #DEC-302 converted to Jira ticket PROJ-842 with designated assignee.&quot;
                  </p>
                </div>
              </div>
            </div>

            <Link
              href="/settings/integrations"
              className="w-full py-3 rounded-xl btn-white-frost text-xs font-bold text-center block transition"
            >
              Configure Integrations
            </Link>
          </div>

        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────
          10. EMBEDDED AUTH SECTION
      ───────────────────────────────────────────────────────────── */}
      <section data-motion-section id="auth-section" className="py-20 px-6 max-w-md mx-auto w-full z-20">
        <div className="glass-card-elevated-frost rounded-3xl p-8 shadow-2xl space-y-6 relative border-white">
          <div className="space-y-3 text-center">
            <div className="inline-block mb-1">
              <span className="px-3.5 py-1 rounded-full bg-indigo-100 text-[10px] font-mono font-bold text-[#4338CA] uppercase border border-indigo-200 shadow-2xs">
                {authMode === 'forgot' ? 'PASSWORD RECOVERY' : authMode === 'signin' ? 'AUTHENTICATION' : 'REGISTRATION'}
              </span>
            </div>
            <h2 className="text-2xl font-sans font-extrabold text-[#1E1B4B]">
              {authMode === 'forgot' ? 'Reset Password' : authMode === 'signin' ? 'Welcome Back' : 'Create Meetrix Account'}
            </h2>
            <p className="text-xs font-sans text-[#475569] font-medium">
              {authMode === 'forgot'
                ? 'Enter your registered work email to receive a password reset code.'
                : authMode === 'signin'
                ? 'Sign in to access your team decision audit trail and owner index.'
                : 'Get started with autonomous meeting decision tracking in seconds.'}
            </p>
          </div>

          {/* Mode Switcher Pill Bar */}
          {authMode !== 'forgot' && (
            <div className="motion-auth-tabs grid grid-cols-2 gap-1 p-1 rounded-2xl bg-indigo-50 border border-indigo-100" data-mode={authMode}>
              <button
                aria-pressed={authMode === 'signin'}
                onClick={() => setAuthMode('signin')}
                className={`py-2.5 rounded-xl text-xs font-sans font-bold transition ${
                  authMode === 'signin'
                    ? 'text-[#3730A3]'
                    : 'text-[#64748B] hover:text-[#1E1B4B]'
                }`}
              >
                Sign In
              </button>
              <button
                aria-pressed={authMode === 'signup'}
                onClick={() => setAuthMode('signup')}
                className={`py-2.5 rounded-xl text-xs font-sans font-bold transition ${
                  authMode === 'signup'
                    ? 'text-[#3730A3]'
                    : 'text-[#64748B] hover:text-[#1E1B4B]'
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-mono font-bold">
              {error}
            </div>
          )}

          {successMessage && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-mono font-bold">
              {successMessage}
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleLogin} className="space-y-4 font-sans text-xs">
            
            {/* FULL NAME FIELD */}
            {authMode === 'signup' && (
              <div className="space-y-1.5 animate-in fade-in duration-200">
                <label className="text-[#3730A3] font-semibold">Full Name</label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#4F46E5] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    placeholder="Alex Rivera"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full bg-white border border-indigo-200 rounded-xl pl-10 pr-4 py-3 text-xs text-[#1E1B4B] placeholder-[#94A3B8] focus:outline-none focus:border-[#4F46E5] focus:ring-2 focus:ring-[#4F46E5]/20 transition shadow-sm"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[#3730A3] font-semibold">Work Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#4F46E5] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  placeholder="name@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-white border border-indigo-200 rounded-xl pl-10 pr-4 py-3 text-xs text-[#1E1B4B] placeholder-[#94A3B8] focus:outline-none focus:border-[#4F46E5] focus:ring-2 focus:ring-[#4F46E5]/20 transition shadow-sm"
                />
              </div>
            </div>

            {authMode !== 'forgot' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[#3730A3] font-semibold">Password</label>
                  <button
                    type="button"
                    onClick={() => { setAuthMode('forgot'); setError(''); setSuccessMessage(''); }}
                    className="text-[11px] text-[#4F46E5] hover:underline font-semibold"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#4F46E5] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-white border border-indigo-200 rounded-xl pl-10 pr-4 py-3 text-xs text-[#1E1B4B] placeholder-[#94A3B8] focus:outline-none focus:border-[#4F46E5] focus:ring-2 focus:ring-[#4F46E5]/20 transition shadow-sm"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-xl motion-magnetic btn-indigo-glow font-bold text-xs transition flex items-center justify-center space-x-2"
            >
              <span>
                {loading
                  ? 'Processing...'
                  : authMode === 'forgot'
                  ? 'Send Reset Link'
                  : authMode === 'signin'
                  ? 'Sign In to Dashboard'
                  : 'Create Free Account'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>

            {authMode === 'forgot' && (
              <button
                type="button"
                onClick={() => setAuthMode('signin')}
                className="w-full text-center text-xs text-[#64748B] hover:text-[#1E1B4B] font-medium pt-2 transition"
              >
                Back to Sign In
              </button>
            )}
          </form>
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────
          11. FOOTER
      ───────────────────────────────────────────────────────────── */}
      <footer className="border-t border-indigo-100 py-10 px-6 text-center text-xs font-sans text-[#475569] z-20 bg-white/80 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-6">
          <MeetrixLogo size="sm" />
          <div className="flex items-center space-x-6 text-xs text-[#3730A3] font-semibold">
            <a href="#capabilities" className="hover:text-[#4F46E5] transition">Capabilities</a>
            <a href="#demo" className="hover:text-[#4F46E5] transition">Demo</a>
            <a href="#accountability" className="hover:text-[#4F46E5] transition">Team Reliability</a>
            <a href="#auth-section" onClick={() => setAuthMode('signin')} className="hover:text-[#4F46E5] transition">Sign In</a>
          </div>
        </div>
      </footer>

    </div>
  );
}
