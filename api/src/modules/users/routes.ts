import { Router } from 'express';
import { asyncHandler } from '../../shared/middleware/async-handler.js';
import { validate } from '../../shared/middleware/validate.js';
import { requireAuth } from '../auth/middleware.js';
import * as controller from './controller.js';
import {
  changePasswordBodySchema,
  createStudentProfileBodySchema,
  createTeacherProfileBodySchema,
  createUserBodySchema,
  listUsersQuerySchema,
  roleBodySchema,
  roleParamsSchema,
  updateUserBodySchema,
  userIdParamsSchema,
} from './dtos/users.dto.js';
 
export const usersRouter = Router();
 
// All endpoints require authentication. Fine-grained role checks live in the
// service layer (admin-only, admin-or-self, etc.) where requester context is
// available end-to-end.
usersRouter.use(requireAuth);
 
// Collection
usersRouter.get('/', validate({ query: listUsersQuerySchema }), asyncHandler(controller.list));
usersRouter.post('/', validate({ body: createUserBodySchema }), asyncHandler(controller.create));
 
// Single resource
usersRouter.get(
  '/:id',
  validate({ params: userIdParamsSchema }),
  asyncHandler(controller.get),
);
usersRouter.patch(
  '/:id',
  validate({ params: userIdParamsSchema, body: updateUserBodySchema }),
  asyncHandler(controller.update),
);
usersRouter.delete(
  '/:id',
  validate({ params: userIdParamsSchema }),
  asyncHandler(controller.remove),
);
 
// Password
usersRouter.post(
  '/:id/change-password',
  validate({ params: userIdParamsSchema, body: changePasswordBodySchema }),
  asyncHandler(controller.changePassword),
);
 
// Role membership
usersRouter.post(
  '/:id/roles',
  validate({ params: userIdParamsSchema, body: roleBodySchema }),
  asyncHandler(controller.addRole),
);
usersRouter.delete(
  '/:id/roles/:roleName',
  validate({ params: roleParamsSchema }),
  asyncHandler(controller.removeRole),
);
 
// Profiles (1:1 with User; idempotent-by-conflict)
usersRouter.post(
  '/:id/student-profile',
  validate({ params: userIdParamsSchema, body: createStudentProfileBodySchema }),
  asyncHandler(controller.createStudentProfile),
);
usersRouter.post(
  '/:id/teacher-profile',
  validate({ params: userIdParamsSchema, body: createTeacherProfileBodySchema }),
  asyncHandler(controller.createTeacherProfile),
);
