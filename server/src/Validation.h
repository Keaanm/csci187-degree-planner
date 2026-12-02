// Darren Hu
// Checks on request input that don't need httplib. They live outside Routes.cpp so the
// tests can call them directly, not only through a route.
#pragma once

#include <cstdint>
#include <optional>
#include <stdexcept>
#include <string>

#include <nlohmann/json.hpp>

#include "Database.h"

// A request the routes can't read: bad JSON, a missing field, a value out of range. These
// are the routes' own errors; the Database's (RuleViolation, PlanNotFound) are separate, and
// withErrors in Routes.cpp maps both to their status codes.
struct BadRequest : std::runtime_error {
  using std::runtime_error::runtime_error;
};
// A URL that can't name one of the student's plans.
struct NotFound : std::runtime_error {
  using std::runtime_error::runtime_error;
};

// Without spaces at either end, the same as JavaScript's trim(), so a name or description
// the frontend would see as empty is empty here too.
std::string trimmed(const std::string& text);

// The number of UTF-8 characters, so a length limit means the same for "é" as for "e".
size_t utf8Length(const std::string& text);

// ASCII letters in lowercase.
std::string lowercased(std::string text);

// True if the text has a control character (below 0x20, or 0x7F). Names and descriptions
// are shown on one line, and a NUL would be cut off by some readers.
bool hasControlCharacter(const std::string& text);

// Trimmed and lowercased, so "Ana@SCU.edu " and "ana@scu.edu" are the same account.
std::string normalizeEmail(const std::string& email);

// One "@", something before it, and a domain with a dot that isn't at either end or doubled.
// No spaces, control characters, or characters that are only legal in quoted emails.
// ASCII only (no byte from 0x80 up): normalizeEmail only lowercases ASCII letters, so "ÉA@"
// and "éa@" would otherwise be two accounts.
bool isValidEmail(const std::string& email);

// A JSON integer as 64 bits, for range checks before narrowing to int. nlohmann keeps an
// integer from 2^63 up as unsigned, and get<int64_t> would wrap it to a negative number, so
// it becomes INT64_MAX instead, which every range check rejects.
std::int64_t integerOf(const nlohmann::json& value);

// A JSON integer as a row id, or std::nullopt if no row could have it (below 1, or too big
// for an int). Callers decide whether that's a 400 or a 404.
std::optional<int> parseId(const nlohmann::json& value);

// "requirementId" from a credit or an unlisted course: an id, or std::nullopt when it's
// missing or null. Throws BadRequest for a value no requirement could have.
std::optional<int> parseRequirementId(const nlohmann::json& c);

// An unlisted course's "name", checked like a credit's description: trimmed, not empty, not
// too long, with no control characters.
// Throws BadRequest if the row also has a "code".
std::string parseUnlistedName(const nlohmann::json& c);
// An unlisted course's units (1 to the quarter's unit limit) and requirementId. savePlan
// checks that the requirement is a University Core one.
UnlistedCourse parseUnlistedCourse(const nlohmann::json& c);

// One credit: { kind, description, units, requirementId (an id or null, optional),
// courseCode (a course code or null, optional) }. Throws BadRequest with the message the
// API returns. savePlan checks that the ids and codes exist.
PlanCredit parseCredit(const nlohmann::json& c);
