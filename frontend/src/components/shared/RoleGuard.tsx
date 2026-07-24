"use client";

import { useAuth } from "@/context/AuthContext";
import type { UserRole, PermissionKey } from "@/lib/constants";

interface RoleGuardProps {
  roles: UserRole[];
  /** Нэмэлт эрхийн флаг — SuperAdmin үргэлж нэвтэрнэ, бусад нь флагтай байх ёстой */
  permission?: PermissionKey;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

export function RoleGuard({
  roles,
  permission,
  children,
  fallback = null,
}: RoleGuardProps) {
  const { role, user, isSuperAdmin, isLoading } = useAuth();

  if (isLoading) return null;
  if (!role || !roles.includes(role)) return <>{fallback}</>;
  if (permission && !isSuperAdmin && !user?.[permission]) return <>{fallback}</>;

  return <>{children}</>;
}
