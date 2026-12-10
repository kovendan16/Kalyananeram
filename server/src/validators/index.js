const { z } = require('zod');
const O = require('../constants/options');
const { normalizeMobile, ageFromDob } = require('../utils');

const str = (max) => z.string().trim().max(max);
const optStr = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v === '' ? undefined : v));
const enumOf = (list) => z.enum(list);

const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128)
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/\d/, 'Password must contain a number');

const mobile = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const n = normalizeMobile(v);
    if (!n) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Enter a valid mobile number' });
    return n;
  });

const dob = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
  .transform((v) => new Date(`${v}T00:00:00.000Z`))
  .refine((d) => !Number.isNaN(d.getTime()), 'Invalid date')
  .refine((d) => ageFromDob(d) >= 18, 'You must be at least 18 years old to register')
  .refine((d) => ageFromDob(d) <= 100, 'Please enter a valid date of birth');

const identifier = z.string().trim().min(3).max(120);
const otpCode = z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code');

/** Legal minimum age of marriage in India (Prohibition of Child Marriage Act, 2006): 21 for men, 18 for women. */
const marriageAge = (d, ctx) => {
  if (d.gender === 'male' && d.dob && ageFromDob(d.dob) < 21) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['dob'], message: 'Grooms must be at least 21 years old (legal age of marriage)' });
};

const registerFields = z.object({
    fullName: str(80).min(2, 'Enter your full name'),
    // Optional: some members don't use email. Mobile is always required.
    email: z
      .union([z.literal(''), z.string().trim().toLowerCase().email('Enter a valid email')])
      .optional()
      .transform((v) => v || undefined),
    mobile,
    password,
    dob,
    gender: enumOf(O.GENDERS),
    maritalStatus: enumOf(O.MARITAL_STATUSES),
    religion: z.enum(O.RELIGIONS).optional().or(z.literal('').transform(() => undefined)),
    community: optStr(60),
    location: z.object({ city: str(60).min(1, 'Enter your city'), state: optStr(60), country: str(60).min(1).default('India') }),
    profileCreatedBy: enumOf(O.PROFILE_CREATED_BY),
    physicalStatus: z.enum(O.PHYSICAL_STATUSES).default('normal'),
    acceptTerms: z.literal(true, { errorMap: () => ({ message: 'Please accept the terms to continue' }) }),
});

const auth = {
  register: registerFields.superRefine(marriageAge),
  verifyOtp: z.object({ identifier, channel: z.enum(['email', 'mobile']), code: otpCode }),
  resendOtp: z.object({ identifier, channel: z.enum(['email', 'mobile']) }),
  sendVerifyCode: z.object({ channel: z.enum(['email', 'mobile']) }),
  confirmVerifyCode: z.object({ channel: z.enum(['email', 'mobile']), code: otpCode }),
  changeContact: z.discriminatedUnion('channel', [
    z.object({ channel: z.literal('mobile'), value: mobile, password: z.string().min(1).max(128) }),
    z.object({ channel: z.literal('email'), value: z.string().trim().toLowerCase().email('Enter a valid email'), password: z.string().min(1).max(128) }),
  ]),
  confirmContact: z.object({ channel: z.enum(['email', 'mobile']), code: otpCode }),
  alerts: z.object({ smsInterests: z.boolean().optional(), smsNewProfiles: z.boolean().optional(), email: z.boolean().optional(), push: z.boolean().optional(), pushNewProfiles: z.boolean().optional() }),
  login: z.object({ identifier, password: z.string().min(1).max(128) }),
  forgot: z.object({ identifier }),
  otpLoginRequest: z.object({ mobile: identifier }),
  otpLoginVerify: z.object({ mobile: identifier, code: otpCode }),
  reset: z.object({ identifier, code: otpCode, newPassword: password }),
  changePassword: z.object({ currentPassword: z.string().min(1).max(128), newPassword: password }),
  confirmPassword: z.object({ password: z.string().min(1).max(128), reason: optStr(500) }),
};

const heightCm = z.coerce.number().int().min(O.HEIGHT_RANGE_CM.min).max(O.HEIGHT_RANGE_CM.max);
const smallInt = z.coerce.number().int().min(0).max(15);

