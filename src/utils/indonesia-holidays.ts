export type IndonesiaHolidayCategory = 'national_holiday' | 'collective_leave'

export type IndonesiaHoliday = {
  id: string
  date: string
  name: string
  category: IndonesiaHolidayCategory
  year: number
  source: string
  sourceUrl: string
}

const SKB_2026 = 'SKB 3 Menteri Nomor 1497 Tahun 2025, Nomor 2 Tahun 2025, dan Nomor 5 Tahun 2025'
const SKB_2027 = 'SKB 3 Menteri Nomor 1205 Tahun 2026, Nomor 3 Tahun 2026, dan Nomor 2 Tahun 2026'

const SKB_SOURCE_URL: Record<number, string> = {
  2026: 'https://jdih.menpan.go.id/dokumen-hukum/keputusan-bersama-menteri-agama-menteri-ketenagakerjaan-dan-menteri-pendayagunaan-aparatur-negara-2045',
  2027: 'https://jdih.kemnaker.go.id/peraturan/detail/3089/keputusan-menteri-ketenagakerjaan-nomor-3-tahun-2026',
}

const createHoliday = (
  year: number,
  monthDay: string,
  name: string,
  category: IndonesiaHolidayCategory,
  source: string,
): IndonesiaHoliday => ({
  id: `${year}-${monthDay}-${category}`,
  date: `${year}-${monthDay}`,
  name,
  category,
  year,
  source,
  sourceUrl: SKB_SOURCE_URL[year],
})

/**
 * Official Indonesian national holidays and collective leave.
 *
 * 2026: SKB signed 19 September 2025.
 * 2027: SKB signed 15 September 2026.
 *
 * Collective leave is shown as a calendar event only. This dataset must not
 * be used to deduct an employee's annual-leave balance automatically.
 */
