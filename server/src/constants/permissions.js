// Role-based access control for the admin console. Routes check permissions, never role names,
// so adjusting what a role can do is a one-line change here.

const PERMISSIONS = {
  DASHBOARD_VIEW: 'dashboard:view',
  USERS_VIEW: 'users:view',
  USERS_CONTACT_VIEW: 'users:contact:view', // see full email / mobile (otherwise masked)
  USERS_MODERATE: 'users:moderate', // warn, restrict, suspend, restore
  USERS_BAN: 'users:ban',
  USERS_DELETE: 'users:delete',
  USERS_RESET_PASSWORD: 'users:reset_password', // set a temporary password for a member
  USERS_CREATE: 'users:create', // create a member account on someone's behalf (assisted registration)
  USERS_EDIT: 'users:edit', // correct a member's name, contact details and location
  VERIFICATIONS_REVIEW: 'verifications:review', // manual 3-stage verification (and Phase 2 KYC later)
  REPORTS_MANAGE: 'reports:manage', // Phase 4
  ADMINS_MANAGE: 'admins:manage',
  AUDIT_VIEW: 'audit:view',
};

const P = PERMISSIONS;
const ALL = Object.values(PERMISSIONS);

const ROLES = {
  super_admin: { label: 'Super Admin', permissions: ALL },
  verification_manager: {
    label: 'Verification Manager',
    permissions: [P.DASHBOARD_VIEW, P.USERS_VIEW, P.USERS_CONTACT_VIEW, P.VERIFICATIONS_REVIEW], // contact view: they phone members to verify
  },
  moderator: {
    label: 'Moderator',
    permissions: [P.DASHBOARD_VIEW, P.USERS_VIEW, P.USERS_MODERATE, P.USERS_BAN, P.REPORTS_MANAGE],
  },
  support_agent: {
    label: 'Support Agent',
    permissions: [P.DASHBOARD_VIEW, P.USERS_VIEW, P.USERS_CONTACT_VIEW, P.USERS_RESET_PASSWORD, P.USERS_CREATE, P.USERS_EDIT],
  },
};

const ROLE_KEYS = Object.keys(ROLES);
const can = (role, permission) => Boolean(ROLES[role]?.permissions.includes(permission));

module.exports = { PERMISSIONS, ROLES, ROLE_KEYS, can };
