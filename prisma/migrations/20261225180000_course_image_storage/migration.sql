CREATE TABLE `CourseImage` (
    `courseId` VARCHAR(191) NOT NULL,
    `mimeType` VARCHAR(80) NOT NULL,
    `data` LONGBLOB NOT NULL,
    `sizeBytes` INTEGER NOT NULL,
    `updatedAt` DATETIME(3) NOT NULL,
    PRIMARY KEY (`courseId`),
    CONSTRAINT `CourseImage_courseId_fkey` FOREIGN KEY (`courseId`) REFERENCES `Course` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
