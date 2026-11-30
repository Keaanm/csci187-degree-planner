#pragma once

#include <ctime>
#include <string>

// A calendar day, for deciding which quarters have ended.
struct Date {
  int year;
  int month;  // 1 to 12
  int day;
};

// The date in Santa Clara (America/Los_Angeles) at Unix time `now`, whatever the server's
// own time zone, so a quarter ends at midnight on SCU's calendar. The frontend uses the
// same zone.
Date santaClaraDate(std::time_t now);

// The day a quarter ends, for a student who started in Fall of startYear: Dec 15 (Fall),
// Mar 25 (Winter) or Jun 15 (Spring) of its school year.
Date quarterEnd(int startYear, int quarter);

// A quarter has ended from its last day on.
bool hasEnded(int startYear, int quarter, const Date& today);

// ISO 8601 in UTC with milliseconds, like JavaScript's toISOString().
std::string nowIso();
