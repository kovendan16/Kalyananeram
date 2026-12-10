import { useEffect } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { LogoMark } from '../components/Logo';
import { LEGAL, legalHasPlaceholders } from '../lib/legal';

/*
 * Terms of Use, Privacy Policy and Disclaimer. Written for members and families (plain language),
 * and to match what the app actually does. Business details come from lib/legal.js.
 * Not legal advice: have a lawyer review before relying on it.
 */

const L = LEGAL;
const Mail = ({ to }) => (
  <a href={`mailto:${to}`} className="font-medium text-maroon-700 underline decoration-gold-400 underline-offset-2 hover:text-maroon-600">
    {to}
  </a>
);
const To = ({ to, children }) => (
  <Link to={to} className="font-medium text-maroon-700 underline decoration-gold-400 underline-offset-2 hover:text-maroon-600">
    {children}
  </Link>
);

function GrievanceBox() {
  return (
    <div className="mt-3 rounded-2xl border border-gold-300 bg-gold-50/60 p-5 text-[15px]">
      <p className="font-semibold text-maroon-800">Grievance Officer</p>
      <dl className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-[max-content_1fr]">
        <dt className="text-maroon-900/60">Name</dt>
        <dd>{L.grievance.name}</dd>
        <dt className="text-maroon-900/60">Email</dt>
        <dd>
          <Mail to={L.grievance.email} />
        </dd>
        <dt className="text-maroon-900/60">Phone</dt>
        <dd>{L.grievance.phone}</dd>
        <dt className="text-maroon-900/60">Hours</dt>
        <dd>{L.grievance.hours}</dd>
        <dt className="text-maroon-900/60">Post</dt>
        <dd>
          {L.operator}, {L.address}
        </dd>
      </dl>
      <p className="mt-3 text-sm text-maroon-900/70">We acknowledge complaints within 24 hours and aim to resolve them within 15 days.</p>
    </div>
  );
}

/* ================================================================ Terms of Use */