const house = z.coerce.number().int().min(1).max(12);
const profile = {
  horoscope: z.object({
    timeOfBirth: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM (24-hour)')
      .optional()
      .or(z.literal('').transform(() => undefined)),
    rasi: z.enum(O.RASIS).optional().or(z.literal('').transform(() => undefined)),
    nakshatra: z.enum(O.NAKSHATRAS).optional().or(z.literal('').transform(() => undefined)),
    lagnam: z.enum(O.RASIS).optional().or(z.literal('').transform(() => undefined)),
    dosham: z.enum(O.DOSHAMS).optional().or(z.literal('').transform(() => undefined)),
    // { lagna: 1, sun: 5, ... } - only known bodies, each in house 1-12
    chart: z.record(z.enum(O.CHART_BODIES), house).default({}),
    visibility: z.enum(O.HOROSCOPE_VISIBILITY).default('members'),
  }),
  verificationRequest: z.object({
    managedBy: z.enum(['self', 'parent', 'sibling', 'relative', 'friend']),
    candidateMobile: mobile,
    bestTime: z.string().trim().max(60).optional(),
    message: z.string().trim().max(500).optional(),
  }),
  personal: z.object({
    displayName: str(60).min(2),
    heightCm,
    maritalStatus: enumOf(O.MARITAL_STATUSES),
    hasChildren: z.boolean().optional(),
    motherTongue: enumOf(O.MOTHER_TONGUES),
    religion: enumOf(O.RELIGIONS),
    community: optStr(60),
    subCommunity: optStr(60),
    diet: z.enum(O.DIET).optional(),
    smoking: z.enum(O.HABIT_OPTIONS).optional(),
    drinking: z.enum(O.HABIT_OPTIONS).optional(),
    physicalStatus: z.enum(O.PHYSICAL_STATUSES).default('normal'),
    disabilityDetails: optStr(300),
    birthPlace: optStr(100),
    educationLevel: enumOf(O.EDUCATION_LEVELS),
    educationDetail: optStr(120),
    occupationSector: enumOf(O.OCCUPATION_SECTORS),
    occupation: str(80).min(2),
    monthlyIncome: z.enum(O.MONTHLY_INCOME_RANGES).optional(),
    city: str(60).min(1),
    state: optStr(60),
    country: str(60).min(1),
    about: optStr(1500),
  }),
  family: z.object({
    fatherName: optStr(80),
    motherName: optStr(80),
    hasSiblings: z.boolean().optional(),
    siblings: z
      .array(
        z.object({
          relation: z.enum(O.SIBLING_RELATIONS),
          name: optStr(60),
          age: z.coerce.number().int().min(0).max(99).optional(),
          status: z.enum(O.SIBLING_STATUSES).optional(),
        })
      )
      .max(15)
      .optional(),
    fatherOccupation: optStr(80),
    motherOccupation: optStr(80),
    brothers: smallInt.optional(),
    brothersMarried: smallInt.optional(),
    sisters: smallInt.optional(),
    sistersMarried: smallInt.optional(),
    familyType: enumOf(O.FAMILY_TYPES),
    familyStatus: z.enum(O.FAMILY_STATUSES).optional(),
    familyLocation: optStr(100),
    aboutFamily: optStr(1000),
  }),
  preferences: z
    .object({
      ageMin: z.coerce.number().int().min(O.AGE_RANGE.min).max(O.AGE_RANGE.max),
      ageMax: z.coerce.number().int().min(O.AGE_RANGE.min).max(O.AGE_RANGE.max),
      heightMinCm: heightCm.optional().nullable(),
      heightMaxCm: heightCm.optional().nullable(),
      maritalStatuses: z.array(enumOf(O.MARITAL_STATUSES)).max(10).default([]),
      religions: z.array(enumOf(O.RELIGIONS)).max(20).default([]),
      communities: z.array(str(60).min(1)).max(20).default([]),
      motherTongues: z.array(enumOf(O.MOTHER_TONGUES)).max(20).default([]),
      educationLevels: z.array(enumOf(O.EDUCATION_LEVELS)).max(10).default([]),
      occupationSectors: z.array(enumOf(O.OCCUPATION_SECTORS)).max(20).default([]),
      countries: z.array(str(60).min(1)).max(20).default([]),
      states: z.array(str(60).min(1)).max(30).default([]),
      cities: z.array(str(60).min(1)).max(30).default([]),
      diets: z.array(enumOf(O.DIET)).max(6).default([]),
      physicalStatuses: z.array(enumOf(O.PHYSICAL_STATUSES)).max(2).default([]),
      smoking: z.array(enumOf(O.HABIT_OPTIONS)).max(3).default([]),
      drinking: z.array(enumOf(O.HABIT_OPTIONS)).max(3).default([]),
      minMonthlyIncome: z
        .enum(O.MONTHLY_INCOME_RANGES.filter((r) => r !== 'prefer_not_to_say'))
        .nullable()
        .optional()
        .transform((v) => v || null),
      mandatory: z.array(enumOf(O.PREFERENCE_CRITERIA)).max(O.PREFERENCE_CRITERIA.length).default([]),
      otherPreferences: optStr(1000),
    })
    .refine((p) => p.ageMin <= p.ageMax, { message: 'Minimum age must not exceed maximum', path: ['ageMax'] })
    .refine((p) => !p.heightMinCm || !p.heightMaxCm || p.heightMinCm <= p.heightMaxCm, {
      message: 'Minimum height must not exceed maximum',
      path: ['heightMaxCm'],
    }),
  visibility: z
    .object({ hiddenFromDiscovery: z.boolean().optional(), showInPublicShowcase: z.boolean().optional(), contactVisibility: z.enum(['connections', 'members']).optional() })
    .refine((v) => v.hiddenFromDiscovery !== undefined || v.showInPublicShowcase !== undefined || v.contactVisibility !== undefined, 'Nothing to change'),
  codeParam: z.object({ code: z.string().trim().toUpperCase().regex(/^KN\d{3,}$/, 'Invalid profile id') }),
};

