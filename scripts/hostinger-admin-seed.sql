-- Exécuter une fois dans phpMyAdmin, sur la base de l’application.
-- Admin AIB: le mot de passe en clair est fourni séparément; seul son hash est stocké ici.
START TRANSACTION;

INSERT INTO `Role` (`id`, `key`, `name`, `description`)
VALUES (UUID(), 'SUPER_ADMIN', 'SUPER ADMIN', 'Administrateur principal AIB')
ON DUPLICATE KEY UPDATE `name` = 'SUPER ADMIN';

INSERT INTO `Permission` (`id`, `key`) VALUES
(UUID(), 'dashboard:read'),
(UUID(), 'candidates:read'),
(UUID(), 'candidates:write'),
(UUID(), 'students:read'),
(UUID(), 'students:write'),
(UUID(), 'trainers:read'),
(UUID(), 'trainers:write'),
(UUID(), 'courses:read'),
(UUID(), 'courses:write'),
(UUID(), 'events:read'),
(UUID(), 'events:write'),
(UUID(), 'finance:read'),
(UUID(), 'finance:write'),
(UUID(), 'certificates:read'),
(UUID(), 'certificates:write'),
(UUID(), 'crm:read'),
(UUID(), 'crm:write'),
(UUID(), 'documents:read'),
(UUID(), 'documents:write'),
(UUID(), 'reports:read'),
(UUID(), 'settings:write'),
(UUID(), 'users:manage'),
(UUID(), 'jobs:read'),
(UUID(), 'jobs:write'),
(UUID(), 'own:read'),
(UUID(), 'partner:manage'),
(UUID(), 'enrollments:manage'),
(UUID(), 'schedules:read'),
(UUID(), 'schedules:manage'),
(UUID(), 'candidate:own:read')
ON DUPLICATE KEY UPDATE `key` = VALUES(`key`);

INSERT INTO `Role` (`id`, `key`, `name`, `description`) VALUES
(UUID(), 'TRAINER', 'TRAINER', 'Formatrice'),
(UUID(), 'STUDENT', 'STUDENT', 'Candidate')
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`);

INSERT INTO `RolePermission` (`roleId`, `permissionId`)
SELECT r.`id`, p.`id`
FROM `Role` r CROSS JOIN `Permission` p
WHERE r.`key` = 'SUPER_ADMIN'
ON DUPLICATE KEY UPDATE `roleId` = VALUES(`roleId`);

INSERT INTO `RolePermission` (`roleId`, `permissionId`)
SELECT r.`id`, p.`id`
FROM `Role` r CROSS JOIN `Permission` p
WHERE r.`key` = 'TRAINER'
  AND p.`key` IN ('courses:read', 'events:read', 'students:read', 'own:read', 'schedules:read')
ON DUPLICATE KEY UPDATE `roleId` = VALUES(`roleId`);

INSERT INTO `RolePermission` (`roleId`, `permissionId`)
SELECT r.`id`, p.`id`
FROM `Role` r CROSS JOIN `Permission` p
WHERE r.`key` = 'STUDENT'
  AND p.`key` IN ('own:read', 'candidate:own:read')
ON DUPLICATE KEY UPDATE `roleId` = VALUES(`roleId`);

INSERT INTO `User`
(`id`, `email`, `name`, `emailVerified`, `image`, `passwordHash`, `firstName`, `lastName`, `phone`, `locale`, `active`, `createdAt`, `updatedAt`)
VALUES
(UUID(), 'admin@aib-management.com', 'Hanen AIB', NULL, NULL, '$2b$12$qj8f6FqlZRf9Z3q.uKkRm./DJaj7HixNkmK1VoGjV4470KILTz3Tq', 'Hanen', 'AIB', NULL, 'fr', TRUE, NOW(3), NOW(3))
ON DUPLICATE KEY UPDATE
`name` = 'Hanen AIB',
`passwordHash` = '$2b$12$qj8f6FqlZRf9Z3q.uKkRm./DJaj7HixNkmK1VoGjV4470KILTz3Tq',
`firstName` = 'Hanen',
`lastName` = 'AIB',
`active` = TRUE,
`updatedAt` = NOW(3);

INSERT INTO `UserRole` (`userId`, `roleId`)
SELECT u.`id`, r.`id`
FROM `User` u CROSS JOIN `Role` r
WHERE u.`email` = 'admin@aib-management.com' AND r.`key` = 'SUPER_ADMIN'
ON DUPLICATE KEY UPDATE `roleId` = VALUES(`roleId`);

COMMIT;
