/**
 * Business details used by the Terms, Privacy Policy and Disclaimer pages. Edit them here only.
 *
 * ⚠ Values in [square brackets] are placeholders and MUST be replaced before these pages go live.
 * Indian law requires a named Grievance Officer with contact details on the site (IT Rules 2021,
 * rule 3(2); DPDP Act 2023). Have a lawyer review the final text.
 *
 * When the wording changes in a way members must re-accept, bump VERSION here and TERMS_VERSION
 * in server/src/constants/legal.js together.
 */
export const LEGAL = {
  VERSION: '2026-12-10',
  effectiveDate: '10 December 2026',
  brand: 'Kalyana Neram',
  site: 'kalyananeram.vercel.app',
  operator: '[Registered business / owner name]', // e.g. "XYZ Matrimony Services Pvt. Ltd." or the proprietor's name
  address: '[Registered postal address, City, Tamil Nadu, PIN]',
  supportEmail: '[support@yourdomain.com]',
  grievance: {
    name: '[Grievance Officer name]',
    email: '[grievance@yourdomain.com]',
    phone: '[+91 XXXXX XXXXX]',
    hours: 'Monday to Saturday, 10 am to 6 pm IST',
  },
  jurisdiction: '[City], Tamil Nadu', // courts with exclusive jurisdiction
};

/** True while any placeholder is still present (used to show a notice to admins/devs). */
export const legalHasPlaceholders = () => JSON.stringify(LEGAL).includes('[');