const objectIdParam = z.object({ id: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id') });

const photo = {
  idParam: objectIdParam,
  upload: z.object({ visibility: z.enum(O.PHOTO_VISIBILITY).default('members') }),
  update: z.object({ visibility: z.enum(O.PHOTO_VISIBILITY).optional(), isPrimary: z.literal(true).optional() }),
  reorder: z.object({ ids: z.array(z.string().regex(/^[a-f\d]{24}$/i)).min(1).max(20) }),
};

const csv = (list) =>
  z
    .string()
    .optional()
    .transform((v) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean) : undefined))
    .pipe(z.array(list ? z.enum(list) : z.string().max(60)).max(20).optional());

const bool = z.enum(['true', 'false']).optional().transform((v) => (v === undefined ? undefined : v === 'true'));

const discovery = {
  search: z
    .object({
      ageMin: z.coerce.number().int().min(18).max(80).optional(),
      ageMax: z.coerce.number().int().min(18).max(80).optional(),
      heightMin: heightCm.optional(),
      heightMax: heightCm.optional(),
      religion: csv(O.RELIGIONS),
      community: csv(),
      motherTongue: csv(O.MOTHER_TONGUES),
      maritalStatus: csv(O.MARITAL_STATUSES),
      education: csv(O.EDUCATION_LEVELS),
      occupation: csv(O.OCCUPATION_SECTORS),
      diet: csv(O.DIET),
      physicalStatus: csv(O.PHYSICAL_STATUSES),
      smoking: csv(O.HABIT_OPTIONS),
      drinking: csv(O.HABIT_OPTIONS),
      minIncome: z.enum(O.MONTHLY_INCOME_RANGES.filter((r) => r !== 'prefer_not_to_say')).optional(),
      mustHaves: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
      country: csv(),
      state: csv(),
      city: csv(),
      verifiedOnly: bool,
      withPhoto: bool,
      withHoroscope: bool,
      nearMe: bool,
      // Advanced search
      name: z.string().trim().max(60).optional().transform((v) => v || undefined),
      profileId: z
        .string()
        .trim()
        .optional()
        .transform((v) => v || undefined)
        .pipe(z.string().regex(/^kn[0-9a-z]{3,}$/i, 'Profile IDs look like KN001').optional()),
      nakshatra: csv(O.NAKSHATRAS),
      rasi: csv(O.RASIS),
      dosham: csv(O.DOSHAMS),
      sort: z.enum(['match', 'recent', 'active']).default('match'),
      page: z.coerce.number().int().min(1).max(500).default(1),
      limit: z.coerce.number().int().min(1).max(50).default(20),
    })
    .refine((q) => q.ageMin == null || q.ageMax == null || q.ageMin <= q.ageMax, { message: 'Invalid age range', path: ['ageMax'] }),
};

const { ROLE_KEYS } = require('../constants/permissions');
const { USER_STATUSES } = require('../models/User');

// Admin passwords: length is the requirement (owner's choice, 2026-12).
const adminPassword = z.string().min(12, 'Admin passwords need at least 12 characters').max(128);
const reason = z.string().trim().min(5, 'Please give a reason (at least 5 characters)').max(1000);

const notification = {
  pushSubscribe: z.object({
    endpoint: z.string().url().max(1000).refine((u) => u.startsWith('https://'), 'Push endpoints must be https'),
    keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(8).max(100) }),
  }),
  pushUnsubscribe: z.object({ endpoint: z.string().url().max(1000) }),
  read: z
    .object({
      type: z.enum(['shortlisted', 'interest_received', 'interest_accepted']).optional(),
      id: z.string().regex(/^[a-f0-9]{24}$/).optional(),
    })
    .default({}),
};

