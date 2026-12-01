-- Create editable, year-based government holiday calendars.
CREATE TABLE `holiday_calendar_year` (
  `id` VARCHAR(55) NOT NULL,
  `year` INTEGER NOT NULL,
  `status` ENUM('awaiting_official', 'draft', 'official') NOT NULL DEFAULT 'awaiting_official',
  `source_document_name` VARCHAR(255) NULL,
  `source_document_url` TEXT NULL,
  `issued_at` DATETIME(3) NULL,
  `verified_at` DATETIME(3) NULL,
  `verified_by` VARCHAR(55) NULL,
  `notes` TEXT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `holiday_calendar_year_year_key`(`year`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `holiday_calendar_event` (
  `id` VARCHAR(55) NOT NULL,
  `calendar_id` VARCHAR(55) NOT NULL,
  `date` DATE NOT NULL,
  `name` VARCHAR(255) NOT NULL,
  `category` ENUM('national_holiday', 'collective_leave') NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `holiday_calendar_event_calendar_id_date_idx`(`calendar_id`, `date`),
  PRIMARY KEY (`id`),
  CONSTRAINT `holiday_calendar_event_calendar_id_fkey`
    FOREIGN KEY (`calendar_id`) REFERENCES `holiday_calendar_year`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Import the existing officially cross-checked static calendar into the database.
INSERT INTO `holiday_calendar_year`
  (`id`, `year`, `status`, `source_document_name`, `source_document_url`, `issued_at`, `verified_at`, `notes`, `created_at`, `updated_at`)
VALUES
  (UUID(), 2026, 'official',
   'SKB 3 Menteri Nomor 1497 Tahun 2025, Nomor 2 Tahun 2025, dan Nomor 5 Tahun 2025',
   'https://www.setneg.go.id/baca/index/inilah_skb_3_menteri_libur_nasional_dan_cuti_bersama_2026',
   '2025-09-19 00:00:00.000', '2026-12-01 00:00:00.000',
   'Imported from the previously reviewed official calendar dataset.',
   NOW(3), NOW(3)),
  (UUID(), 2027, 'official',
   'SKB 3 Menteri Nomor 1205 Tahun 2026, Nomor 3 Tahun 2026, dan Nomor 2 Tahun 2026',
   'https://jdih.kemnaker.go.id/peraturan/detail/3089/keputusan-menteri-ketenagakerjaan-nomor-3-tahun-2026',
   '2026-09-15 00:00:00.000', '2026-12-01 00:00:00.000',
   'Imported from the previously reviewed official calendar dataset.',
   NOW(3), NOW(3));

INSERT INTO `holiday_calendar_event`
  (`id`, `calendar_id`, `date`, `name`, `category`, `created_at`, `updated_at`)
SELECT UUID(), calendar.`id`, STR_TO_DATE(seed.`event_date`, '%Y-%m-%d'),
       seed.`name`, seed.`category`, NOW(3), NOW(3)
FROM `holiday_calendar_year` calendar
INNER JOIN (
  SELECT 2026 AS `year`, '2026-01-01' AS `event_date`, 'Tahun Baru 2026 Masehi' AS `name`, 'national_holiday' AS `category'
  UNION ALL SELECT 2026, '2026-01-16', 'Isra Mikraj Nabi Muhammad S.A.W.', 'national_holiday'
  UNION ALL SELECT 2026, '2026-02-17', 'Tahun Baru Imlek 2577 Kongzili', 'national_holiday'
  UNION ALL SELECT 2026, '2026-03-19', 'Hari Suci Nyepi (Tahun Baru Saka 1948)', 'national_holiday'
  UNION ALL SELECT 2026, '2026-03-21', 'Idul Fitri 1447 Hijriah', 'national_holiday'
  UNION ALL SELECT 2026, '2026-03-22', 'Idul Fitri 1447 Hijriah', 'national_holiday'
  UNION ALL SELECT 2026, '2026-04-03', 'Wafat Yesus Kristus', 'national_holiday'
  UNION ALL SELECT 2026, '2026-04-05', 'Kebangkitan Yesus Kristus (Paskah)', 'national_holiday'
  UNION ALL SELECT 2026, '2026-05-01', 'Hari Buruh Internasional', 'national_holiday'
  UNION ALL SELECT 2026, '2026-05-14', 'Kenaikan Yesus Kristus', 'national_holiday'
  UNION ALL SELECT 2026, '2026-05-27', 'Idul Adha 1447 Hijriah', 'national_holiday'
  UNION ALL SELECT 2026, '2026-05-31', 'Hari Raya Waisak 2570 BE', 'national_holiday'
  UNION ALL SELECT 2026, '2026-06-01', 'Hari Lahir Pancasila', 'national_holiday'
  UNION ALL SELECT 2026, '2026-06-16', '1 Muharam Tahun Baru Islam 1448 Hijriah', 'national_holiday'
  UNION ALL SELECT 2026, '2026-08-17', 'Proklamasi Kemerdekaan', 'national_holiday'
  UNION ALL SELECT 2026, '2026-08-25', 'Maulid Nabi Muhammad S.A.W.', 'national_holiday'
  UNION ALL SELECT 2026, '2026-12-25', 'Kelahiran Yesus Kristus (Natal)', 'national_holiday'
  UNION ALL SELECT 2026, '2026-02-16', 'Cuti Bersama Tahun Baru Imlek', 'collective_leave'
  UNION ALL SELECT 2026, '2026-03-18', 'Cuti Bersama Hari Suci Nyepi', 'collective_leave'
  UNION ALL SELECT 2026, '2026-03-20', 'Cuti Bersama Idulfitri 1447 Hijriah', 'collective_leave'
  UNION ALL SELECT 2026, '2026-03-23', 'Cuti Bersama Idulfitri 1447 Hijriah', 'collective_leave'
  UNION ALL SELECT 2026, '2026-03-24', 'Cuti Bersama Idulfitri 1447 Hijriah', 'collective_leave'
  UNION ALL SELECT 2026, '2026-05-15', 'Cuti Bersama Kenaikan Yesus Kristus', 'collective_leave'
  UNION ALL SELECT 2026, '2026-05-28', 'Cuti Bersama Iduladha 1447 Hijriah', 'collective_leave'
  UNION ALL SELECT 2026, '2026-12-24', 'Cuti Bersama Kelahiran Yesus Kristus', 'collective_leave'
  UNION ALL SELECT 2027, '2027-01-01', 'Tahun Baru 2027 Masehi', 'national_holiday'
  UNION ALL SELECT 2027, '2027-01-05', 'Isra Mikraj Nabi Muhammad S.A.W. 1448 Hijriah', 'national_holiday'
  UNION ALL SELECT 2027, '2027-02-06', 'Tahun Baru Imlek 2578 Kongzili', 'national_holiday'
  UNION ALL SELECT 2027, '2027-03-08', 'Hari Suci Nyepi (Tahun Baru Saka 1949)', 'national_holiday'
  UNION ALL SELECT 2027, '2027-03-10', 'Idul Fitri 1448 Hijriah', 'national_holiday'
  UNION ALL SELECT 2027, '2027-03-11', 'Idul Fitri 1448 Hijriah', 'national_holiday'
  UNION ALL SELECT 2027, '2027-03-26', 'Wafat Yesus Kristus', 'national_holiday'
  UNION ALL SELECT 2027, '2027-03-28', 'Kebangkitan Yesus Kristus (Paskah)', 'national_holiday'
  UNION ALL SELECT 2027, '2027-05-01', 'Hari Buruh Internasional', 'national_holiday'
  UNION ALL SELECT 2027, '2027-05-06', 'Kenaikan Yesus Kristus', 'national_holiday'
  UNION ALL SELECT 2027, '2027-05-17', 'Idul Adha 1448 Hijriah', 'national_holiday'
  UNION ALL SELECT 2027, '2027-05-20', 'Hari Raya Waisak 2571 BE', 'national_holiday'
  UNION ALL SELECT 2027, '2027-06-01', 'Hari Lahir Pancasila', 'national_holiday'
  UNION ALL SELECT 2027, '2027-06-06', '1 Muharam Tahun Baru Islam 1449 Hijriah', 'national_holiday'
  UNION ALL SELECT 2027, '2027-08-15', 'Maulid Nabi Muhammad S.A.W.', 'national_holiday'
  UNION ALL SELECT 2027, '2027-08-17', 'Proklamasi Kemerdekaan', 'national_holiday'
  UNION ALL SELECT 2027, '2027-12-25', 'Kelahiran Yesus Kristus (Natal)', 'national_holiday'
  UNION ALL SELECT 2027, '2027-12-26', 'Isra Mikraj Nabi Muhammad S.A.W. 1449 Hijriah', 'national_holiday'
  UNION ALL SELECT 2027, '2027-02-05', 'Cuti Bersama Tahun Baru Imlek', 'collective_leave'
  UNION ALL SELECT 2027, '2027-03-09', 'Cuti Bersama Idulfitri 1448 Hijriah', 'collective_leave'
  UNION ALL SELECT 2027, '2027-03-12', 'Cuti Bersama Idulfitri 1448 Hijriah', 'collective_leave'
  UNION ALL SELECT 2027, '2027-03-15', 'Cuti Bersama Idulfitri 1448 Hijriah', 'collective_leave'
  UNION ALL SELECT 2027, '2027-03-25', 'Cuti Bersama Wafat Yesus Kristus', 'collective_leave'
  UNION ALL SELECT 2027, '2027-05-18', 'Cuti Bersama Iduladha 1448 Hijriah', 'collective_leave'
  UNION ALL SELECT 2027, '2027-05-19', 'Cuti Bersama Hari Raya Waisak 2571 BE', 'collective_leave'
  UNION ALL SELECT 2027, '2027-12-24', 'Cuti Bersama Kelahiran Yesus Kristus', 'collective_leave'
) seed ON seed.`year` = calendar.`year`;
