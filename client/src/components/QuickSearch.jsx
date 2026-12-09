import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

/* Home-page style quick search (Looking for / Age / Location / Community). Used on the home page and dashboard. */

const CITIES = ['Chennai', 'Coimbatore', 'Madurai', 'Tiruchirappalli', 'Salem', 'Tirunelveli', 'Erode', 'Vellore', 'Thanjavur', 'Thoothukudi', 'Puducherry', 'Bengaluru', 'Hyderabad', 'Kochi', 'Mumbai', 'Pune', 'Delhi'];
const COMMUNITIES = ['Mudaliar', 'Pillai', 'Iyer', 'Iyengar', 'Chettiar', 'Nadar', 'Gounder', 'Naidu', 'Vanniyar', 'Thevar', 'Yadavar', 'Vishwakarma', 'Roman Catholic', 'CSI', 'Sunni'];

const ICONS = {
  people: 'M16 11a4 4 0 10-4-4 4 4 0 004 4zm-8 0a3 3 0 10-3-3 3 3 0 003 3zm0 2c-2.7 0-8 1.3-8 4v3h8v-3c0-1.1.4-2.1 1.2-3A11 11 0 008 13zm8 0c-2.7 0-8 1.3-8 4v3h16v-3c0-2.7-5.3-4-8-4z',
  cake: 'M12 6a2 2 0 001.9-2.6L12 0l-1.9 3.4A2 2 0 0012 6zm6 3H6a3 3 0 00-3 3v1.5c0 1 .8 1.8 1.8 1.8.5 0 1-.2 1.3-.5l1.9-1.9 1.9 1.9a2 2 0 002.6 0l1.9-1.9 1.9 1.9c.3.3.8.5 1.3.5 1 0 1.8-.8 1.8-1.8V12a3 3 0 00-3-3zM4 17v4a1 1 0 001 1h14a1 1 0 001-1v-4c-1.6.9-3.6.7-5-.6-1.7 1.4-4.3 1.4-6 0-1.4 1.3-3.4 1.5-5 .6z',
  pin: 'M12 2a7 7 0 00-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 00-7-7zm0 9.5A2.5 2.5 0 1112 6a2.5 2.5 0 010 5.5z',
  community: 'M12 12a3.5 3.5 0 100-7 3.5 3.5 0 000 7zm-6.5 1a2.5 2.5 0 100-5 2.5 2.5 0 000 5zm13 0a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM12 13.5c-3 0-6 1.5-6 4V20h12v-2.5c0-2.5-3-4-6-4zM5 14.5c-2.4.2-5 1.3-5 3.3V20h4.5v-2.5c0-1.1.2-2.1.5-3zm14 0c.3.9.5 1.9.5 3V20H24v-2.2c0-2-2.6-3.1-5-3.3z',
};

function Field({ icon, label, children }) {
  return (
    <label className="relative flex min-w-0 flex-1 cursor-pointer items-center gap-3 px-4 py-4 xl:px-5">
      <svg viewBox="0 0 24 24" className="size-8 shrink-0 fill-maroon-600" aria-hidden="true">
        <path d={ICONS[icon]} />
      </svg>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] text-maroon-900/60">{label}</span>
        {children}
      </span>
      <svg viewBox="0 0 24 24" className="pointer-events-none size-5 shrink-0 text-maroon-900" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
        <path d="M6 9l6 6 6-6" />
      </svg>
    </label>
  );
}

export function HeroSearch({ defaultLookingFor = 'female' }) {
  const navigate = useNavigate();
  const [q, setQ] = useState({ lookingFor: defaultLookingFor, age: '22-32', city: '', community: '' });
  const set = (k) => (e) => setQ((s) => ({ ...s, [k]: e.target.value }));
  const ctl = 'absolute inset-0 cursor-pointer opacity-0';
  const shown = 'block truncate text-[16px] font-semibold text-maroon-900';
  const submit = (e) => {
    e.preventDefault();
    const [ageMin, ageMax] = q.age.split('-');
    const p = new URLSearchParams({ ageMin, ageMax });
    if (q.city) p.set('city', q.city);
    if (q.community) p.set('community', q.community);
    navigate(`/discover?${p}`);
  };
  const AGES = ['18-21', '22-25', '22-32', '26-30', '31-35', '36-40', '41-50', '51-70'];
  return (
    <form
      onSubmit={submit}
      aria-label="Quick search"
      className="relative z-10 mx-auto flex max-w-[1230px] flex-col divide-y divide-maroon-900/10 rounded-2xl bg-white p-1.5 shadow-[0_24px_50px_-24px_rgba(90,20,32,.45)] lg:flex-row lg:items-center lg:divide-x lg:divide-y-0"
    >
      <Field icon="people" label="Looking for">
        <span className={shown}>{q.lookingFor === 'female' ? 'Bride' : 'Groom'}</span>
        <select aria-label="Looking for" className={ctl} value={q.lookingFor} onChange={set('lookingFor')}>
          <option value="female">Bride</option>
          <option value="male">Groom</option>
        </select>
      </Field>
      <Field icon="cake" label="Age">
        <span className={shown}>{q.age.replace('-', ' – ')}</span>
        <select aria-label="Age range" className={ctl} value={q.age} onChange={set('age')}>
          {AGES.map((a) => (
            <option key={a} value={a}>
              {a.replace('-', ' – ')}
            </option>
          ))}
        </select>
      </Field>
      <Field icon="pin" label="Location">
        <span className={shown}>{q.city || 'Any Location'}</span>
        <select aria-label="Location" className={ctl} value={q.city} onChange={set('city')}>
          <option value="">Any Location</option>
          {CITIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </Field>
      <Field icon="community" label="Community">
        <span className={shown}>{q.community || 'Any Community'}</span>
        <select aria-label="Community" className={ctl} value={q.community} onChange={set('community')}>
          <option value="">Any Community</option>
          {COMMUNITIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </Field>
      <div className="p-2 lg:pl-5">
        <button
          type="submit"
          className="flex w-full items-center justify-center gap-3 rounded-xl bg-maroon-600 px-8 py-[15px] text-xl font-medium text-white shadow-md shadow-maroon-900/25 transition hover:bg-maroon-700 lg:w-auto"
        >
          <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
          </svg>
          Search
        </button>
      </div>
    </form>
  );
}

