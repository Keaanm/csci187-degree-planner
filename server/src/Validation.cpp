// Darren Hu
#include "Validation.h"

#include <algorithm>
#include <cctype>
#include <climits>

using nlohmann::json;

namespace {

// The UTF-8 of the non-ASCII characters JavaScript's trim() removes: U+00A0, U+1680,
// U+2000 to U+200A, U+2028, U+2029, U+202F, U+205F, U+3000 and U+FEFF.
const std::string kUnicodeSpaces[] = {
    "\xC2\xA0",     "\xE1\x9A\x80", "\xE2\x80\x80", "\xE2\x80\x81", "\xE2\x80\x82", "\xE2\x80\x83",
    "\xE2\x80\x84", "\xE2\x80\x85", "\xE2\x80\x86", "\xE2\x80\x87", "\xE2\x80\x88", "\xE2\x80\x89",
    "\xE2\x80\x8A", "\xE2\x80\xA8", "\xE2\x80\xA9", "\xE2\x80\xAF", "\xE2\x81\x9F", "\xE3\x80\x80",
    "\xEF\xBB\xBF"};

// The longest address SMTP can deliver to (RFC 5321).
constexpr size_t kMaxEmailLength = 254;

constexpr size_t kMaxCreditDescriptionLength = 100;
// The same limit as a credit's description: both are a name the student typed.
constexpr size_t kMaxUnlistedNameLength = kMaxCreditDescriptionLength;

// The length in bytes of the space text[start, end) starts with, or 0 if there isn't one.
size_t leadingSpaceLength(const std::string& text, size_t start, size_t end) {
  if (std::isspace(static_cast<unsigned char>(text[start]))) return 1;
  for (const std::string& space : kUnicodeSpaces) {
    if (end - start < space.size()) continue;
    if (text.compare(start, space.size(), space) == 0) return space.size();
  }
  return 0;
}

// The length in bytes of the space text[start, end) ends with, or 0 if there isn't one.
size_t trailingSpaceLength(const std::string& text, size_t start, size_t end) {
  if (std::isspace(static_cast<unsigned char>(text[end - 1]))) return 1;
  for (const std::string& space : kUnicodeSpaces) {
    if (end - start < space.size()) continue;
    if (text.compare(end - space.size(), space.size(), space) == 0) return space.size();
  }
  return 0;
}

}  // namespace

std::string trimmed(const std::string& text) {
  size_t start = 0;
  size_t end = text.size();
  while (start < end) {
    size_t n = leadingSpaceLength(text, start, end);
    if (n == 0) break;
    start += n;
  }
  while (start < end) {
    size_t n = trailingSpaceLength(text, start, end);
    if (n == 0) break;
    end -= n;
  }
  return text.substr(start, end - start);
}

size_t utf8Length(const std::string& text) {
  // Continuation bytes (10xxxxxx) belong to the character before them, so they aren't counted.
  return std::count_if(text.begin(), text.end(), [](unsigned char c) { return (c & 0xC0) != 0x80; });
}

std::string lowercased(std::string text) {
  std::transform(text.begin(), text.end(), text.begin(), [](unsigned char c) { return std::tolower(c); });
  return text;
}

bool hasControlCharacter(const std::string& text) {
  return std::any_of(text.begin(), text.end(), [](unsigned char c) { return c < 0x20 || c == 0x7f; });
}

std::string normalizeEmail(const std::string& email) { return lowercased(trimmed(email)); }

bool isValidEmail(const std::string& email) {
  static const std::string kNotAllowed = "\",;:<>()[]\\";
  if (email.size() > kMaxEmailLength) return false;
  for (unsigned char c : email) {
    if (c <= ' ' || c >= 0x7f || kNotAllowed.find(static_cast<char>(c)) != std::string::npos) return false;
  }
  size_t at = email.find('@');
  if (at == std::string::npos || at == 0 || email.find('@', at + 1) != std::string::npos) return false;
  std::string domain = email.substr(at + 1);
  size_t dot = domain.find('.');
  return dot != std::string::npos && domain.front() != '.' && domain.back() != '.' &&
         domain.find("..") == std::string::npos;
}

std::int64_t integerOf(const json& value) {
  if (value.is_number_unsigned() && value.get<std::uint64_t>() > static_cast<std::uint64_t>(INT64_MAX)) {
    return INT64_MAX;
  }
  return value.get<std::int64_t>();
}

