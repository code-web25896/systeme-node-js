-- E-mail is optional for in-person academy registrations.
ALTER TABLE `Candidate` MODIFY `email` VARCHAR(191) NULL;
ALTER TABLE `Candidate` ADD COLUMN `address` VARCHAR(191) NULL;
