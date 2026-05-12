import type { ReactNode } from 'react';
import { useAuth } from '../hooks/useAuth';
import type { RoleName } from '../schemas';
 
interface RoleGateProps {
  // Roles allowed to see the children. User needs at least ONE matching role.
  roles: readonly RoleName[];
  // Rendered when the user lacks all required roles. Defaults to nothing.
  fallback?: ReactNode;
  children: ReactNode;
}
 
// Pure component-level RBAC gate. Doesn't redirect — that's the loader's job.
// Use this to hide buttons / nav links / sections from users without the role.
export const RoleGate = ({ roles, fallback = null, children }: RoleGateProps): ReactNode => {
  const { user } = useAuth();
 
  if (user === null) {
    return fallback;
  }
  const allowed = user.roles.some((r) => roles.includes(r));
  return allowed ? children : fallback;
};