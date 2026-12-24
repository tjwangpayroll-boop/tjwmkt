export type UserRole = 'Admin' | 'Editor' | 'Viewer';
export type UserStatus = 'pending' | 'approved' | 'suspended';

export const ALL_USER_ROLES: UserRole[] = ['Admin', 'Editor', 'Viewer'];

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  mfaEnabled: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export type AuditAction =
  | 'LOGIN'
  | 'LOGOUT'
  | 'AUTO_LOGOUT'
  | 'REGISTER'
  | 'USER_APPROVED'
  | 'ROLE_CHANGED'
  | 'POST_CREATED'
  | 'POST_UPDATED'
  | 'POST_DELETED'
  | 'CSV_IMPORTED'
  | 'BLUEPRINT_UPDATED'
  | 'SETTINGS_UPDATED';

export const ALL_AUDIT_ACTIONS: AuditAction[] = [
  'LOGIN',
  'LOGOUT',
  'AUTO_LOGOUT',
  'REGISTER',
  'USER_APPROVED',
  'ROLE_CHANGED',
  'POST_CREATED',
  'POST_UPDATED',
  'POST_DELETED',
  'CSV_IMPORTED',
  'BLUEPRINT_UPDATED',
  'SETTINGS_UPDATED',
];

export interface AuditLogEntry {
  id: string;
  timestamp: string; // YYYY-MM-DD HH:mm:ss (Malaysia Time UTC+8)
  userEmail: string;
  role: UserRole | 'Pending';
  action: AuditAction;
  module: string;
  details: string;
}

export interface RolePermissions {
  canEditContent: boolean;
  canImportCsv: boolean;
  canManageUsers: boolean;
  canViewAuditTrail: boolean;
  canManageWorkspaceSettings: boolean;
  canWipeOrResetData: boolean;
}

export function getRolePermissions(role: UserRole): RolePermissions {
  switch (role) {
    case 'Admin':
      return {
        canEditContent: true,
        canImportCsv: true,
        canManageUsers: true,
        canViewAuditTrail: true,
        canManageWorkspaceSettings: true,
        canWipeOrResetData: true,
      };
    case 'Editor':
      return {
        canEditContent: true,
        canImportCsv: true,
        canManageUsers: false,
        canViewAuditTrail: false,
        canManageWorkspaceSettings: false,
        canWipeOrResetData: false,
      };
    case 'Viewer':
    default:
      return {
        canEditContent: false,
        canImportCsv: false,
        canManageUsers: false,
        canViewAuditTrail: false,
        canManageWorkspaceSettings: false,
        canWipeOrResetData: false,
      };
  }
}

/**
 * Validates external URLs before placing them in href attributes
 * so javascript: or data: links are never rendered.
 */
export function safeExternalUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}