std::optional<int> parseId(const json& value) {
  auto id = integerOf(value);
  if (id < 1 || id > INT32_MAX) return std::nullopt;
  return static_cast<int>(id);
}

namespace {

// "kind" is one of the credit kinds the frontend offers.
std::string parseCreditKind(const json& c) {
  if (!c.contains("kind") || !c["kind"].is_string()) throw BadRequest("Each credit needs a string \"kind\"");
  std::string kind = c["kind"];
  if (kind != "core" && kind != "elective" && kind != "ap" && kind != "transfer" && kind != "abroad") {
    throw BadRequest("\"kind\" must be \"core\", \"elective\", \"ap\", \"transfer\" or \"abroad\"");
  }
  return kind;
}

// text trimmed, 1 to maxLength characters, with no control characters. `what` names the
// field in the error, like "A credit's \"description\"".
std::string parseName(const json& text, const std::string& what, size_t maxLength) {
  std::string name = trimmed(text);
  if (name.empty()) throw BadRequest(what + " can't be empty");
  if (hasControlCharacter(name)) throw BadRequest(what + " can't contain control characters");
  if (utf8Length(name) > maxLength) {
    throw BadRequest(what + " must be at most " + std::to_string(maxLength) + " characters");
  }
  return name;
}

std::string parseCreditDescription(const json& c) {
  if (!c.contains("description") || !c["description"].is_string()) {
    throw BadRequest("Each credit needs a string \"description\"");
  }
  return parseName(c["description"], "A credit's \"description\"", kMaxCreditDescriptionLength);
}

int parseCreditUnits(const json& c) {
  if (!c.contains("units") || !c["units"].is_number_integer()) throw BadRequest("Each credit needs an integer \"units\"");
  // Check the range before narrowing to int, so 4294967297 isn't read as 1.
  auto units = integerOf(c["units"]);
  if (units < rules::kMinUnits || units > rules::kMaxCreditUnits) {
    throw BadRequest("A credit's \"units\" must be " + std::to_string(rules::kMinUnits) + " to " +
                     std::to_string(rules::kMaxCreditUnits));
  }
  return static_cast<int>(units);
}

}  // namespace

std::optional<int> parseRequirementId(const json& c) {
  if (!c.contains("requirementId") || c["requirementId"].is_null()) return std::nullopt;
  if (!c["requirementId"].is_number_integer()) throw BadRequest("\"requirementId\" must be an integer or null");
  auto id = parseId(c["requirementId"]);
  // dump() shows the number as it was sent, even one too big for 64 bits.
  if (!id) throw BadRequest("Requirement " + c["requirementId"].dump() + " doesn't exist");
  return id;
}

namespace {

std::optional<std::string> parseCreditCourseCode(const json& c) {
  if (!c.contains("courseCode") || c["courseCode"].is_null()) return std::nullopt;
  if (!c["courseCode"].is_string()) throw BadRequest("\"courseCode\" must be a course code or null");
  return c["courseCode"].get<std::string>();
}

}  // namespace

PlanCredit parseCredit(const json& c) {
  if (!c.is_object()) throw BadRequest("Each credit must be an object");
  // One statement per field, in this order, so a credit with several mistakes always gets
  // the same error.
  std::string kind = parseCreditKind(c);
  std::string description = parseCreditDescription(c);
  int units = parseCreditUnits(c);
  std::optional<int> requirementId = parseRequirementId(c);
  std::optional<std::string> courseCode = parseCreditCourseCode(c);
  return {kind, description, units, requirementId, courseCode};
}

std::string parseUnlistedName(const json& c) {
  if (c.contains("code")) throw BadRequest("A course has a \"code\" or a \"name\", not both");
  if (!c["name"].is_string()) throw BadRequest("A course's \"name\" must be a string");
  return parseName(c["name"], "A course's \"name\"", kMaxUnlistedNameLength);
}

UnlistedCourse parseUnlistedCourse(const json& c) {
  if (!c.contains("units") || !c["units"].is_number_integer()) {
    throw BadRequest("A course with a \"name\" needs an integer \"units\"");
  }
  auto units = integerOf(c["units"]);
  if (units < rules::kMinUnits || units > rules::kMaxCourseUnits) {
    throw BadRequest("A course's \"units\" must be " + std::to_string(rules::kMinUnits) + " to " +
                     std::to_string(rules::kMaxCourseUnits));
  }
  return {static_cast<int>(units), parseRequirementId(c)};
}
