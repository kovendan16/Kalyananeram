import { Link } from 'react-router-dom';
import { VerificationBadges } from './Badges';
import { VerificationStageBadge, shownStage } from './VerificationStage';
import { heightLabel, label } from '../lib/format';

/** Default picture shown when a member has no photo, or the viewer isn't allowed to see it. */
const CLOUD = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
const FOLDER = import.meta.env.VITE_CLOUDINARY_FOLDER || 'kalyana-neram';
const localDefault = (gender) => (gender === 'male' ? '/default-male.png' : '/default-female.png');
/** Served from Cloudinary (auto format/quality) when configured; the bundled file is the fallback. */
export const defaultPhoto = (gender) => (CLOUD ? `https://res.cloudinary.com/${CLOUD}/image/upload/f_auto,q_auto/${FOLDER}/defaults/default-${gender === 'male' ? 'male' : 'female'}` : localDefault(gender));
/** onError handler: if Cloudinary is unreachable, fall back to the local default picture once. */
export const avatarFallback = (gender) => (e) => {
  const local = localDefault(gender);
  if (!e.currentTarget.src.endsWith(local)) e.currentTarget.src = local;
};

export function PhotoFrame({ photo, name, gender, className = '', compact = false }) {
  if (photo && !photo.locked && photo.url) {
    return <img src={photo.url} alt={`Photo of ${name}`} loading="lazy" className={`h-full w-full object-cover ${className}`} />;
  }
  return (
    <div className="relative h-full w-full">
      <img src={defaultPhoto(gender)} onError={avatarFallback(gender)} alt="" aria-hidden="true" className="h-full w-full object-cover object-[50%_12%] transition duration-700 group-hover:scale-[1.03]" />
      {photo?.locked && photo.lockReason !== 'restricted' && !compact && (
        <span className="absolute bottom-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-xs whitespace-nowrap text-maroon-800 shadow-sm">
          <svg viewBox="0 0 24 24" className="size-3.5 fill-current" aria-hidden="true">
            <path d="M7 10V7a5 5 0 0110 0v3h1a1 1 0 011 1v10a1 1 0 01-1 1H6a1 1 0 01-1-1V11a1 1 0 011-1h1zm2 0h6V7a3 3 0 00-6 0v3z" />
          </svg>
          {photo.lockReason === 'shortlisted' ? 'Private photo' : 'Visible after connecting'}
        </span>
      )}
    </div>
  );
}

export function ProfileCard({ p }) {
  return (
    <Link
      to={`/profiles/${p.profileCode}`}
      className="card group block animate-fade-up overflow-hidden transition hover:-translate-y-0.5 hover:shadow-[0_16px_40px_-16px_rgba(123,30,46,.35)]"
    >
      <div className="relative aspect-[4/5] overflow-hidden">
        <PhotoFrame photo={p.photo} name={p.displayName} gender={p.gender} className="transition duration-500 group-hover:scale-[1.03]" />
        {p.matchPercent != null && (
          <span className="absolute top-3 right-3 rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold text-maroon-700 shadow-sm backdrop-blur">
            {p.matchPercent}% match
          </span>
        )}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-maroon-900/85 via-maroon-900/40 to-transparent p-4 pt-12 text-white">
          <h3 className="font-serif text-2xl leading-tight font-semibold">{p.displayName}</h3>
          <p className="text-sm text-white/85">
            {p.age} yrs · {heightLabel(p.heightCm).split(' · ')[0]} · {p.city}
          </p>
        </div>
      </div>
      <div className="space-y-2 p-4">
        <p className="line-clamp-1 text-sm text-maroon-900/80">
          {p.occupation} · {label(p.educationLevel)}
        </p>
        <p className="line-clamp-1 text-sm text-maroon-900/55">
          {[p.religion, p.community, p.motherTongue].filter(Boolean).join(' · ')}
        </p>
        <div className="flex items-center justify-between gap-2 pt-1">
          <VerificationStageBadge stage={shownStage(p.verificationStage)} compact />
          <VerificationBadges badges={p.badges} compact />
          {p.activity && <span className="shrink-0 text-xs text-maroon-900/45">{p.activity}</span>}
        </div>
      </div>
    </Link>
  );
}

export function CardSkeleton() {
  return (
    <div className="card overflow-hidden" aria-hidden="true">
      <div className="aspect-[4/5] animate-pulse bg-sand" />
      <div className="space-y-2 p-4">
        <div className="h-3.5 w-3/4 animate-pulse rounded bg-sand" />
        <div className="h-3.5 w-1/2 animate-pulse rounded bg-sand" />
      </div>
    </div>
  );
}

export function CardGrid({ children }) {
  return <div className="grid grid-cols-1 gap-5 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{children}</div>;
}
