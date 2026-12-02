#include "Dates.h"

#include <chrono>
#include <cstdio>
#include <tuple>

namespace {

// The last day of each term, as month and day, the same as the frontend's TERM_ENDS
// (src/domain/DegreePlan.ts). Winter and Spring end in the calendar year after Fall.
struct MonthDay {
  int month;
  int day;
};
constexpr MonthDay kFallEnd = {12, 15};
constexpr MonthDay kWinterEnd = {3, 25};
constexpr MonthDay kSpringEnd = {6, 15};

// The date `days` days after 1970-01-01 (Howard Hinnant's civil_from_days).
Date dateFromDays(long long days) {
  days += 719468;
  long long era = (days >= 0 ? days : days - 146096) / 146097;
  long long dayOfEra = days - era * 146097;
  long long yearOfEra = (dayOfEra - dayOfEra / 1460 + dayOfEra / 36524 - dayOfEra / 146096) / 365;
  long long dayOfYear = dayOfEra - (365 * yearOfEra + yearOfEra / 4 - yearOfEra / 100);
  long long shiftedMonth = (5 * dayOfYear + 2) / 153;  // March is 0
  int day = static_cast<int>(dayOfYear - (153 * shiftedMonth + 2) / 5 + 1);
  int month = static_cast<int>(shiftedMonth < 10 ? shiftedMonth + 3 : shiftedMonth - 9);
  int year = static_cast<int>(yearOfEra + era * 400 + (month <= 2 ? 1 : 0));
  return {year, month, day};
}

// Days from 1970-01-01 to the given date (Howard Hinnant's days_from_civil).
long long daysFromDate(int year, int month, int day) {
  year -= month <= 2 ? 1 : 0;
  long long era = (year >= 0 ? year : year - 399) / 400;
  long long yearOfEra = year - era * 400;
  long long dayOfYear = (153 * (month > 2 ? month - 3 : month + 9) + 2) / 5 + day - 1;
  long long dayOfEra = yearOfEra * 365 + yearOfEra / 4 - yearOfEra / 100 + dayOfYear;
  return era * 146097 + dayOfEra - 719468;
}

// The day (from 1970-01-01) of the nth Sunday of a month.
long long nthSunday(int year, int month, int n) {
  long long first = daysFromDate(year, month, 1);
  long long weekday = ((first % 7) + 7 + 4) % 7;  // 1970-01-01 was a Thursday; Sunday is 0
  return first + (7 - weekday) % 7 + 7 * (n - 1);
}

}  // namespace

// US Pacific time: UTC-8, and UTC-7 (daylight time) from 2:00 local on the second Sunday in
// March to 2:00 local on the first Sunday in November. Computed by hand rather than with
// the TZ variable, which isn't portable and would change the whole process's time zone.
Date santaClaraDate(std::time_t now) {
  constexpr long long kHour = 60 * 60;
  constexpr long long kDay = 24 * kHour;
  long long seconds = static_cast<long long>(now);
  auto floorDiv = [](long long a, long long b) { return a / b - ((a % b != 0) && ((a < 0) != (b < 0))); };
  // Daylight time is never in effect near New Year, so the standard-time year is right.
  int year = dateFromDays(floorDiv(seconds - 8 * kHour, kDay)).year;
  long long daylightStart = nthSunday(year, 3, 2) * kDay + 10 * kHour;  // 2:00 PST is 10:00 UTC
  long long daylightEnd = nthSunday(year, 11, 1) * kDay + 9 * kHour;    // 2:00 PDT is 9:00 UTC
  long long offset = (seconds >= daylightStart && seconds < daylightEnd) ? 7 * kHour : 8 * kHour;
  return dateFromDays(floorDiv(seconds - offset, kDay));
}

Date quarterEnd(int startYear, int quarter) {
  int fallYear = startYear + quarter / kQuartersPerYear;
  switch (quarter % kQuartersPerYear) {
    case 0: return {fallYear, kFallEnd.month, kFallEnd.day};
    case 1: return {fallYear + 1, kWinterEnd.month, kWinterEnd.day};
    default: return {fallYear + 1, kSpringEnd.month, kSpringEnd.day};
  }
}

bool hasEnded(int startYear, int quarter, const Date& today) {
  Date end = quarterEnd(startYear, quarter);
  return std::tie(today.year, today.month, today.day) >= std::tie(end.year, end.month, end.day);
}

std::string nowIso() {
  using namespace std::chrono;
  auto now = system_clock::now();
  auto ms = duration_cast<milliseconds>(now.time_since_epoch()).count() % 1000;
  std::time_t t = system_clock::to_time_t(now);
  std::tm utc{};
#ifdef _WIN32
  gmtime_s(&utc, &t);
#else
  gmtime_r(&t, &utc);
#endif
  char buf[32];
  std::strftime(buf, sizeof buf, "%Y-%m-%dT%H:%M:%S", &utc);
  char out[40];
  std::snprintf(out, sizeof out, "%s.%03dZ", buf, static_cast<int>(ms));
  return out;
}