export const INDONESIA_HOLIDAYS: IndonesiaHoliday[] = [
  // 2026 national holidays
  createHoliday(2026, '01-01', 'Tahun Baru 2026 Masehi', 'national_holiday', SKB_2026),
  createHoliday(2026, '01-16', 'Isra Mikraj Nabi Muhammad S.A.W.', 'national_holiday', SKB_2026),
  createHoliday(2026, '02-17', 'Tahun Baru Imlek 2577 Kongzili', 'national_holiday', SKB_2026),
  createHoliday(2026, '03-19', 'Hari Suci Nyepi (Tahun Baru Saka 1948)', 'national_holiday', SKB_2026),
  createHoliday(2026, '03-21', 'Idul Fitri 1447 Hijriah', 'national_holiday', SKB_2026),
  createHoliday(2026, '03-22', 'Idul Fitri 1447 Hijriah', 'national_holiday', SKB_2026),
  createHoliday(2026, '04-03', 'Wafat Yesus Kristus', 'national_holiday', SKB_2026),
  createHoliday(2026, '04-05', 'Kebangkitan Yesus Kristus (Paskah)', 'national_holiday', SKB_2026),
  createHoliday(2026, '05-01', 'Hari Buruh Internasional', 'national_holiday', SKB_2026),
  createHoliday(2026, '05-14', 'Kenaikan Yesus Kristus', 'national_holiday', SKB_2026),
  createHoliday(2026, '05-27', 'Idul Adha 1447 Hijriah', 'national_holiday', SKB_2026),
  createHoliday(2026, '05-31', 'Hari Raya Waisak 2570 BE', 'national_holiday', SKB_2026),
  createHoliday(2026, '06-01', 'Hari Lahir Pancasila', 'national_holiday', SKB_2026),
  createHoliday(2026, '06-16', '1 Muharam Tahun Baru Islam 1448 Hijriah', 'national_holiday', SKB_2026),
  createHoliday(2026, '08-17', 'Proklamasi Kemerdekaan', 'national_holiday', SKB_2026),
  createHoliday(2026, '08-25', 'Maulid Nabi Muhammad S.A.W.', 'national_holiday', SKB_2026),
  createHoliday(2026, '12-25', 'Kelahiran Yesus Kristus (Natal)', 'national_holiday', SKB_2026),

  // 2026 collective leave
  createHoliday(2026, '02-16', 'Cuti Bersama Tahun Baru Imlek', 'collective_leave', SKB_2026),
  createHoliday(2026, '03-18', 'Cuti Bersama Hari Suci Nyepi', 'collective_leave', SKB_2026),
  createHoliday(2026, '03-20', 'Cuti Bersama Idulfitri 1447 Hijriah', 'collective_leave', SKB_2026),
  createHoliday(2026, '03-23', 'Cuti Bersama Idulfitri 1447 Hijriah', 'collective_leave', SKB_2026),
  createHoliday(2026, '03-24', 'Cuti Bersama Idulfitri 1447 Hijriah', 'collective_leave', SKB_2026),
  createHoliday(2026, '05-15', 'Cuti Bersama Kenaikan Yesus Kristus', 'collective_leave', SKB_2026),
  createHoliday(2026, '05-28', 'Cuti Bersama Iduladha 1447 Hijriah', 'collective_leave', SKB_2026),
  createHoliday(2026, '12-24', 'Cuti Bersama Kelahiran Yesus Kristus', 'collective_leave', SKB_2026),

  // 2027 national holidays
  createHoliday(2027, '01-01', 'Tahun Baru 2027 Masehi', 'national_holiday', SKB_2027),
  createHoliday(2027, '01-05', 'Isra Mikraj Nabi Muhammad S.A.W. 1448 Hijriah', 'national_holiday', SKB_2027),
  createHoliday(2027, '02-06', 'Tahun Baru Imlek 2578 Kongzili', 'national_holiday', SKB_2027),
  createHoliday(2027, '03-08', 'Hari Suci Nyepi (Tahun Baru Saka 1949)', 'national_holiday', SKB_2027),
  createHoliday(2027, '03-10', 'Idul Fitri 1448 Hijriah', 'national_holiday', SKB_2027),
  createHoliday(2027, '03-11', 'Idul Fitri 1448 Hijriah', 'national_holiday', SKB_2027),
  createHoliday(2027, '03-26', 'Wafat Yesus Kristus', 'national_holiday', SKB_2027),
  createHoliday(2027, '03-28', 'Kebangkitan Yesus Kristus (Paskah)', 'national_holiday', SKB_2027),
  createHoliday(2027, '05-01', 'Hari Buruh Internasional', 'national_holiday', SKB_2027),
  createHoliday(2027, '05-06', 'Kenaikan Yesus Kristus', 'national_holiday', SKB_2027),
  createHoliday(2027, '05-17', 'Idul Adha 1448 Hijriah', 'national_holiday', SKB_2027),
  createHoliday(2027, '05-20', 'Hari Raya Waisak 2571 BE', 'national_holiday', SKB_2027),
  createHoliday(2027, '06-01', 'Hari Lahir Pancasila', 'national_holiday', SKB_2027),
  createHoliday(2027, '06-06', '1 Muharam Tahun Baru Islam 1449 Hijriah', 'national_holiday', SKB_2027),
  createHoliday(2027, '08-15', 'Maulid Nabi Muhammad S.A.W.', 'national_holiday', SKB_2027),
  createHoliday(2027, '08-17', 'Proklamasi Kemerdekaan', 'national_holiday', SKB_2027),
  createHoliday(2027, '12-25', 'Kelahiran Yesus Kristus (Natal)', 'national_holiday', SKB_2027),
  createHoliday(2027, '12-26', 'Isra Mikraj Nabi Muhammad S.A.W. 1449 Hijriah', 'national_holiday', SKB_2027),

  // 2027 collective leave
  createHoliday(2027, '02-05', 'Cuti Bersama Tahun Baru Imlek', 'collective_leave', SKB_2027),
  createHoliday(2027, '03-09', 'Cuti Bersama Idulfitri 1448 Hijriah', 'collective_leave', SKB_2027),
  createHoliday(2027, '03-12', 'Cuti Bersama Idulfitri 1448 Hijriah', 'collective_leave', SKB_2027),
  createHoliday(2027, '03-15', 'Cuti Bersama Idulfitri 1448 Hijriah', 'collective_leave', SKB_2027),
  createHoliday(2027, '03-25', 'Cuti Bersama Wafat Yesus Kristus', 'collective_leave', SKB_2027),
  createHoliday(2027, '05-18', 'Cuti Bersama Iduladha 1448 Hijriah', 'collective_leave', SKB_2027),
  createHoliday(2027, '05-19', 'Cuti Bersama Hari Raya Waisak 2571 BE', 'collective_leave', SKB_2027),
  createHoliday(2027, '12-24', 'Cuti Bersama Kelahiran Yesus Kristus', 'collective_leave', SKB_2027),
]

export const getIndonesiaHolidaysForYear = (year: number): IndonesiaHoliday[] =>
  INDONESIA_HOLIDAYS.filter((holiday) => holiday.year === year)
