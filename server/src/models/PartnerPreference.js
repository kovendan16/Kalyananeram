const { Schema, model } = require('mongoose');
const O = require('../constants/options');

// Empty arrays mean "no preference" for that criterion.
const prefSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    ageMin: { type: Number, min: O.AGE_RANGE.min, max: O.AGE_RANGE.max, required: true },
    ageMax: { type: Number, min: O.AGE_RANGE.min, max: O.AGE_RANGE.max, required: true },
    heightMinCm: { type: Number, min: O.HEIGHT_RANGE_CM.min, max: O.HEIGHT_RANGE_CM.max },
    heightMaxCm: { type: Number, min: O.HEIGHT_RANGE_CM.min, max: O.HEIGHT_RANGE_CM.max },
    maritalStatuses: [{ type: String, enum: O.MARITAL_STATUSES }],
    religions: [{ type: String, enum: O.RELIGIONS }],
    communities: [{ type: String, trim: true, maxlength: 60 }],
    motherTongues: [{ type: String, enum: O.MOTHER_TONGUES }],
    educationLevels: [{ type: String, enum: O.EDUCATION_LEVELS }],
    occupationSectors: [{ type: String, enum: O.OCCUPATION_SECTORS }],
    countries: [{ type: String, trim: true, maxlength: 60 }],
    states: [{ type: String, trim: true, maxlength: 60 }],
    cities: [{ type: String, trim: true, maxlength: 60 }],
    diets: [{ type: String, enum: O.DIET }],
    physicalStatuses: [{ type: String, enum: O.PHYSICAL_STATUSES }],
    smoking: [{ type: String, enum: O.HABIT_OPTIONS }],
    drinking: [{ type: String, enum: O.HABIT_OPTIONS }],
    minMonthlyIncome: { type: String, enum: O.MONTHLY_INCOME_RANGES.filter((r) => r !== 'prefer_not_to_say') }, // empty = any
    // Criteria marked "must have": candidates failing any of these are excluded, not just ranked lower.
    mandatory: [{ type: String, enum: O.PREFERENCE_CRITERIA }],
    otherPreferences: { type: String, trim: true, maxlength: 1000 },
  },
  { timestamps: true }
);

module.exports = model('PartnerPreference', prefSchema);
