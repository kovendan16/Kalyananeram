const { Schema, model } = require('mongoose');
const O = require('../constants/options');
const { nextSequence, formatProfileCode } = require('./Counter');

const profileSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    profileCode: { type: String, unique: true }, // public ID: KN001, KN002 … (assigned on first save)

    // Copied from the account at creation and locked (changes go through support) to deter age/gender fraud.
    gender: { type: String, enum: O.GENDERS, required: true },
    dob: { type: Date, required: true },
    profileCreatedBy: { type: String, enum: O.PROFILE_CREATED_BY },

    // Personal
    displayName: { type: String, trim: true, maxlength: 60 },
    heightCm: { type: Number, min: O.HEIGHT_RANGE_CM.min, max: O.HEIGHT_RANGE_CM.max },
    maritalStatus: { type: String, enum: O.MARITAL_STATUSES },
    hasChildren: { type: Boolean },
    motherTongue: { type: String, enum: O.MOTHER_TONGUES },
    religion: { type: String, enum: O.RELIGIONS },
    community: { type: String, trim: true, maxlength: 60 },
    communityKey: { type: String, index: true }, // lowercase for exact filtering
    subCommunity: { type: String, trim: true, maxlength: 60 },
    diet: { type: String, enum: O.DIET },
    physicalStatus: { type: String, enum: O.PHYSICAL_STATUSES, default: 'normal' },
    disabilityDetails: { type: String, trim: true, maxlength: 300 }, // optional, shown only if the member writes it
    birthPlace: { type: String, trim: true, maxlength: 100 },

    // Horoscope (jathagam) - optional. chart maps each body to a house 1-12 (1 = Mesham … 12 = Meenam).
    horoscope: {
      timeOfBirth: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
      rasi: { type: String, enum: O.RASIS },
      nakshatra: { type: String, enum: O.NAKSHATRAS },
      lagnam: { type: String, enum: O.RASIS },
      dosham: { type: String, enum: O.DOSHAMS },
      chart: { type: Map, of: { type: Number, min: 1, max: 12 } },
      visibility: { type: String, enum: O.HOROSCOPE_VISIBILITY, default: 'members' },
      document: {
        driver: String,
        key: String,
        kind: { type: String, enum: ['image', 'pdf'] },
        uploadedAt: Date,
      },
    },
    smoking: { type: String, enum: O.HABIT_OPTIONS },
    drinking: { type: String, enum: O.HABIT_OPTIONS },
    educationLevel: { type: String, enum: O.EDUCATION_LEVELS },
    educationDetail: { type: String, trim: true, maxlength: 120 },
    occupationSector: { type: String, enum: O.OCCUPATION_SECTORS },
    occupation: { type: String, trim: true, maxlength: 80 },
    monthlyIncome: { type: String, enum: O.MONTHLY_INCOME_RANGES, default: 'prefer_not_to_say' },
    city: { type: String, trim: true, maxlength: 60 },
    cityKey: { type: String, index: true },
    state: { type: String, trim: true, maxlength: 60 },
    country: { type: String, trim: true, maxlength: 60 },
    about: { type: String, trim: true, maxlength: 1500 },

    // Family
    family: {
      fatherName: { type: String, trim: true, maxlength: 80 },
      motherName: { type: String, trim: true, maxlength: 80 },
      hasSiblings: { type: Boolean },
      siblings: {
        type: [
          new Schema(
            {
              relation: { type: String, enum: O.SIBLING_RELATIONS, required: true },
              name: { type: String, trim: true, maxlength: 60 },
              age: { type: Number, min: 0, max: 99 },
              status: { type: String, enum: O.SIBLING_STATUSES },
            },
            { _id: false }
          ),
        ],
        default: undefined,
      },
      fatherOccupation: { type: String, trim: true, maxlength: 80 },
      motherOccupation: { type: String, trim: true, maxlength: 80 },
      brothers: { type: Number, min: 0, max: 15 },
      brothersMarried: { type: Number, min: 0, max: 15 },
      sisters: { type: Number, min: 0, max: 15 },
      sistersMarried: { type: Number, min: 0, max: 15 },
      familyType: { type: String, enum: O.FAMILY_TYPES },
      familyStatus: { type: String, enum: O.FAMILY_STATUSES },
      familyLocation: { type: String, trim: true, maxlength: 100 },
      aboutFamily: { type: String, trim: true, maxlength: 1000 },
    },

    // Wizard state
    completedSteps: { type: [String], default: [] }, // personal | family | preferences | photos
    isPublished: { type: Boolean, default: false, index: true },
    completeness: { type: Number, default: 0 },

    // Discovery state (denormalised for fast queries)
    accountActive: { type: Boolean, default: true, index: true }, // mirrors User.status === 'active'
    hiddenFromDiscovery: { type: Boolean, default: false },
    // Who sees the mobile number: 'connections' = only after an interest is accepted (default); 'members' = anyone who can view the profile
    contactVisibility: { type: String, enum: ['connections', 'members'], default: 'connections' },
    // Home-page "Recently joined" card (first name + initial, age, city, occupation, default picture only).
    // On by default; members can switch it off in Settings.
    showInPublicShowcase: { type: Boolean, default: true },
    hasPhoto: { type: Boolean, default: false },
    lastActiveAt: { type: Date, default: Date.now },

    // Manual verification by the Kalyana Neram team (admins only). Stage is public; checks/notes are admin-only.
    verification: {
      stage: { type: String, enum: O.VERIFICATION_STAGES, default: 'none', index: true },
      checks: {
        contact: { type: Boolean, default: false }, // mobile number reached and belongs to the member/family
        photo: { type: Boolean, default: false }, // photos are genuine and show the bride/groom
        details: { type: Boolean, default: false }, // personal & family details confirmed
        consent: { type: Boolean, default: false }, // the bride/groom personally confirmed they want to marry
      },
      note: { type: String, trim: true, maxlength: 1000 },
      reviewNeeded: { type: Boolean, default: false }, // member edited details/photos after verification
      // Member's request: when a parent/relative manages the profile, the team calls the bride/groom directly for consent.
      request: {
        requestedAt: Date,
        managedBy: { type: String, enum: ['self', 'parent', 'sibling', 'relative', 'friend'] },
        candidateMobile: String, // bride/groom's own number - shown only to admins with contact access
        bestTime: { type: String, trim: true, maxlength: 60 },
        message: { type: String, trim: true, maxlength: 500 },
      },
      updatedBy: { type: Schema.Types.ObjectId, ref: 'Admin' },
      updatedAt: Date,
      history: {
        type: [
          new Schema(
            {
              stage: String,
              checks: { contact: Boolean, photo: Boolean, details: Boolean, consent: Boolean },
              note: String,
              by: { type: Schema.Types.ObjectId, ref: 'Admin' },
              at: { type: Date, default: Date.now },
            },
            { _id: false }
          ),
        ],
        default: [],
      },
    },

    // Public trust badges. Each is set ONLY by the module that performed that specific check.
    badges: {
      email: { type: Boolean, default: false },
      mobile: { type: Boolean, default: false },
      identity: { type: Boolean, default: false }, // Phase 2: authorised KYC provider result
      selfie: { type: Boolean, default: false }, // Phase 2: provider liveness result
    },
  },
  { timestamps: true }
);

profileSchema.index({ isPublished: 1, accountActive: 1, hiddenFromDiscovery: 1, gender: 1, dob: 1 });
profileSchema.index({ createdAt: -1 });
profileSchema.index({ lastActiveAt: -1 });

profileSchema.pre('validate', async function assignProfileCode() {
  if (this.isNew && !this.profileCode) this.profileCode = formatProfileCode(await nextSequence('profileCode'));
});

profileSchema.pre('save', function normaliseKeys(next) {
  this.communityKey = this.community ? this.community.toLowerCase() : undefined;
  this.cityKey = this.city ? this.city.toLowerCase() : undefined;
  next();
});

module.exports = model('MatrimonialProfile', profileSchema);