const TERMS = [
  {
    id: 'about',
    title: 'About these terms',
    body: (
      <>
        <p>
          {L.brand} (“we”, “us”) is an online matrimonial platform operated by {L.operator}. It helps people looking to marry, and their families, find and contact suitable
          partners. These Terms of Use are an agreement between you and us. By registering or using the site or app you accept them, together with our <To to="/privacy">Privacy Policy</To> and{' '}
          <To to="/disclaimer">Disclaimer</To>.
        </p>
        <p>If you do not agree, please do not use {L.brand}.</p>
      </>
    ),
  },
  {
    id: 'eligibility',
    title: 'Who can use Kalyana Neram',
    body: (
      <>
        <p>You may register, or create a profile for someone else, only if the person whose profile it is:</p>
        <ul>
          <li>
            has reached the legal age of marriage in India: <strong>21 years for men and 18 years for women</strong>;
          </li>
          <li>is genuinely looking to marry and is legally free to do so (single, divorced, widowed, or as the law otherwise allows); and</li>
          <li>is not barred from using the service, for example because we removed an earlier account.</li>
        </ul>
        <p>
          Parents, siblings, relatives or friends may create a profile on someone’s behalf <strong>only with that person’s knowledge and consent</strong>. The person the profile is about is
          responsible for it, and we may ask them to confirm their consent.
        </p>
      </>
    ),
  },
  {
    id: 'account',
    title: 'Your account',
    body: (
      <ul>
        <li>One person, one profile. Do not create duplicate or fake profiles.</li>
        <li>Give true, current and complete information, and keep it up to date. Use recent photos of the person the profile is about.</li>
        <li>Your mobile number must be your own (or the person’s own) and able to receive a one-time password (OTP).</li>
        <li>Keep your password secret. You are responsible for everything done through your account. Tell us at once if you think someone else has used it.</li>
      </ul>
    ),
  },
  {
    id: 'conduct',
    title: 'Acceptable use',
    body: (
      <>
        <p>You agree not to:</p>
        <ul>
          <li>harass, threaten, stalk, insult or abuse any member, or contact someone who has made clear they are not interested;</li>
          <li>
            demand, offer or discuss <strong>dowry</strong> in any form. Dowry is a criminal offence under the Dowry Prohibition Act, 1961;
          </li>
          <li>ask members for money, gifts, investments or financial details, or run any scam;</li>
          <li>impersonate anyone, misstate your age, marital status, income, education or job, or post someone else’s photos;</li>
          <li>post content that is obscene, sexually explicit, hateful, defamatory, or that discriminates or promotes violence;</li>
          <li>share another member’s photos, contact details or personal information outside the platform without their permission;</li>
          <li>use the platform for dating, commercial purposes, advertising, recruiting, or for a marriage bureau or agency, unless we agree in writing;</li>
          <li>copy, scrape or download profiles with bots or scripts, or try to get around privacy settings, security or rate limits;</li>
          <li>break any law, including the Information Technology Act, 2000 and the rules under it.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'contact',
    title: 'Interests, contact details and privacy settings',
    body: (
      <>
        <p>
          You can send interests, save profiles and, where allowed, see a member’s mobile number to call them. Each member chooses in Settings whether their mobile number is visible to all
          signed-in members or only after they accept an interest. Your email address is never shown to other members.
        </p>
        <p>Use contact details only to discuss a possible marriage. We may record when a contact number is revealed or a call is started, to prevent misuse.</p>
      </>
    ),
  },
  {
    id: 'verification',
    title: 'Verification badges',
    body: (
      <>
        <p>
          Our team may check profiles, for example by confirming the mobile number by OTP, reviewing photos and details, and speaking to the member or their family. Badges show which checks
          our team has completed. They are <strong>not</strong> a guarantee of a person’s identity, character, intentions, background, health, income or anything else.
        </p>
        <p>Please read our <To to="/disclaimer">Disclaimer</To> and make your own enquiries before any commitment.</p>
      </>
    ),
  },
  {
    id: 'content',
    title: 'Your content',
    body: (
      <>
        <p>
          You keep ownership of the photos, horoscope details and text you add. You give us a non-exclusive, royalty-free licence to store, display and process it only to run the service:
          for example, to show your profile to other members according to your settings. This licence ends when you delete the content or your account, except for copies we must keep as
          described in the Privacy Policy.
        </p>
        <p>You confirm you have the right to upload everything you add, and that it does not break these terms or anyone else’s rights.</p>
      </>
    ),
  },
  {
    id: 'moderation',
    title: 'Reports, moderation and removal',
    body: (
      <>
        <p>
          Anyone can report a profile. We review reports and may, without notice, edit or hide content, ask for proof, hide a profile, suspend or remove an account, and block the mobile number
          and email from registering again. Where the law requires, we will share information with the police or other authorities.
        </p>
        <p>If you think we acted in error, write to our Grievance Officer (see below).</p>
      </>
    ),
  },
  {
    id: 'fees',
    title: 'Fees',
    body: (
      <p>
        All current features are free. If we introduce paid plans, their price, features and refund terms will be shown clearly before you pay, and you will never be charged without
        agreeing first.
      </p>
    ),
  },
  {
    id: 'ip',
    title: 'Our content',
    body: (
      <p>
        The {L.brand} name, logo, design and software belong to us or our licensors. You may not copy, modify or reuse them without our written permission.
      </p>
    ),
  },
  {
    id: 'liability',
    title: 'Disclaimers and limits of liability',
    body: (
      <>
        <p>
          The service is provided “as is” and “as available”. We are a platform that connects members; we are not a party to any conversation, meeting, engagement or marriage between
          members, and we are not responsible for what members say or do, online or offline. See the <To to="/disclaimer">Disclaimer</To>.
        </p>
        <p>
          To the extent the law allows, we are not liable for indirect or consequential losses, or for losses caused by other members, by third-party services, or by events outside our
          reasonable control. Nothing in these terms limits liability that cannot be limited by law.
        </p>
      </>
    ),
  },
  {
    id: 'indemnity',
    title: 'Indemnity',
    body: <p>You agree to compensate us for claims, losses and costs (including reasonable legal fees) that arise because you broke these terms or the law, or misused another member’s information.</p>,
  },
  {
    id: 'ending',
    title: 'Hiding or deleting your account',
    body: (
      <p>
        You can hide your profile or delete your account at any time in <To to="/settings">Settings</To>. Deleting removes your profile, photos and activity as described in the Privacy
        Policy. We may suspend or end your access if you break these terms.
      </p>
    ),
  },
  {
    id: 'changes',
    title: 'Changes to these terms',
    body: <p>We may update these terms. We will show the new date at the top and, for important changes, tell you on the site or by message. If you keep using the service after that, the new terms apply.</p>,
  },
  {
    id: 'law',
    title: 'Governing law',
    body: <p>These terms are governed by the laws of India. Courts in {L.jurisdiction} have exclusive jurisdiction, subject to any rights you have under consumer protection law.</p>,
  },
  {
    id: 'grievance',
    title: 'Grievance Officer and contact',
    body: (
      <>
        <p>
          For questions write to <Mail to={L.supportEmail} />. Under the Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021, complaints about content
          or about these terms can be sent to:
        </p>
        <GrievanceBox />
      </>
    ),
  },
];

/* ================================================================ Privacy Policy */

const PRIVACY = [
  {
    id: 'who',
    title: 'Who we are',
    body: (
      <p>
        {L.brand} is operated by {L.operator}, {L.address}. We decide how and why your personal data is used, which makes us the “Data Fiduciary” under the Digital Personal Data
        Protection Act, 2023 (DPDP Act). This policy explains what we collect, why, who can see it, and your rights. Questions: <Mail to={L.supportEmail} />.
      </p>
    ),
  },
  {
    id: 'collect',
    title: 'What we collect',
    body: (
      <>
        <p>
          <strong>Information you give us</strong>
        </p>
        <ul>
          <li>Account details: name, mobile number, email address (optional), password (stored only in scrambled “hashed” form), date of birth, gender and marital status.</li>
          <li>
            Profile details: religion, community or caste, mother tongue, height, physical status, education, job, income, family details, diet, smoking and drinking habits, city, state, and
            the “about” text you write.
          </li>
          <li>Horoscope details you choose to add (such as star, rasi and birth time) and any horoscope document you upload.</li>
          <li>Photos of the person the profile is about.</li>
          <li>Partner preferences, and messages you send to our team, including reports and any screenshots attached to them.</li>
        </ul>
        <p className="mt-4">
          <strong>Information created when you use the service</strong>
        </p>
        <ul>
          <li>Interests sent and received, saved profiles, profiles you viewed and who viewed yours, and a record when a contact number is revealed or a call is started.</li>
          <li>Notifications, your alert settings, and if you allow browser notifications, a technical address for your device supplied by your browser.</li>
          <li>Sign-in records: IP address, browser and device type, and times. These are used for security.</li>
          <li>Verification notes made by our team, and the status of each check.</li>
        </ul>
        <p className="mt-4">
          Religion, caste, horoscope details and photos can be sensitive. You decide whether to add the optional ones. We use them only to run matchmaking and do not sell them or use them for
          advertising.
        </p>
      </>
    ),
  },
  {
    id: 'why',
    title: 'Why we use it',
    body: (
      <ul>
        <li>To create your account and confirm your mobile number with an OTP.</li>
        <li>To show your profile to other members according to your settings, and to suggest matches based on both sides’ preferences.</li>
        <li>To let members send interests, save profiles and contact each other as allowed.</li>
        <li>To send you notifications, SMS, email and browser alerts you have chosen. You can switch them off in Settings.</li>
        <li>To verify profiles, keep members safe, investigate reports, prevent fraud and enforce our Terms.</li>
        <li>To keep the service secure and working, and to meet legal obligations.</li>
      </ul>
    ),
  },
  {
    id: 'consent',
    title: 'Your consent',
    body: (
      <p>
        We process your personal data on the basis of the consent you give when you register, which we record along with the policy version and date. You can withdraw consent at any time by
        deleting your account in <To to="/settings">Settings</To> or by writing to us. Withdrawal does not affect processing already done, and we may keep some data where the law requires (see
        “How long we keep it”).
      </p>
    ),
  },
  {
    id: 'see',
    title: 'Who can see your information',
    body: (
      <ul>
        <li>
          <strong>Other signed-in members</strong> can see your profile details and photos, unless you hide your profile in Settings.
        </li>
        <li>
          <strong>Visitors who are not signed in</strong> may see a short summary of recently joined members on our home page: first name and initial, age, city, education and job. No photo,
          contact details or profile ID are shown. You can switch this off in Settings.
        </li>
        <li>
          <strong>Your mobile number</strong> is shown according to your choice in Settings: to all signed-in members, or only to people whose interest you accepted.
        </li>
        <li>
          <strong>Your email address</strong> is never shown to other members.
        </li>
        <li>
          <strong>Our team</strong> can see what they need for their role (for example verification or handling reports). Staff actions are logged.
        </li>
        <li>
          <strong>Authorities</strong>, where we are legally required to share information or need to protect someone’s safety.
        </li>
      </ul>
    ),
  },
  {
    id: 'providers',
    title: 'Service providers',
    body: (
      <>
        <p>We use trusted companies to run the service. They process data only on our instructions:</p>
        <ul>
          <li>MongoDB Atlas: database hosting.</li>
          <li>Cloudinary: storage and delivery of photos, horoscope documents and report attachments. Photos are delivered through links that expire.</li>
          <li>Vercel: website and app hosting.</li>
          <li>SMS and email providers (such as Twilio and Brevo): sending OTPs and the alerts you choose.</li>
          <li>Browser push services run by your browser’s maker (Google, Mozilla, Apple, Microsoft): delivering notifications you allow.</li>
          <li>Google Fonts: loading the site’s fonts, which shares your IP address with Google.</li>
        </ul>
        <p>Some of these providers may store or process data outside India. We choose providers with strong security, and we follow any restrictions the Government of India sets on such transfers.</p>
        <p>
          <strong>We do not sell your personal data</strong> and we do not use advertising or tracking cookies.
        </p>
      </>
    ),
  },
  {
    id: 'cookies',
    title: 'Cookies and storage on your device',
    body: (
      <ul>
        <li>One essential cookie keeps you signed in. It cannot be read by scripts on the page.</li>
        <li>Your browser’s local storage remembers small choices, such as closing the “install app” banner.</li>
        <li>If you install the app, it stores the site’s files on your device so it opens faster. It never stores profiles, photos or messages.</li>
      </ul>
    ),
  },
  {
    id: 'keep',
    title: 'How long we keep it',
    body: (
      <>
        <ul>
          <li>We keep your data while your account is active or hidden.</li>
          <li>
            When you delete your account, we delete your profile, photos, horoscope document, preferences, interests, saved profiles, profile views, notifications and call records, and we
            erase your name, email and mobile number from the account record.
          </li>
          <li>
            We keep a minimal record (account status, reports made by or about you, moderation actions and staff audit logs) for safety, to prevent misuse, and to meet legal obligations,
            for as long as needed for those purposes.
          </li>
          <li>If an account is removed for breaking our Terms, we keep a one-way scrambled code (not the actual number or email) to stop it registering again.</li>
          <li>OTP codes expire within minutes, and sign-in records expire automatically. Any backup copies held by our database provider are replaced on a rolling basis.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'rights',
    title: 'Your rights',
    body: (
      <>
        <p>Under the DPDP Act you can:</p>
        <ul>
          <li>ask for a summary of the personal data we hold about you and how we use it;</li>
          <li>correct or update it. Most details can be edited directly in your profile;</li>
          <li>erase it by deleting your account in Settings, or ask us to;</li>
          <li>withdraw consent and turn off any alert;</li>
          <li>nominate someone to exercise these rights if you die or cannot act yourself;</li>
          <li>complain to our Grievance Officer, and if you are not satisfied, to the Data Protection Board of India.</li>
        </ul>
        <p>
          To use a right, write to <Mail to={L.grievance.email} /> from your registered email or mention your registered mobile number. We may verify your identity first.
        </p>
      </>
    ),
  },
  {
    id: 'security',
    title: 'Security',
    body: (
      <p>
        We use encrypted connections (HTTPS), store passwords and OTPs only in hashed form, deliver photos through expiring signed links, limit staff access by role, and log staff actions. No
        system is completely secure. If a breach affects you, we will inform you and the authorities as the law requires.
      </p>
    ),
  },
  {
    id: 'children',
    title: 'Children',
    body: <p>The service is only for adults of legal marriageable age. We do not knowingly collect data about anyone under 18, and we delete such profiles when we find them.</p>,
  },
  {
    id: 'changes',
    title: 'Changes to this policy',
    body: <p>We will show the date of any update at the top of this page. For important changes we will tell you on the site or by message and, where needed, ask for your consent again.</p>,
  },
  {
    id: 'grievance',
    title: 'Contact and Grievance Officer',
    body: (
      <>
        <p>For privacy questions or complaints, contact:</p>
        <GrievanceBox />
      </>
    ),
  },
];

/* ================================================================ Disclaimer */

const DISCLAIMER = [
  {
    id: 'platform',
    title: 'We are a platform, not a marriage broker',
    body: (
      <p>
        {L.brand} provides an online space where people looking to marry, and their families, can find and contact each other. We do not arrange marriages, act as an agent for any member,
        or take part in discussions between families. We do not promise that you will find a match or get married.
      </p>
    ),
  },
  {
    id: 'info',
    title: 'Member information',
    body: (
      <>
        <p>
          Profiles, photos, horoscope details and other information are provided by members themselves. We do not check every detail and cannot guarantee that it is true, complete or current.
        </p>
        <p>
          Verification badges show only the specific checks our team completed at the time. They do not confirm a person’s identity documents, character, intentions, criminal record, health,
          family background, income or job.
        </p>
      </>
    ),
  },
  {
    id: 'diligence',
    title: 'Do your own checks',
    body: (
      <>
        <p>Before any commitment, please:</p>
        <ul>
          <li>involve your family, and verify education, job, income, marital status and family details independently;</li>
          <li>meet for the first time in a public place, and tell someone you trust where you are going;</li>
          <li>
            <strong>never send money</strong>, share bank details, OTPs or passwords, or agree to any dowry demand;
          </li>
          <li>be careful with anyone who avoids video calls or meeting family, or pushes you to decide quickly.</li>
        </ul>
        <p>If something feels wrong, use “Report” on the profile. In an emergency, call 112 or your local police.</p>
      </>
    ),
  },
  {
    id: 'horoscope',
    title: 'Horoscope information',
    body: (
      <p>
        Horoscope details and any matching (porutham) shown on {L.brand} are provided for traditional and cultural reference only. They are not scientific, medical or professional advice,
        and should not be the only basis for any decision.
      </p>
    ),
  },
  {
    id: 'conduct',
    title: 'Conduct of members',
    body: (
      <p>
        We are not responsible for what members say or do, on or off the platform, including any meeting, relationship, engagement or marriage, or any loss that results. Our liability is
        limited as set out in our <To to="/terms">Terms of Use</To>.
      </p>
    ),
  },
  {
    id: 'availability',
    title: 'Availability and third parties',
    body: (
      <p>
        We work to keep the service available and accurate, but it is provided “as is” and may sometimes be interrupted. SMS, email and notification delivery depend on third-party networks
        we do not control. Links to other websites are for convenience only; we are not responsible for their content.
      </p>
    ),
  },
  {
    id: 'contact',
    title: 'Questions',
    body: (
      <p>
        Write to <Mail to={L.supportEmail} />, or see the Grievance Officer details in our <To to="/terms#grievance">Terms of Use</To>.
      </p>
    ),
  },
];

const DOCS = {
  terms: { path: '/terms', tab: 'Terms of Use', title: 'Terms of Use', tamil: 'பயன்பாட்டு விதிமுறைகள்', sections: TERMS },
  privacy: { path: '/privacy', tab: 'Privacy Policy', title: 'Privacy Policy', tamil: 'தனியுரிமைக் கொள்கை', sections: PRIVACY },
  disclaimer: { path: '/disclaimer', tab: 'Disclaimer', title: 'Disclaimer', tamil: 'பொறுப்புத் துறப்பு', sections: DISCLAIMER },
};

export default function Legal({ doc = 'terms' }) {
  const d = DOCS[doc];

  useEffect(() => {
    document.title = `${d.title} · ${L.brand}`;
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
    else window.scrollTo(0, 0);
    return () => {
      document.title = 'Kalyana Neram — Auspicious beginnings';
    };
  }, [d.title]);

  return (
    <div className="min-h-dvh bg-[#fdf8f0]">
      <header className="border-b border-gold-200/70 bg-[#fdf8f0]">
        <div className="mx-auto flex h-[68px] max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5" aria-label="Kalyana Neram home">
            <LogoMark className="size-10" />
            <span className="font-display text-xl font-bold text-maroon-600 sm:text-2xl">KalyanaNeram</span>
          </Link>
          <Link to="/" className="rounded-xl border border-maroon-600/40 px-3 py-2 text-sm font-medium text-maroon-700 hover:bg-maroon-50">
            ← Home
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6">
        <nav className="flex flex-wrap gap-2" aria-label="Legal documents">
          {Object.values(DOCS).map((x) => (
            <NavLink
              key={x.path}
              to={x.path}
              className={({ isActive }) =>
                `rounded-full px-4 py-2 text-sm font-semibold transition ${isActive ? 'bg-maroon-600 text-white shadow-sm' : 'bg-white text-maroon-800 ring-1 ring-gold-200 hover:bg-gold-50'}`
              }
            >
              {x.tab}
            </NavLink>
          ))}
        </nav>

        {import.meta.env.DEV && legalHasPlaceholders() && (
          <p className="mt-5 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
            Dev note: fill in the [bracketed] business and Grievance Officer details in client/src/lib/legal.js before publishing.
          </p>
        )}

        <div className="mt-8">
          <p className="font-tamil text-gold-600">{d.tamil}</p>
          <h1 className="mt-1 font-display text-4xl font-bold text-maroon-600 sm:text-5xl">{d.title}</h1>
          <p className="mt-3 text-sm text-maroon-900/60">Last updated: {L.effectiveDate}</p>
        </div>

        <div className="mt-8 grid gap-10 lg:grid-cols-[230px_1fr]">
          <aside className="hidden lg:block">
            <nav className="sticky top-6 space-y-1 text-sm" aria-label="On this page">
              <p className="mb-2 font-semibold text-maroon-900/70">On this page</p>
              {d.sections.map((s, i) => (
                <a key={s.id} href={`#${s.id}`} className="block rounded-lg px-2 py-1.5 text-maroon-900/70 hover:bg-gold-50 hover:text-maroon-700">
                  {i + 1}. {s.title}
                </a>
              ))}
            </nav>
          </aside>

          <article className="space-y-9 rounded-3xl bg-white p-6 text-[15.5px] leading-relaxed text-ink/85 shadow-[0_18px_50px_-30px_rgba(43,18,22,.35)] ring-1 ring-gold-200/70 sm:p-10 [&_li]:mt-1.5 [&_p+p]:mt-3 [&_p+ul]:mt-2 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5 [&_ul+p]:mt-3">
            {d.sections.map((s, i) => (
              <section key={s.id} id={s.id} className="scroll-mt-6">
                <h2 className="mb-3 font-display text-xl font-bold text-maroon-700 sm:text-2xl">
                  {i + 1}. {s.title}
                </h2>
                {s.body}
              </section>
            ))}
          </article>
        </div>
      </main>

      <LegalFooter />
    </div>
  );
}

/** Small row of legal links for footers. */
export function LegalLinks({ className = '' }) {
  return (
    <nav className={`flex flex-wrap items-center justify-center gap-x-4 gap-y-1 ${className}`} aria-label="Legal">
      <Link to="/terms" className="hover:underline">
        Terms of Use
      </Link>
      <Link to="/privacy" className="hover:underline">
        Privacy Policy
      </Link>
      <Link to="/disclaimer" className="hover:underline">
        Disclaimer
      </Link>
    </nav>
  );
}

function LegalFooter() {
  return (
    <footer className="bg-maroon-600 text-cream">
      <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-3 px-6 py-6 text-sm text-cream/80 sm:flex-row">
        <span>
          © {new Date().getFullYear()} {L.brand} · <span className="font-tamil">கல்யாண நேரம்</span>
        </span>
        <LegalLinks />
      </div>
    </footer>
  );
}
