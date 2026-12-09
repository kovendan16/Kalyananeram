import { Link } from 'react-router-dom';
import { LogoMark } from '../components/Logo';

const PAGES = {
  horoscope: {
    title: 'Horoscope Match',
    tamil: 'ஜாதகப் பொருத்தம்',
    body: 'Porutham matching — checking compatibility from both partners’ birth stars (nakshatra) and rasi — is being built. It will appear on every profile once it’s ready.',
  },
  membership: {
    title: 'Membership Plans',
    tamil: 'உறுப்பினர் திட்டங்கள்',
    body: 'Free, Basic, Premium and Elite plans are on the way. Everything you can do today is free — including browsing, matching and reporting.',
  },
};

export default function ComingSoon({ page }) {
  const p = PAGES[page];
  return (
    <div className="kolam-bg flex min-h-dvh flex-col items-center justify-center bg-[#fdf8f0] px-4 text-center">
      <LogoMark className="size-20" />
      <p className="mt-6 font-tamil text-gold-600">{p.tamil}</p>
      <h1 className="mt-1 font-display text-5xl font-bold text-maroon-600">{p.title}</h1>
      <span className="mt-3 rounded-full bg-gold-100 px-3 py-1 text-xs font-semibold tracking-widest text-gold-700 uppercase">Coming soon</span>
      <p className="mt-5 max-w-lg text-maroon-900/70">{p.body}</p>
      <div className="mt-8 flex gap-3">
        <Link to="/" className="rounded-xl border border-maroon-600/50 px-5 py-2.5 font-medium text-maroon-700 hover:bg-maroon-50">
          Back to home
        </Link>
        <Link to="/discover" className="rounded-xl bg-maroon-600 px-5 py-2.5 font-semibold text-white hover:bg-maroon-700">
          Search profiles
        </Link>
      </div>
    </div>
  );
}
