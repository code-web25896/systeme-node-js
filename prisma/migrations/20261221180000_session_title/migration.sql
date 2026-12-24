ALTER TABLE `EmploymentSession` ADD COLUMN `title` VARCHAR(191) NOT NULL DEFAULT 'Séance';

UPDATE `EmploymentSession` AS s
JOIN `Course` AS c ON c.`id` = s.`courseId`
SET s.`title` = c.`title`;