const admin = {
  login: z.object({ email: z.string().trim().toLowerCase().email('Enter a valid email'), password: z.string().min(1).max(128) }),
  changePassword: z.object({ currentPassword: z.string().min(1).max(128), newPassword: adminPassword }),
  listUsers: z.object({
    q: z.string().trim().max(100).optional(),
    status: z.enum(USER_STATUSES).optional(),
    gender: z.enum(O.GENDERS).optional(),
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').optional(),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').optional(),
    verification: z.enum([...O.VERIFICATION_STAGES, 'review_needed', 'requested']).optional(),
    page: z.coerce.number().int().min(1).max(10000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
  }),
  verify: z.object({
    started: z.boolean().default(true),
    checks: z.object({ contact: z.boolean().default(false), photo: z.boolean().default(false), details: z.boolean().default(false), consent: z.boolean().default(false) }),
    note: z.string().trim().max(1000).optional(),
  }),
  moderate: z
    .object({
      action: z.enum(['warn', 'restrict', 'suspend', 'ban', 'restore']),
      reason,
      durationDays: z.coerce.number().int().min(1).max(365).optional(),
      reportId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
    })
    .refine((b) => b.action === 'suspend' || b.durationDays === undefined, { message: 'Duration only applies to suspensions', path: ['durationDays'] }),
  deleteUser: z.object({ reason }),
  // Assisted registration: same details as self-registration; password optional (generated if empty).
  createMember: registerFields
    .omit({ password: true, acceptTerms: true })
    .extend({
      password: password.optional().or(z.literal('').transform(() => undefined)),
    })
    .superRefine(marriageAge),
  // Staff corrections. Contact changes are NOT marked verified (nothing was checked).
  editUser: z.object({
    reason,
    fullName: str(80).min(2).optional(),
    displayName: str(60).min(2).optional(),
    email: z.union([z.literal(''), z.string().trim().toLowerCase().email('Enter a valid email')]).optional(),
    mobile: mobile.optional(),
    city: optStr(60),
    state: optStr(60),
    community: optStr(60),
  }),
  resetUserPassword: z.object({
    reason,
    // optional: admin types a password; otherwise one is generated. Same rules as member passwords.
    password: password.optional().or(z.literal('').transform(() => undefined)),
  }),
  createAdmin: z.object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().toLowerCase().email('Enter a valid email'),
    role: z.enum(ROLE_KEYS),
    password: adminPassword,
  }),
  updateAdmin: z.object({ role: z.enum(ROLE_KEYS).optional(), status: z.enum(['active', 'disabled']).optional() }).refine((b) => b.role || b.status, 'Nothing to change'),
  listAudit: z.object({
    action: z.string().trim().max(60).optional(),
    targetId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
    actor: z.string().regex(/^[a-f\d]{24}$/i).optional(),
    page: z.coerce.number().int().min(1).max(10000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  }),
};

const { REPORT_CATEGORIES, REPORT_STATUSES, REPORT_CONTEXTS } = require('../models/UserReport');

const report = {
  create: z.object({
    profileCode: z.string().trim().toUpperCase().regex(/^KN\d{3,}$/, 'Invalid profile id'),
    category: z.enum(REPORT_CATEGORIES, { errorMap: () => ({ message: 'Choose a reason' }) }),
    context: z.enum(REPORT_CONTEXTS).default('profile'),
    photoId: z.string().regex(/^[a-f\d]{24}$/i).optional().or(z.literal('').transform(() => undefined)),
    description: optStr(2000),
  }),
  adminList: z.object({
    status: z.enum(REPORT_STATUSES).optional(),
    category: z.enum(REPORT_CATEGORIES).optional(),
    open: z.enum(['true', 'false']).optional().transform((v) => v === 'true'),
    page: z.coerce.number().int().min(1).max(10000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
  }),
  adminStatus: z.object({ status: z.enum(REPORT_STATUSES), note: optStr(2000), resolution: optStr(1000) }),
  adminNote: z.object({ note: z.string().trim().min(2).max(2000) }),
  hidePhoto: z.object({ hidden: z.boolean(), reason: z.string().trim().min(5).max(1000) }),
};

const interest = {
  send: z.object({ message: optStr(300) }),
  respond: z.object({ action: z.enum(['accept', 'decline']) }),
  list: z.object({ box: z.enum(['received', 'sent', 'connections']).default('received') }),
};

module.exports = { auth, profile, photo, discovery, admin, report, interest, notification, objectIdParam };
