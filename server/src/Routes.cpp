#include "Routes.h"

#include <algorithm>
#include <cctype>
#include <cstdint>
#include <optional>
#include <climits>
#include <ctime>
#include <iostream>

#include "Auth.h"

using nlohmann::json;

namespace {

void sendJson(httplib::Response& res, const json& body, int status = 200) {
  res.status = status;
  res.set_content(body.dump(), "application/json");
}

void sendError(httplib::Response& res, int status, const std::string& message) {
  sendJson(res, {{"error", message}}, status);
}

// Turns the exceptions the parsers and Database throw on purpose into their status codes,
// so each route only has to handle success. Anything else still reaches the exception
// handler in registerErrorHandlers, which logs it before sending a 500.
httplib::Server::Handler withErrors(httplib::Server::Handler handler) {
  return [handler = std::move(handler)](const httplib::Request& req, httplib::Response& res) {
    try {
      handler(req, res);
    } catch (const BadRequest& e) {
      sendError(res, 400, e.what());
    } catch (const NotFound& e) {
      sendError(res, 404, e.what());
    } catch (const EmailTaken& e) {
      sendError(res, 409, e.what());
    }
  };
}

constexpr int kSessionSeconds = 30 * 24 * 60 * 60;
constexpr const char* kCookieName = "session";

// The value of one cookie from the Cookie header, or "" if it isn't there.
// (httplib doesn't parse cookies, so this splits "a=1; session=abc" by hand.)
std::string readCookie(const httplib::Request& req, const std::string& name) {
  std::string header = req.get_header_value("Cookie");
  size_t start = 0;
  while (start < header.size()) {
    size_t end = header.find(';', start);
    if (end == std::string::npos) end = header.size();
    std::string pair = header.substr(start, end - start);
    size_t first = pair.find_first_not_of(' ');
    if (first != std::string::npos) pair = pair.substr(first);
    size_t equals = pair.find('=');
    if (equals != std::string::npos && pair.substr(0, equals) == name) return pair.substr(equals + 1);
    start = end + 1;
  }
  return "";
}

// HttpOnly so page scripts can't read the token; SameSite=Lax so other sites can't send it
// with their own POST/PUT requests.
void setSessionCookie(httplib::Response& res, const std::string& token, int maxAge) {
  res.set_header("Set-Cookie", std::string(kCookieName) + "=" + token +
                                   "; HttpOnly; SameSite=Lax; Path=/; Max-Age=" + std::to_string(maxAge));
}

// Logs the student in: a new session row plus the cookie that points to it. Any session
// this browser already had is ended, so old tokens don't pile up or stay usable.
void startSession(Database& db, const httplib::Request& req, httplib::Response& res, int studentId) {
  std::string oldToken = readCookie(req, kCookieName);
  if (!oldToken.empty()) db.deleteSession(oldToken);
  std::string token = auth::newSessionToken();
  db.createSession(token, studentId, kSessionSeconds);
  setSessionCookie(res, token, kSessionSeconds);
}

// The logged-in student. Returns false (and sends a 401) if there's no valid session.
bool currentStudent(Database& db, const httplib::Request& req, httplib::Response& res, int& studentId) {
  std::string token = readCookie(req, kCookieName);
  if (!token.empty()) {
    if (auto id = db.studentForSession(token)) {
      studentId = *id;
      return true;
    }
  }
  sendError(res, 401, "You need to log in");
  return false;
}

struct Credentials {
  std::string email;
  std::string password;
};

// The UTF-8 of the non-ASCII characters JavaScript's trim() removes: U+00A0, U+1680,
// U+2000 to U+200A, U+2028, U+2029, U+202F, U+205F, U+3000 and U+FEFF.
const std::string kUnicodeSpaces[] = {
    "\xC2\xA0",     "\xE1\x9A\x80", "\xE2\x80\x80", "\xE2\x80\x81", "\xE2\x80\x82", "\xE2\x80\x83",
    "\xE2\x80\x84", "\xE2\x80\x85", "\xE2\x80\x86", "\xE2\x80\x87", "\xE2\x80\x88", "\xE2\x80\x89",
    "\xE2\x80\x8A", "\xE2\x80\xA8", "\xE2\x80\xA9", "\xE2\x80\xAF", "\xE2\x81\x9F", "\xE3\x80\x80",
    "\xEF\xBB\xBF"};

// The length in bytes of the space at text[start, end) that starts (atStart) or ends there,
// or 0 if there isn't one.
size_t spaceLength(const std::string& text, size_t start, size_t end, bool atStart) {
  unsigned char edge = atStart ? text[start] : text[end - 1];
  if (std::isspace(edge)) return 1;
  for (const std::string& space : kUnicodeSpaces) {
    if (end - start < space.size()) continue;
    size_t at = atStart ? start : end - space.size();
    if (text.compare(at, space.size(), space) == 0) return space.size();
  }
  return 0;
}

// Without spaces at either end, the same as JavaScript's trim(), so a name or description
// the frontend would see as empty is empty here too.
std::string trimmed(const std::string& text) {
  size_t start = 0;
  size_t end = text.size();
  while (start < end) {
    size_t n = spaceLength(text, start, end, true);
    if (n == 0) break;
    start += n;
  }
  while (start < end) {
    size_t n = spaceLength(text, start, end, false);
    if (n == 0) break;
    end -= n;
  }
  return text.substr(start, end - start);
}

// Characters, not bytes, so a limit means the same for "é" as for "e". UTF-8 continuation
// bytes (10xxxxxx) belong to the character before them, so they aren't counted.
size_t utf8Length(const std::string& text) {
  return std::count_if(text.begin(), text.end(), [](unsigned char c) { return (c & 0xC0) != 0x80; });
}

// ASCII letters in lowercase.
std::string lowercased(std::string text) {
  std::transform(text.begin(), text.end(), text.begin(), [](unsigned char c) { return std::tolower(c); });
  return text;
}

// True if the text has a control character (below 0x20, or 0x7F). Names and descriptions
// are shown on one line, and a NUL would be cut off by some readers.
bool hasControlCharacter(const std::string& text) {
  return std::any_of(text.begin(), text.end(), [](unsigned char c) { return c < 0x20 || c == 0x7f; });
}

// Trimmed and lowercased, so "Ana@SCU.edu " and "ana@scu.edu" are the same account.
std::string normalizeEmail(const std::string& email) { return lowercased(trimmed(email)); }

// Login and sign-up only accept JSON. A form on another site can POST text/plain or
// form-encoded bodies without CORS, which would let it log a visitor into the attacker's
// account; it can't send application/json without the browser asking this server first.
// Only the media type counts: "Application/JSON; charset=utf-8" is JSON, "application/jsonp"
// isn't.
void requireJson(const httplib::Request& req) {
  std::string contentType = req.get_header_value("Content-Type");
  std::string mediaType = lowercased(trimmed(contentType.substr(0, contentType.find(';'))));
  if (mediaType != "application/json") {
    throw BadRequest("Content-Type must be application/json");
  }
}

// The longest address SMTP can deliver to (RFC 5321).
constexpr size_t kMaxEmailLength = 254;

// One "@", something before it, and a domain with a dot that isn't at either end or doubled.
// No spaces, control characters, or characters that are only legal in quoted emails.
// ASCII only (no byte from 0x80 up): normalizeEmail only lowercases ASCII letters, so "ÉA@"
// and "éa@" would otherwise be two accounts.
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

json parseObject(const httplib::Request& req) {
  requireJson(req);
  json parsed = json::parse(req.body, nullptr, false);
  if (parsed.is_discarded() || !parsed.is_object()) throw BadRequest("Body must be a JSON object");
  return parsed;
}

// A JSON integer as 64 bits, for range checks before narrowing to int. nlohmann keeps an
// integer from 2^63 up as unsigned, and get<int64_t> would wrap it to a negative number, so
// it becomes INT64_MAX instead, which every range check rejects.
std::int64_t integerOf(const json& value) {
  if (value.is_number_unsigned() && value.get<std::uint64_t>() > static_cast<std::uint64_t>(INT64_MAX)) {
    return INT64_MAX;
  }
  return value.get<std::int64_t>();
}

// A JSON integer as a row id, or std::nullopt if no row could have it (below 1, or too big
// for an int). Callers decide whether that's a 400 or a 404.
std::optional<int> parseId(const json& value) {
  auto id = integerOf(value);
  if (id < 1 || id > INT32_MAX) return std::nullopt;
  return static_cast<int>(id);
}

// A plan id from a body. An id too big for an int can't be a plan, the same as one that
// doesn't exist, so both are a 404.
int parsePlanId(const json& value) {
  auto id = parseId(value);
  if (!id) throw NotFound("Plan not found");
  return *id;
}

Credentials parseCredentials(const json& body) {
  if (!body.contains("email") || !body["email"].is_string()) throw BadRequest("Body needs a string \"email\"");
  if (!body.contains("password") || !body["password"].is_string()) {
    throw BadRequest("Body needs a string \"password\"");
  }
  return {normalizeEmail(body["email"]), body["password"]};
}

constexpr size_t kMinPasswordLength = 8;
// Long enough for any real password; stops someone sending megabytes to hash.
constexpr size_t kMaxPasswordLength = 256;

// Wide enough for any real student; rejects typos like 202 or 20255.
constexpr int kMinStartYear = 2000;
constexpr int kMaxStartYear = 2100;

constexpr size_t kMaxCreditDescriptionLength = 100;
// More than any student needs; stops someone saving thousands of rows.
constexpr size_t kMaxCredits = 100;
// Far more than any one credit is worth, so a bigger number is a typo.
constexpr int kMaxCreditUnits = 60;

// A plan is four years of three quarters (fall, winter, spring), numbered from 0.
constexpr int kLastQuarter = 11;

// "kind" is one of the credit kinds the frontend offers.
std::string parseCreditKind(const json& c) {
  if (!c.contains("kind") || !c["kind"].is_string()) throw BadRequest("Each credit needs a string \"kind\"");
  std::string kind = c["kind"];
  if (kind != "core" && kind != "elective" && kind != "ap" && kind != "transfer" && kind != "abroad") {
    throw BadRequest("\"kind\" must be \"core\", \"elective\", \"ap\", \"transfer\" or \"abroad\"");
  }
  return kind;
}

// "description" trimmed, 1 to kMaxCreditDescriptionLength characters, with no control characters.
std::string parseCreditDescription(const json& c) {
  if (!c.contains("description") || !c["description"].is_string()) {
    throw BadRequest("Each credit needs a string \"description\"");
  }
  std::string description = trimmed(c["description"]);
  if (description.empty()) throw BadRequest("A credit's \"description\" can't be empty");
  if (hasControlCharacter(description)) {
    throw BadRequest("A credit's \"description\" can't contain control characters");
  }
  if (utf8Length(description) > kMaxCreditDescriptionLength) {
    throw BadRequest("A credit's \"description\" must be at most " + std::to_string(kMaxCreditDescriptionLength) +
                     " characters");
  }
  return description;
}

int parseCreditUnits(const json& c) {
  if (!c.contains("units") || !c["units"].is_number_integer()) throw BadRequest("Each credit needs an integer \"units\"");
  // Check the range before narrowing to int, so 4294967297 isn't read as 1.
  auto units = integerOf(c["units"]);
  if (units < 1 || units > kMaxCreditUnits) {
    throw BadRequest("A credit's \"units\" must be 1 to " + std::to_string(kMaxCreditUnits));
  }
  return static_cast<int>(units);
}

std::optional<int> parseCreditRequirementId(const json& c) {
  if (!c.contains("requirementId") || c["requirementId"].is_null()) return std::nullopt;
  if (!c["requirementId"].is_number_integer()) throw BadRequest("\"requirementId\" must be an integer or null");
  auto id = parseId(c["requirementId"]);
  // dump() shows the number as it was sent, even one too big for 64 bits.
  if (!id) throw BadRequest("Requirement " + c["requirementId"].dump() + " doesn't exist");
  return id;
}

std::optional<std::string> parseCreditCourseCode(const json& c) {
  if (!c.contains("courseCode") || c["courseCode"].is_null()) return std::nullopt;
  if (!c["courseCode"].is_string()) throw BadRequest("\"courseCode\" must be a course code or null");
  return c["courseCode"].get<std::string>();
}

// One credit: { kind, description, units 1 to kMaxCreditUnits, requirementId (an id or null,
// optional), courseCode (a course code or null, optional) }. savePlan checks the ids and codes
// exist. The fields are checked in this order, so a body with several mistakes always gets the
// same error.
PlanCredit parseCredit(const json& c) {
  if (!c.is_object()) throw BadRequest("Each credit must be an object");
  std::string kind = parseCreditKind(c);
  std::string description = parseCreditDescription(c);
  int units = parseCreditUnits(c);
  std::optional<int> requirementId = parseCreditRequirementId(c);
  std::optional<std::string> courseCode = parseCreditCourseCode(c);
  return {kind, description, units, requirementId, courseCode};
}

// One course row: { code, quarter 0 to kLastQuarter, status }.
PlanRow parseCourseRow(const json& c) {
  if (!c.is_object()) throw BadRequest("Each course must be an object");
  if (!c.contains("code") || !c["code"].is_string()) throw BadRequest("Each course needs a string \"code\"");
  if (!c.contains("quarter") || !c["quarter"].is_number_integer()) {
    throw BadRequest("Each course needs an integer \"quarter\"");
  }
  if (!c.contains("status") || !c["status"].is_string()) throw BadRequest("Each course needs a string \"status\"");
  // Check the range before narrowing to int, so 4294967296 isn't read as 0.
  auto quarter = integerOf(c["quarter"]);
  if (quarter < 0 || quarter > kLastQuarter) {
    throw BadRequest("\"quarter\" must be 0 to " + std::to_string(kLastQuarter));
  }
  PlanRow row{c["code"], static_cast<int>(quarter), c["status"]};
  if (row.status != "planned" && row.status != "completed" && row.status != "failed") {
    throw BadRequest("\"status\" must be \"planned\", \"completed\" or \"failed\"");
  }
  return row;
}

// std::nullopt when the body has no "credits", which keeps the saved credits.
std::optional<std::vector<PlanCredit>> parseCredits(const json& parsed) {
  if (!parsed.contains("credits")) return std::nullopt;
  if (!parsed["credits"].is_array()) throw BadRequest("\"credits\" must be an array");
  if (parsed["credits"].size() > kMaxCredits) {
    throw BadRequest("A plan can have at most " + std::to_string(kMaxCredits) + " credits");
  }
  std::vector<PlanCredit> credits;
  for (const auto& c : parsed["credits"]) credits.push_back(parseCredit(c));
  return credits;
}

struct PlanBody {
  std::vector<PlanRow> courses;
  std::optional<std::vector<PlanCredit>> credits;  // std::nullopt keeps the saved credits
};

// Checks the PUT body shape: { "courses": [ course rows ], "credits": [ credits ] }, where
// "credits" is optional.
PlanBody parsePlanBody(const std::string& body) {
  json parsed = json::parse(body, nullptr, false);
  if (parsed.is_discarded() || !parsed.is_object()) throw BadRequest("Body must be a JSON object");
  if (!parsed.contains("courses") || !parsed["courses"].is_array()) {
    throw BadRequest("Body must have a \"courses\" array");
  }
  std::vector<PlanRow> rows;
  for (const auto& c : parsed["courses"]) rows.push_back(parseCourseRow(c));
  return {rows, parseCredits(parsed)};
}

constexpr size_t kMaxPlanNameLength = 60;

// A plan name: trimmed, 1 to kMaxPlanNameLength characters, with no control characters.
std::string parsePlanName(const json& value) {
  if (!value.is_string()) throw BadRequest("\"name\" must be a string");
  std::string name = trimmed(value);
  if (name.empty()) throw BadRequest("Plan name can't be empty");
  if (hasControlCharacter(name)) throw BadRequest("Plan name can't contain control characters");
  if (utf8Length(name) > kMaxPlanNameLength) {
    throw BadRequest("Plan name must be at most " + std::to_string(kMaxPlanNameLength) + " characters");
  }
  return name;
}

// An integer id or null (no emphasis).
std::optional<int> parseProgramId(const json& value) {
  if (value.is_null()) return std::nullopt;
  if (!value.is_number_integer()) throw BadRequest("\"programId\" must be an integer or null");
  // Out of range can't be a program; 0 is never one either, so checkEmphasis rejects it.
  return parseId(value).value_or(0);
}

// The :planId in /api/me/plans/:planId (only digits, from the route's pattern). Leading
// zeros are ignored, so 007 is plan 7. An id too big for an int can't exist, so it's a 404.
int planIdFrom(const httplib::Request& req) {
  const std::string digits = req.matches[1];
  size_t first = digits.find_first_not_of('0');
  if (first == std::string::npos) throw NotFound("Plan not found");  // all zeros: plan 0
  // More than 10 digits is over INT32_MAX; up to 10 fits in a long long.
  if (digits.size() - first > 10) throw NotFound("Plan not found");
  long long id = std::stoll(digits.substr(first));
  if (id > INT32_MAX) throw NotFound("Plan not found");
  return static_cast<int>(id);
}

// Today at SCU, for deciding which quarters have ended (see santaClaraDate).
Date serverToday() { return santaClaraDate(std::time(nullptr)); }

// GET /api/me's body: { email, startYear, confirmedThrough }.
std::optional<json> meBody(Database& db, int studentId) {
  auto student = db.student(studentId);
  if (!student) return std::nullopt;
  auto confirmed = db.confirmedThrough(studentId);
  (*student)["confirmedThrough"] = confirmed ? json(*confirmed) : json(nullptr);
  return student;
}

// Sends meBody, or a 401 if the session's student no longer exists.
void sendMe(Database& db, httplib::Response& res, int studentId) {
  auto me = meBody(db, studentId);
  if (!me) return sendError(res, 401, "You need to log in");
  sendJson(res, *me);
}

void checkNewPassword(const std::string& password) {
  if (password.size() < kMinPasswordLength) {
    throw BadRequest("Password must be at least " + std::to_string(kMinPasswordLength) + " characters");
  }
  if (password.size() > kMaxPasswordLength) {
    throw BadRequest("Password must be at most " + std::to_string(kMaxPasswordLength) + " characters");
  }
}

int parseStartYear(const json& body) {
  if (!body.contains("startYear") || !body["startYear"].is_number_integer()) {
    throw BadRequest("Body needs an integer \"startYear\"");
  }
  auto startYear = integerOf(body["startYear"]);
  if (startYear < kMinStartYear || startYear > kMaxStartYear) {
    throw BadRequest("\"startYear\" must be " + std::to_string(kMinStartYear) + " to " +
                     std::to_string(kMaxStartYear));
  }
  return static_cast<int>(startYear);
}

int parseConfirmedThrough(const json& body) {
  if (!body.contains("confirmedThrough") || !body["confirmedThrough"].is_number_integer()) {
    throw BadRequest("Body needs an integer \"confirmedThrough\"");
  }
  auto quarter = integerOf(body["confirmedThrough"]);
  if (quarter < 0 || quarter > kLastQuarter) {
    throw BadRequest("\"confirmedThrough\" must be 0 to " + std::to_string(kLastQuarter));
  }
  return static_cast<int>(quarter);
}

// The plan a new plan copies, or std::nullopt for an empty plan.
std::optional<int> parseCopyFrom(const json& body) {
  if (!body.contains("copyFrom") || body["copyFrom"].is_null()) return std::nullopt;
  if (!body["copyFrom"].is_number_integer()) throw BadRequest("\"copyFrom\" must be a plan id");
  return parsePlanId(body["copyFrom"]);
}

// Courses, requirements and programs: the catalog, readable without a login.
void registerCatalogRoutes(httplib::Server& server, Database& db) {
  server.Get("/api/courses", withErrors([&db](const httplib::Request&, httplib::Response& res) {
    sendJson(res, db.courses());
  }));

  server.Get("/api/requirements", withErrors([&db](const httplib::Request&, httplib::Response& res) {
    sendJson(res, db.requirements());
  }));

  // The major, its emphases and the University Core. Needs no login, like courses and
  // requirements, because a shared plan's page shows its emphasis to someone logged out.
  server.Get("/api/programs", withErrors([&db](const httplib::Request&, httplib::Response& res) {
    sendJson(res, db.programs());
  }));
}

void registerAuthRoutes(httplib::Server& server, Database& db) {
  // Creates an account and logs it in.
  server.Post("/api/signup", withErrors([&db](const httplib::Request& req, httplib::Response& res) {
    json body = parseObject(req);
    Credentials creds = parseCredentials(body);
    if (!isValidEmail(creds.email)) throw BadRequest("Enter a valid email address");
    checkNewPassword(creds.password);
    int startYear = parseStartYear(body);

    int studentId = db.createStudent(creds.email, auth::hashPassword(creds.password), startYear);
    startSession(db, req, res, studentId);
    sendJson(res, *db.student(studentId), 201);
  }));

  server.Post("/api/login", withErrors([&db](const httplib::Request& req, httplib::Response& res) {
    Credentials creds = parseCredentials(parseObject(req));
    auto found = db.findStudentByEmail(creds.email);
    bool ok = false;
    if (found && creds.password.size() <= kMaxPasswordLength) {
      ok = auth::verifyPassword(creds.password, found->passwordHash);
    } else {
      auth::verifyAgainstDummy(creds.password.substr(0, kMaxPasswordLength));
    }
    // The same message either way, so nobody can find out which emails have accounts.
    if (!ok) return sendError(res, 401, "Wrong email or password");
    startSession(db, req, res, found->studentId);
    sendJson(res, *db.student(found->studentId));
  }));

  // Always succeeds, even when already logged out.
  server.Post("/api/logout", withErrors([&db](const httplib::Request& req, httplib::Response& res) {
    std::string token = readCookie(req, kCookieName);
    if (!token.empty()) db.deleteSession(token);
    setSessionCookie(res, "", 0);
    res.status = 204;
  }));
}

// The logged-in student, and confirming finished quarters.
void registerMeRoutes(httplib::Server& server, Database& db) {
  server.Get("/api/me", withErrors([&db](const httplib::Request& req, httplib::Response& res) {
    int studentId;
    if (!currentStudent(db, req, res, studentId)) return;
    sendMe(db, res, studentId);
  }));

  // Finished quarters: confirms every quarter through confirmedThrough, using planId's
  // courses and results, and copies those quarters into the student's other plans.
  server.Patch("/api/me", withErrors([&db](const httplib::Request& req, httplib::Response& res) {
    int studentId;
    if (!currentStudent(db, req, res, studentId)) return;
    json body = parseObject(req);
    // null unlocks every quarter, so the student can fix a past one and confirm again.
    if (body.contains("confirmedThrough") && body["confirmedThrough"].is_null()) {
      db.clearConfirmedQuarters(studentId);
      return sendMe(db, res, studentId);
    }
    int quarter = parseConfirmedThrough(body);
    if (!body.contains("planId") || !body["planId"].is_number_integer()) {
      throw BadRequest("Body needs an integer \"planId\"");
    }
    int planId = parsePlanId(body["planId"]);
    db.confirmQuarters(studentId, planId, quarter, serverToday());
    sendMe(db, res, studentId);
  }));
}

// Every route needs a login. A plan id that isn't one of the student's plans is a 404,
// so a student can't find out which plan ids exist.
void registerPlanRoutes(httplib::Server& server, Database& db) {
  server.Get("/api/me/plans", withErrors([&db](const httplib::Request& req, httplib::Response& res) {
    int studentId;
    if (!currentStudent(db, req, res, studentId)) return;
    sendJson(res, db.plans(studentId));
  }));

  // Creates a plan: empty, or a copy of copyFrom's courses for a "what if" plan.
  server.Post("/api/me/plans", withErrors([&db](const httplib::Request& req, httplib::Response& res) {
    int studentId;
    if (!currentStudent(db, req, res, studentId)) return;
    json body = parseObject(req);
    if (!body.contains("name")) throw BadRequest("Body needs a \"name\"");
    std::string name = parsePlanName(body["name"]);
    std::optional<int> programId = body.contains("programId") ? parseProgramId(body["programId"]) : std::nullopt;
    std::optional<int> copyFrom = parseCopyFrom(body);
    sendJson(res, db.createPlan(studentId, name, programId, copyFrom), 201);
  }));

  // Renames a plan or changes its emphasis. Both fields are optional.
  server.Patch(R"(/api/me/plans/(\d+))", withErrors([&db](const httplib::Request& req, httplib::Response& res) {
    int studentId;
    if (!currentStudent(db, req, res, studentId)) return;
    int planId = planIdFrom(req);
    json body = parseObject(req);
    PlanChanges changes;
    if (body.contains("name")) changes.name = parsePlanName(body["name"]);
    if (body.contains("programId")) {
      changes.changeProgram = true;
      changes.programId = parseProgramId(body["programId"]);
    }
    sendJson(res, db.updatePlan(studentId, planId, changes));
  }));

  server.Delete(R"(/api/me/plans/(\d+))", withErrors([&db](const httplib::Request& req, httplib::Response& res) {
    int studentId;
    if (!currentStudent(db, req, res, studentId)) return;
    db.deletePlan(studentId, planIdFrom(req));
    res.status = 204;
  }));

  server.Get(R"(/api/me/plans/(\d+))", withErrors([&db](const httplib::Request& req, httplib::Response& res) {
    int studentId;
    if (!currentStudent(db, req, res, studentId)) return;
    auto plan = db.planById(studentId, planIdFrom(req));
    if (!plan) return sendError(res, 404, "Plan not found");
    sendJson(res, *plan);
  }));

  server.Put(R"(/api/me/plans/(\d+))", withErrors([&db](const httplib::Request& req, httplib::Response& res) {
    int studentId;
    if (!currentStudent(db, req, res, studentId)) return;
    int planId = planIdFrom(req);
    requireJson(req);
    PlanBody body = parsePlanBody(req.body);
    SavedPlan saved = db.savePlan(studentId, planId, body.courses, body.credits);
    sendJson(res, {{"planId", saved.planId}, {"lastSaved", saved.lastSaved}});
  }));
}

void registerShareRoutes(httplib::Server& server, Database& db) {
  // Turns on the plan's read-only link. Sharing again returns the same token. It has no body,
  // so unlike the other POSTs it doesn't need a JSON Content-Type (logout doesn't either).
  // A form on another site can't use it: SameSite=Lax keeps the session cookie off
  // cross-site POSTs, and the token only ever goes back to the student's own page.
  server.Post(R"(/api/me/plans/(\d+)/share)", withErrors([&db](const httplib::Request& req, httplib::Response& res) {
    int studentId;
    if (!currentStudent(db, req, res, studentId)) return;
    int planId = planIdFrom(req);
    sendJson(res, {{"shareToken", db.sharePlan(studentId, planId, auth::newSessionToken())}});
  }));

  // Turns the link off. Also a 204 when the plan wasn't shared.
  server.Delete(R"(/api/me/plans/(\d+)/share)", withErrors([&db](const httplib::Request& req, httplib::Response& res) {
    int studentId;
    if (!currentStudent(db, req, res, studentId)) return;
    db.unsharePlan(studentId, planIdFrom(req));
    res.status = 204;
  }));

  // A shared plan, read-only. Needs no login: the token in the link is what lets someone in.
  server.Get(R"(/api/shared/([^/]+))", withErrors([&db](const httplib::Request& req, httplib::Response& res) {
    auto plan = db.sharedPlan(req.matches[1]);
    if (!plan) return sendError(res, 404, "This link was turned off or doesn't exist");
    // Don't let a browser or proxy keep a copy after the link is turned off.
    res.set_header("Cache-Control", "no-store");
    sendJson(res, *plan);
  }));
}

// JSON bodies for errors, so the frontend always gets { error }.
void registerErrorHandlers(httplib::Server& server) {
  // Anything that throws (e.g. a database error) becomes a 500 instead of crashing the server.
  server.set_exception_handler([](const httplib::Request& req, httplib::Response& res, std::exception_ptr ep) {
    std::string message = "Internal server error";
    try {
      std::rethrow_exception(ep);
    } catch (const std::exception& e) {
      std::cerr << req.method << " " << req.path << ": " << e.what() << "\n";
    } catch (...) {
    }
    sendError(res, 500, message);
  });

  server.set_error_handler([](const httplib::Request&, httplib::Response& res) {
    if (!res.body.empty()) return;
    if (res.status == 404) return sendError(res, 404, "Not found");
    if (res.status == 413) return sendError(res, 413, "Request body is too large");
    sendError(res, res.status, "Error");
  });
}

}  // namespace

// The largest request body the server reads. A whole plan is a few kilobytes; without a
// limit httplib reads any size into memory, so one request could use it all up.
constexpr size_t kMaxBodyBytes = 1 << 20;

void registerRoutes(httplib::Server& server, Database& db) {
  server.set_payload_max_length(kMaxBodyBytes);
  registerCatalogRoutes(server, db);
  registerAuthRoutes(server, db);
  registerMeRoutes(server, db);
  registerPlanRoutes(server, db);
  registerShareRoutes(server, db);
  registerErrorHandlers(server);
}
