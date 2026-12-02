// Darren Hu
// Calls every route in API.md against a server on a free port with an in-memory database,
// and checks the migrations on database files. Each test gets its own server and database.
// Run with no arguments for every test, or with one test's name (as ctest does) for just it.
#include <algorithm>
#include <cctype>
#include <chrono>
#include <filesystem>
#include <iostream>
#include <memory>
#include <thread>

#include <sqlite3.h>

#include "Auth.h"
#include "Database.h"
#include "Routes.h"
#include "Validation.h"

using nlohmann::json;

static int failures = 0;

#define CHECK(cond)                                                          \
  do {                                                                       \
    if (!(cond)) {                                                           \
      std::cerr << "FAILED line " << __LINE__ << ": " #cond << std::endl;     \
      ++failures;                                                            \
    }                                                                        \
  } while (0)

// The student's first plan (the "Main plan" sign-up made), for tests that use Database directly.
static int firstPlanId(Database& db, int studentId) {
  json plans = db.plans(studentId);
  return plans.empty() ? 0 : plans[0]["planId"].get<int>();
}
static std::optional<json> firstPlan(Database& db, int studentId) {
  return db.planById(studentId, firstPlanId(db, studentId));
}

static int status(const httplib::Result& res) { return res ? res->status : -1; }

// A failed request or bad JSON gives an empty object, so the CHECKs fail instead of crashing.
static json body(const httplib::Result& res) {
  json parsed = res ? json::parse(res->body, nullptr, false) : json::object();
  return parsed.is_discarded() ? json::object() : parsed;
}

// "session=abc; HttpOnly; ..." -> "session=abc", ready to send back as a Cookie header.
static std::string sessionCookie(const httplib::Result& res) {
  std::string setCookie = res ? res->get_header_value("Set-Cookie") : "";
  return setCookie.substr(0, setCookie.find(';'));
}

static httplib::Result post(httplib::Client& c, const std::string& path, const json& body) {
  return c.Post(path, body.dump(), "application/json");
}

// The server on a free port, with a seeded database (in memory unless given a file), and a
// client that's never logged in. The server stops when the test ends.
class TestServer {
 public:
  explicit TestServer(const std::string& path = ":memory:") : db(path), port(start()), client("127.0.0.1", port) {}
  ~TestServer() {
    server.stop();
    thread.join();
  }
  TestServer(const TestServer&) = delete;
  TestServer& operator=(const TestServer&) = delete;

  // Signs up on its own client, which then sends the session cookie with every request,
  // like a browser would.
  std::unique_ptr<httplib::Client> newStudent(const std::string& email) {
    auto c = std::make_unique<httplib::Client>("127.0.0.1", port);
    auto res = post(*c, "/api/signup", {{"email", email}, {"password", "correct horse"}, {"startYear", 2024}});
    CHECK(status(res) == 201);
    c->set_default_headers({{"Cookie", sessionCookie(res)}});
    return c;
  }

  Database db;
  httplib::Server server;
  std::thread thread;
  int port;
  httplib::Client client;

 private:
  int start() {
    db.seed(DEFAULT_DATA_DIR);
    registerRoutes(server, db);
    int bound = server.bind_to_any_port("127.0.0.1");
    thread = std::thread([this] { server.listen_after_bind(); });
    server.wait_until_ready();
    return bound;
  }
};

// The URL of a student's first plan, the "Main plan" sign-up made.
static std::string mainPlanUrl(httplib::Client& c) {
  json plans = body(c.Get("/api/me/plans"));
  int id = plans.empty() ? 0 : plans[0].value("planId", 0);
  return "/api/me/plans/" + std::to_string(id);
}

static void signUpAna(TestServer& api) {
  auto res = post(api.client, "/api/signup", {{"email", "ana@scu.edu"}, {"password", "correct horse"}, {"startYear", 2025}});
  CHECK(status(res) == 201);
}

// Alice, logged in, with five courses (18 units in Year 1 Fall) in her "Main plan".
static std::unique_ptr<httplib::Client> aliceWithFiveCourses(TestServer& api) {
  auto alice = api.newStudent("alice@scu.edu");
  auto res = alice->Put(mainPlanUrl(*alice), R"({"courses": [
    {"code": "CSCI 10", "quarter": 0, "status": "planned"},
    {"code": "CSCI 60", "quarter": 0, "status": "planned"},
    {"code": "MATH 11", "quarter": 0, "status": "planned"},
    {"code": "MATH 12", "quarter": 0, "status": "planned"},
    {"code": "MATH 13", "quarter": 1, "status": "planned"}
  ]})", "application/json");
  CHECK(status(res) == 200);
  return alice;
}

static std::string planUrl(int id) { return "/api/me/plans/" + std::to_string(id); }

static httplib::Result postPlan(httplib::Client& c, const json& b) {
  return c.Post("/api/me/plans", b.dump(), "application/json");
}

static httplib::Result patchPlan(httplib::Client& c, int id, const json& b) {
  return c.Patch(planUrl(id), b.dump(), "application/json");
}

static httplib::Result putPlan(httplib::Client& c, const std::string& url, const std::string& b) {
  return c.Put(url, b, "application/json");
}

static httplib::Result patchMe(httplib::Client& c, const json& b) {
  return c.Patch("/api/me", b.dump(), "application/json");
}

// Alice with three plans, oldest first: her "Main plan" with five courses, a "What if I study
// abroad" copy of it with emphasis 2, and an empty "Blank" plan. The plan tests share this so
// each can check one thing.
class AliceWithThreePlans {
 public:
  AliceWithThreePlans() : alice(aliceWithFiveCourses(api)) {
    mainPlan = body(alice->Get(mainPlanUrl(*alice)));
    mainId = mainPlan.value("planId", 0);
    auto created = postPlan(*alice, {{"name", "  What if I study abroad "}, {"programId", 2}, {"copyFrom", mainId}});
    CHECK(status(created) == 201);
    copy = body(created);
    copyId = copy.value("planId", 0);
    auto blank = postPlan(*alice, {{"name", "Blank"}});
    CHECK(status(blank) == 201);
    empty = body(blank);
    emptyId = empty.value("planId", 0);
  }

  TestServer api;
  std::unique_ptr<httplib::Client> alice;
  json mainPlan;
  json copy;
  json empty;
  int mainId = 0;
  int copyId = 0;
  int emptyId = 0;
};

// Quinn started in Fall 2024, so Year 1 and Year 2 (quarters 0 to 5) have ended. Her main
// plan has results in Year 1 and CSCI 61 still planned in Year 2 Winter. "Abroad" is a
// "what if" plan with a different past and a later course of its own. Alice is another
// student, there to show confirming doesn't touch anyone else.
class QuinnWithTwoPlans {
 public:
  QuinnWithTwoPlans() : alice(aliceWithFiveCourses(api)), quinn(api.newStudent("quinn@scu.edu")) {
    alicePlan = mainPlanUrl(*alice);
    CHECK(body(quinn->Get("/api/me"))["confirmedThrough"].is_null());
    mainUrl = mainPlanUrl(*quinn);
    mainId = body(quinn->Get(mainUrl)).value("planId", 0);
    CHECK(status(putPlan(*quinn, mainUrl, R"({"courses": [
      {"code": "CSCI 10", "quarter": 0, "status": "completed"},
      {"code": "MATH 11", "quarter": 0, "status": "failed"},
      {"code": "CSCI 60", "quarter": 1, "status": "completed"},
      {"code": "MATH 11", "quarter": 1, "status": "completed"},
      {"code": "CSCI 61", "quarter": 4, "status": "planned"}
    ]})")) == 200);
    mainBefore = body(quinn->Get(mainUrl));

    abroadId = body(postPlan(*quinn, {{"name", "Abroad"}})).value("planId", 0);
    abroadUrl = planUrl(abroadId);
    CHECK(status(putPlan(*quinn, abroadUrl, R"({"courses": [
      {"code": "CHEM 11", "quarter": 0, "status": "planned"},
      {"code": "CSCI 60", "quarter": 1, "status": "planned"},
      {"code": "CSCI 62", "quarter": 6, "status": "planned"}
    ]})")) == 200);
    abroadSaved = body(quinn->Get(abroadUrl))["lastSaved"];
  }

  // Confirms through Year 1 Winter, for tests that start from there.
  void confirmYearOneWinter() { CHECK(status(patchMe(*quinn, {{"confirmedThrough", 1}, {"planId", mainId}})) == 200); }

  TestServer api;
  std::unique_ptr<httplib::Client> alice;
  std::unique_ptr<httplib::Client> quinn;
  std::string alicePlan;
  std::string mainUrl;
  std::string abroadUrl;
  std::string abroadSaved;
  json mainBefore;
  int mainId = 0;
  int abroadId = 0;
};


static void testCourses() {
  TestServer api;
  auto res = api.client.Get("/api/courses");
  CHECK(status(res) == 200);
  json courses = body(res);
  CHECK(courses.size() == 70);
  json csci10, csci61, csci62, engl2a;
  for (auto& c : courses) {
    if (c["code"] == "CSCI 10") csci10 = c;
    if (c["code"] == "CSCI 61") csci61 = c;
    if (c["code"] == "CSCI 62") csci62 = c;
    if (c["code"] == "ENGL 2A") engl2a = c;
  }
  CHECK(csci10["prerequisites"] == json::array());
  CHECK(csci61["units"] == 4);
  CHECK(csci61["prerequisites"] == json::parse(R"([["CSCI 60"]])"));
  CHECK(csci61["title"] == "Data Structures");
  // Every group is needed; any one course in a group meets it.
  CHECK(csci62["prerequisites"] == json::parse(R"([["CSCI 60"], ["CSCI 61", "CSEN 79"]])"));
  // Core classes from outside CS are courses like any other.
  CHECK(engl2a["title"] == "Critical Thinking & Writing II");
  CHECK(engl2a["units"] == 4);
  CHECK(engl2a["prerequisites"] == json::parse(R"([["ENGL 1A"]])"));
}

static void testRequirements() {
  TestServer api;
  // GET /api/requirements: count defaults to every listed course.
  auto res = api.client.Get("/api/requirements");
  CHECK(status(res) == 200);
  json reqs = body(res);
  CHECK(reqs.size() == 33);
  CHECK(reqs[0]["requirementId"] == 1);
  CHECK(reqs[0]["courses"] == json::parse(R"(["CSCI 10", "CSCI 60", "CSCI 61", "CSCI 62"])"));
  CHECK(reqs[0]["count"] == 4);
  CHECK(reqs[2]["count"] == 1);
  CHECK(reqs[6]["count"] == 2);
  // Each requirement names its program and that program's kind: the major (1), Software
  // (2), ..., the Core (6).
  CHECK(reqs[0]["programId"] == 1);
  CHECK(reqs[0]["programKind"] == "major");
  CHECK(reqs[6]["programId"] == 2);
  CHECK(reqs[6]["programKind"] == "emphasis");
  CHECK(reqs[0]["units"].is_null());
  // A Core area lists the classes that meet it; any one of them does.
  json core = reqs[13];
  CHECK(core["description"] == "Core: Critical Thinking & Writing 1");
  CHECK(core["programId"] == 6);
  CHECK(core["programKind"] == "core");
  CHECK(core["courses"] == json::parse(R"(["ENGL 1A"])"));
  CHECK(core["count"] == 1);
  // A Pathway is four courses and at least 16 units, met only with credit.
  CHECK(reqs.back()["programKind"] == "core");
  CHECK(reqs.back()["courses"] == json::array());
  CHECK(reqs.back()["count"] == 4);
  CHECK(reqs.back()["units"] == 16);
}

static void testSignUp() {
  TestServer api;
  // Sign up: creates the account, logs it in and returns the email and start year.
  {
    auto res = post(api.client, "/api/signup",
                    {{"email", "  Ana@SCU.edu "}, {"password", "correct horse"}, {"startYear", 2025}});
    CHECK(status(res) == 201);
    CHECK(body(res) == json::parse(R"({"email": "ana@scu.edu", "startYear": 2025})"));
    std::string setCookie = res ? res->get_header_value("Set-Cookie") : "";
    CHECK(setCookie.rfind("session=", 0) == 0);
    CHECK(setCookie.find("HttpOnly") != std::string::npos);
    CHECK(setCookie.find("SameSite=Lax") != std::string::npos);
    CHECK(sessionCookie(res).size() == std::string("session=").size() + 64);

    // The cookie works for /api/me.
    auto me = api.client.Get("/api/me", {{"Cookie", sessionCookie(res)}});
    CHECK(status(me) == 200);
    CHECK(body(me)["email"] == "ana@scu.edu");

    // The password is stored hashed, never as plain text.
    auto login = api.db.findStudentByEmail("ana@scu.edu");
    CHECK(login && login->passwordHash != "correct horse");
    CHECK(login && login->passwordHash.rfind("$argon2id$", 0) == 0);
  }

  // The same email can't sign up twice, whatever its case.
  {
    auto res = post(api.client, "/api/signup",
                    {{"email", "ANA@scu.edu"}, {"password", "another password"}, {"startYear", 2025}});
    CHECK(status(res) == 409);
    CHECK(res && res->get_header_value("Set-Cookie").empty());
  }

  // Bad sign-ups are 400s and don't create an account.
  {
    const char* bad[] = {
        "not json",
        R"([])",
        R"({"password": "correct horse", "startYear": 2025})",
        R"({"email": "noat.example.com", "password": "correct horse", "startYear": 2025})",
        R"({"email": "nodot@example", "password": "correct horse", "startYear": 2025})",
        R"({"email": "short@example.com", "password": "1234567", "startYear": 2025})",
        R"({"email": "noyear@example.com", "password": "correct horse"})",
        R"({"email": "textyear@example.com", "password": "correct horse", "startYear": "2025"})",
        R"({"email": "oldyear@example.com", "password": "correct horse", "startYear": 1999})",
        R"({"email": "lateyear@example.com", "password": "correct horse", "startYear": 2101})",
        R"({"email": "", "password": "correct horse", "startYear": 2025})",
        R"({"email": "nopw@example.com", "password": "", "startYear": 2025})",
        R"({"email": "a@.", "password": "correct horse", "startYear": 2025})",
        R"({"email": "a@b.c;x", "password": "correct horse", "startYear": 2025})",
        R"({"email": "a,b@c.d", "password": "correct horse", "startYear": 2025})",
        R"({"email": "a@@b.cd", "password": "correct horse", "startYear": 2025})",
        R"({"email": "a@b..cd", "password": "correct horse", "startYear": 2025})",
        R"({"email": "a@b.cd.", "password": "correct horse", "startYear": 2025})",
        R"({"email": "nul@example.com\u0000", "password": "correct horse", "startYear": 2025})",
    };
    for (const char* bad_body : bad) {
      auto res = api.client.Post("/api/signup", bad_body, "application/json");
      if (status(res) != 400) std::cerr << "Expected 400 for sign-up: " << bad_body << "\n";
      CHECK(status(res) == 400);
    }
    CHECK(!api.db.findStudentByEmail("short@example.com"));

    // Too long: an email over 254 characters, or a password over 256.
    std::string longEmail = std::string(250, 'a') + "@b.cd";
    CHECK(status(post(api.client, "/api/signup", {{"email", longEmail}, {"password", "correct horse"}, {"startYear", 2025}})) == 400);
    CHECK(status(post(api.client, "/api/signup",
                      {{"email", "longpw@example.com"}, {"password", std::string(257, 'x')}, {"startYear", 2025}})) == 400);
    CHECK(!api.db.findStudentByEmail("longpw@example.com"));

    // The limits themselves are fine: a password of 8 or of 256 characters, and the first
    // and last start years.
    CHECK(status(post(api.client, "/api/signup",
                      {{"email", "pw8@example.com"}, {"password", std::string(8, 'x')}, {"startYear", 2000}})) == 201);
    CHECK(status(post(api.client, "/api/signup",
                      {{"email", "pw256@example.com"}, {"password", std::string(256, 'x')}, {"startYear", 2100}})) == 201);

    // Only ASCII emails, since only ASCII letters are lowercased: "ÉA@" and "éa@" would
    // otherwise be two accounts.
    for (const char* email : {"\xC3\x89" "a@example.com", "\xC3\xA9" "a@example.com", "ana@ex\xC3\xA4mple.com"}) {
      auto res = post(api.client, "/api/signup", {{"email", email}, {"password", "correct horse"}, {"startYear", 2025}});
      CHECK(status(res) == 400);
      CHECK(body(res)["error"] == "Enter a valid email address");
    }
  }
}

static void testAuthNeedsJson() {
  TestServer api;
  signUpAna(api);

  // Login and sign-up only accept JSON, so a form on another site can't log a visitor in.
  auto signup = api.client.Post("/api/signup", R"({"email": "form@example.com", "password": "correct horse", "startYear": 2025})",
                            "text/plain");
  CHECK(status(signup) == 400);
  CHECK(body(signup)["error"] == "Content-Type must be application/json");
  CHECK(!api.db.findStudentByEmail("form@example.com"));

  auto login = api.client.Post("/api/login", "email=ana%40scu.edu&password=correct+horse", "application/x-www-form-urlencoded");
  CHECK(status(login) == 400);
  CHECK(login && login->get_header_value("Set-Cookie").empty());
  auto plainLogin = api.client.Post("/api/login", R"({"email": "ana@scu.edu", "password": "correct horse"})", "text/plain");
  CHECK(status(plainLogin) == 400);

  // The media type must be exactly application/json, in any case, with or without parameters.
  const std::string anaLogin = R"({"email": "ana@scu.edu", "password": "correct horse"})";
  CHECK(status(api.client.Post("/api/login", anaLogin, "application/jsonp")) == 400);
  CHECK(status(api.client.Post("/api/login", anaLogin, "application/json-patch+json")) == 400);
  CHECK(status(api.client.Post("/api/login", anaLogin, "Application/JSON")) == 200);
  CHECK(status(api.client.Post("/api/login", anaLogin, "application/json ; charset=utf-8")) == 200);
}

static void testLogin() {
  TestServer api;
  signUpAna(api);

  // Login: right password works, a wrong password or unknown email is a 401 with the same message.
  auto res = post(api.client, "/api/login", {{"email", "ana@scu.edu"}, {"password", "correct horse"}});
  CHECK(status(res) == 200);
  CHECK(body(res) == json::parse(R"({"email": "ana@scu.edu", "startYear": 2025})"));
  CHECK(status(api.client.Get("/api/me", {{"Cookie", sessionCookie(res)}})) == 200);

  // Email case and spaces don't matter at login either.
  CHECK(status(post(api.client, "/api/login", {{"email", " ANA@scu.edu"}, {"password", "correct horse"}})) == 200);

  auto wrong = post(api.client, "/api/login", {{"email", "ana@scu.edu"}, {"password", "Correct horse"}});
  CHECK(status(wrong) == 401);
  CHECK(body(wrong)["error"] == "Wrong email or password");
  CHECK(wrong && wrong->get_header_value("Set-Cookie").empty());

  auto unknown = post(api.client, "/api/login", {{"email", "nobody@scu.edu"}, {"password", "correct horse"}});
  CHECK(status(unknown) == 401);
  CHECK(body(unknown)["error"] == "Wrong email or password");

  CHECK(status(api.client.Post("/api/login", "{}", "application/json")) == 400);

  // A password over 256 characters is just a wrong password.
  CHECK(status(post(api.client, "/api/login", {{"email", "ana@scu.edu"}, {"password", std::string(300, 'x')}})) == 401);

  // Logging in again from the same browser ends the session it had before.
  auto first = post(api.client, "/api/login", {{"email", "ana@scu.edu"}, {"password", "correct horse"}});
  std::string firstCookie = sessionCookie(first);
  auto again = api.client.Post("/api/login", {{"Cookie", firstCookie}},
                           R"({"email": "ana@scu.edu", "password": "correct horse"})", "application/json");
  CHECK(status(again) == 200);
  CHECK(status(api.client.Get("/api/me", {{"Cookie", firstCookie}})) == 401);
  CHECK(status(api.client.Get("/api/me", {{"Cookie", sessionCookie(again)}})) == 200);

  // So does signing up from it.
  auto signup = api.client.Post("/api/signup", {{"Cookie", sessionCookie(again)}},
                            R"({"email": "ana.two@scu.edu", "password": "correct horse", "startYear": 2025})",
                            "application/json");
  CHECK(status(signup) == 201);
  CHECK(status(api.client.Get("/api/me", {{"Cookie", sessionCookie(again)}})) == 401);
  CHECK(body(api.client.Get("/api/me", {{"Cookie", sessionCookie(signup)}}))["email"] == "ana.two@scu.edu");
}

static void testSessions() {
  TestServer api;
  signUpAna(api);

  // Without a valid session, /api/me is a 401 (the plan routes are checked below).
  {
    CHECK(status(api.client.Get("/api/me")) == 401);
    CHECK(status(api.client.Get("/api/me", {{"Cookie", "session=not-a-real-token"}})) == 401);
    CHECK(status(api.client.Get("/api/me", {{"Cookie", "session="}})) == 401);
  }

  // An expired session is a 401, even though the token exists.
  {
    int studentId = api.db.findStudentByEmail("ana@scu.edu")->studentId;
    std::string token = auth::newRandomToken();
    api.db.createSession(token, studentId, -1);
    CHECK(status(api.client.Get("/api/me", {{"Cookie", "session=" + token}})) == 401);
    CHECK(status(api.client.Get("/api/me/plans", {{"Cookie", "session=" + token}})) == 401);

    // The cookie is found among other cookies.
    std::string fresh = auth::newRandomToken();
    api.db.createSession(fresh, studentId, 60);
    CHECK(status(api.client.Get("/api/me", {{"Cookie", "theme=dark; session=" + fresh + "; other=1"}})) == 200);
  }

  // Logout ends the session and clears the cookie.
  {
    auto res = post(api.client, "/api/login", {{"email", "ana@scu.edu"}, {"password", "correct horse"}});
    std::string cookie = sessionCookie(res);
    CHECK(status(api.client.Get("/api/me", {{"Cookie", cookie}})) == 200);

    auto out = api.client.Post("/api/logout", {{"Cookie", cookie}}, "", "application/json");
    CHECK(status(out) == 204);
    CHECK(out && out->get_header_value("Set-Cookie").find("Max-Age=0") != std::string::npos);
    CHECK(status(api.client.Get("/api/me", {{"Cookie", cookie}})) == 401);

    // Logging out again, or without a cookie, is fine.
    CHECK(status(api.client.Post("/api/logout", {{"Cookie", cookie}}, "", "application/json")) == 204);
    CHECK(status(api.client.Post("/api/logout", "", "application/json")) == 204);
  }
}

// Sign-up makes an empty "Main plan" with no emphasis, so there's always a plan.
static void testSignUpMakesMainPlan() {
  TestServer api;
  auto alice = api.newStudent("alice@scu.edu");
  json plans = body(alice->Get("/api/me/plans"));
  CHECK(plans.size() == 1);
  CHECK(plans[0]["name"] == "Main plan");
  CHECK(plans[0]["programId"].is_null());
  json plan = body(alice->Get(mainPlanUrl(*alice)));
  CHECK(plan["courses"].empty());
  CHECK(plans[0]["planId"] == plan["planId"]);
}

// The old routes are gone: the frontend uses /api/me/plans/:planId.
static void testOldPlanRoutesGone() {
  TestServer api;
  auto alice = api.newStudent("alice@scu.edu");
  CHECK(status(alice->Get("/api/me/plan")) == 404);
  CHECK(status(putPlan(*alice, "/api/me/plan", R"({"courses": []})")) == 404);
  CHECK(status(alice->Get("/api/plans/1")) == 404);
  CHECK(status(putPlan(*alice, "/api/plans/1", R"({"courses": []})")) == 404);
}

// PUT then GET returns the courses in the order they were added within each quarter.
static void testSavePlanRoundTrip() {
  TestServer api;
  auto alice = api.newStudent("alice@scu.edu");
  const std::string alicePlan = mainPlanUrl(*alice);
  auto res = putPlan(*alice, alicePlan, R"({"courses": [
    {"code": "CSCI 60", "quarter": 1, "status": "planned"},
    {"code": "CSCI 10", "quarter": 0, "status": "completed"},
    {"code": "MATH 11", "quarter": 0, "status": "planned"}
  ]})");
  CHECK(status(res) == 200);
  json saved = body(res);
  CHECK(saved["planId"].is_number_integer());
  CHECK(saved["lastSaved"].is_string());

  auto got = alice->Get(alicePlan);
  CHECK(status(got) == 200);
  json plan = body(got);
  CHECK(plan["lastSaved"] == saved["lastSaved"]);
  CHECK(plan["courses"] == json::parse(R"([
    {"code": "CSCI 10", "quarter": 0, "status": "completed"},
    {"code": "MATH 11", "quarter": 0, "status": "planned"},
    {"code": "CSCI 60", "quarter": 1, "status": "planned"}
  ])"));
}

static void testSavePlanReplaces() {
  TestServer api;
  auto alice = api.newStudent("alice@scu.edu");
  const std::string alicePlan = mainPlanUrl(*alice);
  putPlan(*alice, alicePlan, R"({"courses": [{"code": "CSCI 10", "quarter": 0, "status": "planned"}]})");
  putPlan(*alice, alicePlan, R"({"courses": [{"code": "CSCI 61", "quarter": 3, "status": "planned"}]})");
  json plan = body(alice->Get(alicePlan));
  CHECK(plan["courses"].size() == 1);
  CHECK(plan["courses"][0]["code"] == "CSCI 61");

  CHECK(status(putPlan(*alice, alicePlan, R"({"courses": []})")) == 200);
  CHECK(body(alice->Get(alicePlan))["courses"].empty());
}

// Bad bodies are 400s, and a rejected save doesn't change the plan.
static void testSavePlanRejectsBadBodies() {
  TestServer api;
  auto alice = api.newStudent("alice@scu.edu");
  const std::string alicePlan = mainPlanUrl(*alice);
  putPlan(*alice, alicePlan, R"({"courses": [{"code": "CSCI 10", "quarter": 0, "status": "planned"}]})");
  const char* bad[] = {
      "not json",
      R"([])",
      R"({})",
      R"({"courses": "CSCI 10"})",
      R"({"courses": [{"code": "CSCI 10", "quarter": 12, "status": "planned"}]})",
      R"({"courses": [{"code": "CSCI 10", "quarter": -1, "status": "planned"}]})",
      R"({"courses": [{"code": "CSCI 10", "quarter": 4294967296, "status": "planned"}]})",
      R"({"courses": [{"code": "CSCI 10", "quarter": 0, "status": "done"}]})",
      R"({"courses": [{"code": "CSCI 10", "quarter": "0", "status": "planned"}]})",
      R"({"courses": [{"code": "FAKE 1", "quarter": 0, "status": "planned"}]})",
      R"({"courses": [{"code": "CSCI 10", "quarter": 0, "status": "planned"},
                      {"code": "CSCI 10", "quarter": 1, "status": "planned"}]})",
      // Retakes: only after a failed attempt, and only in a later quarter.
      R"({"courses": [{"code": "CSCI 10", "quarter": 0, "status": "completed"},
                      {"code": "CSCI 10", "quarter": 1, "status": "planned"}]})",
      R"({"courses": [{"code": "CSCI 10", "quarter": 0, "status": "failed"},
                      {"code": "CSCI 10", "quarter": 0, "status": "planned"}]})",
      R"({"courses": [{"code": "CSCI 10", "quarter": 1, "status": "failed"},
                      {"code": "CSCI 10", "quarter": 0, "status": "planned"}]})",
      R"({"courses": [{"code": "CSCI 10", "quarter": 0, "status": "planned"},
                      {"code": "CSCI 10", "quarter": 1, "status": "failed"}]})",
      // A failed course still counts toward its quarter's 25 units (5 + 5 + 5 + 4 + 4 + 4).
      R"({"courses": [{"code": "CSCI 10", "quarter": 0, "status": "failed"},
                      {"code": "CSCI 60", "quarter": 0, "status": "planned"},
                      {"code": "CSCI 161", "quarter": 0, "status": "planned"},
                      {"code": "MATH 11", "quarter": 0, "status": "planned"},
                      {"code": "MATH 12", "quarter": 0, "status": "planned"},
                      {"code": "MATH 13", "quarter": 0, "status": "planned"}]})",
  };
  for (const char* bad_body : bad) {
    auto res = putPlan(*alice, alicePlan, bad_body);
    if (status(res) != 400) std::cerr << "Expected 400 for: " << bad_body << "\n";
    CHECK(status(res) == 400);
  }
  // A valid body that isn't sent as JSON.
  CHECK(status(alice->Put(alicePlan, R"({"courses": []})", "text/plain")) == 400);
  json plan = body(alice->Get(alicePlan));
  CHECK(plan["courses"].size() == 1);
}

// A failed course can be retaken in a later quarter, more than once, and every attempt is
// saved with its status. Rows can come in any order.
static void testSavePlanRetakes() {
  TestServer api;
  auto alice = api.newStudent("alice@scu.edu");
  const std::string alicePlan = mainPlanUrl(*alice);
  auto res = putPlan(*alice, alicePlan, R"({"courses": [
    {"code": "CSCI 10", "quarter": 2, "status": "planned"},
    {"code": "CSCI 10", "quarter": 0, "status": "failed"},
    {"code": "CSCI 10", "quarter": 1, "status": "failed"}
  ]})");
  CHECK(status(res) == 200);
  json retakes = json::parse(R"([
    {"code": "CSCI 10", "quarter": 0, "status": "failed"},
    {"code": "CSCI 10", "quarter": 1, "status": "failed"},
    {"code": "CSCI 10", "quarter": 2, "status": "planned"}
  ])");
  CHECK(body(alice->Get(alicePlan))["courses"] == retakes);

  // Copying the plan copies every attempt, and deleting the copy leaves the original.
  int mainId = body(alice->Get(alicePlan))["planId"];
  auto copy = postPlan(*alice, {{"name", "Copy"}, {"copyFrom", mainId}});
  CHECK(status(copy) == 201);
  int copyId = body(copy)["planId"];
  CHECK(body(alice->Get(planUrl(copyId)))["courses"] == retakes);
  CHECK(status(alice->Delete(planUrl(copyId))) == 204);
  CHECK(body(alice->Get(alicePlan))["courses"] == retakes);
}

// A quarter can have at most 25 units, the same limit as the app: over SCU's usual 19 is an
// overload, which a student can get approved.
static void testSavePlanUnitLimit() {
  TestServer api;
  auto alice = api.newStudent("alice@scu.edu");
  const std::string alicePlan = mainPlanUrl(*alice);
  auto res = putPlan(*alice, alicePlan, R"({"courses": [
    {"code": "CSCI 10", "quarter": 0, "status": "planned"},
    {"code": "CSCI 60", "quarter": 0, "status": "planned"},
    {"code": "MATH 11", "quarter": 0, "status": "planned"},
    {"code": "MATH 12", "quarter": 0, "status": "planned"},
    {"name": "Overload", "units": 7, "quarter": 0, "status": "planned"},
    {"code": "MATH 13", "quarter": 1, "status": "planned"}
  ]})");
  CHECK(status(res) == 200);  // exactly 25 units in Year 1 Fall

  res = putPlan(*alice, alicePlan, R"({"courses": [
    {"code": "CSCI 10", "quarter": 0, "status": "planned"},
    {"code": "CSCI 60", "quarter": 0, "status": "planned"},
    {"code": "MATH 11", "quarter": 0, "status": "planned"},
    {"code": "MATH 12", "quarter": 0, "status": "planned"},
    {"name": "Overload", "units": 7, "quarter": 0, "status": "planned"},
    {"code": "MATH 13", "quarter": 0, "status": "planned"}
  ]})");
  CHECK(status(res) == 400);
  CHECK(body(res)["error"] == "Year 1 Fall can't have more than 25 units");
  CHECK(body(alice->Get(alicePlan))["courses"].size() == 6);  // unchanged
}

// One student can't see or change another's plan.
static void testSavePlanOnlyOwnPlan() {
  TestServer api;
  auto alice = aliceWithFiveCourses(api);
  const std::string alicePlan = mainPlanUrl(*alice);
  auto bob = api.newStudent("bob@scu.edu");
  const std::string bobPlan = mainPlanUrl(*bob);
  CHECK(bobPlan != alicePlan);
  CHECK(body(bob->Get(bobPlan))["courses"].empty());  // Bob gets his own empty plan, not Alice's
  CHECK(status(bob->Get(alicePlan)) == 404);

  auto res = putPlan(*bob, bobPlan, R"({"courses": [{"code": "CHEM 11", "quarter": 5, "status": "planned"}]})");
  CHECK(status(res) == 200);
  CHECK(body(res)["planId"] != body(alice->Get(alicePlan))["planId"]);
  CHECK(body(bob->Get(bobPlan))["courses"].size() == 1);
  CHECK(body(alice->Get(alicePlan))["courses"].size() == 5);  // Alice's plan is unchanged
}

static void testPlansNeedLogin() {
  TestServer api;
  CHECK(status(api.client.Get("/api/me/plans")) == 401);
  CHECK(status(api.client.Post("/api/me/plans", R"({"name": "x"})", "application/json")) == 401);
  CHECK(status(api.client.Get("/api/me/plans/1")) == 401);
  CHECK(status(api.client.Put("/api/me/plans/1", R"({"courses": []})", "application/json")) == 401);
  CHECK(status(api.client.Patch("/api/me/plans/1", R"({"name": "x"})", "application/json")) == 401);
  CHECK(status(api.client.Delete("/api/me/plans/1")) == 401);
}

// Alice's first plan is named "Main plan", with no emphasis.
static void testPlanList() {
  TestServer api;
  auto alice = aliceWithFiveCourses(api);
  json mainPlan = body(alice->Get(mainPlanUrl(*alice)));
  int mainId = mainPlan["planId"];
  auto list = alice->Get("/api/me/plans");
  CHECK(status(list) == 200);
  CHECK(body(list).size() == 1);
  CHECK(body(list)[0] == json({{"planId", mainId}, {"name", "Main plan"}, {"programId", nullptr},
                               {"lastSaved", mainPlan["lastSaved"]}, {"shared", false}}));
  CHECK(mainPlan["courses"].size() == 5);
}

// A "what if" copy: trimmed name, an emphasis, and the same courses as the plan it copies.
static void testCreatePlanCopy() {
  TestServer api;
  auto alice = aliceWithFiveCourses(api);
  json mainPlan = body(alice->Get(mainPlanUrl(*alice)));
  int mainId = mainPlan["planId"];
  auto created = postPlan(*alice, {{"name", "  What if I study abroad "}, {"programId", 2}, {"copyFrom", mainId}});
  CHECK(status(created) == 201);
  json copy = body(created);
  int copyId = copy.value("planId", 0);
  CHECK(copyId != mainId);
  CHECK(copy["name"] == "What if I study abroad");
  CHECK(copy["programId"] == 2);
  CHECK(copy["shared"] == false);
  CHECK(body(alice->Get(planUrl(copyId)))["courses"] == mainPlan["courses"]);
  CHECK(body(alice->Get("/api/me/plans")).size() == 2);
}

// Without copyFrom or programId: an empty plan with no emphasis. Oldest plan first in the list.
static void testCreateEmptyPlan() {
  AliceWithThreePlans plans;
  CHECK(plans.empty["programId"] == nullptr);
  CHECK(body(plans.alice->Get(planUrl(plans.emptyId)))["courses"].empty());
  json all = body(plans.alice->Get("/api/me/plans"));
  CHECK(all.size() == 3 && all[0]["planId"] == plans.mainId && all[2]["planId"] == plans.emptyId);
}

// A 60-character name is fine, counting each UTF-8 character once.
static void testPlanNameLength() {
  TestServer api;
  auto alice = api.newStudent("alice@scu.edu");
  std::string sixty;
  for (int i = 0; i < 60; ++i) sixty += "\xC3\xA9";  // é
  auto longName = postPlan(*alice, {{"name", sixty}});
  CHECK(status(longName) == 201);
  CHECK(status(alice->Delete(planUrl(body(longName).value("planId", 0)))) == 204);
}

// Bad bodies are 400s and create nothing.
static void testCreatePlanRejectsBadBodies() {
  AliceWithThreePlans plans;
  auto& alice = *plans.alice;
  const json badPlans[] = {
      json::object(),
      {{"name", ""}},
      {{"name", "   "}},
      {{"name", 5}},
      {{"name", std::string(61, 'x')}},
      {{"name", "x"}, {"programId", 1}},    // the major, not an emphasis
      {{"name", "x"}, {"programId", 999}},  // no such program
      {{"name", "x"}, {"programId", "2"}},
      {{"name", "x"}, {"programId", 4294967298LL}},
      {{"name", "x"}, {"copyFrom", "1"}},
      // Control characters, even inside an otherwise fine name.
      {{"name", std::string("a\0b", 3)}},
      {{"name", "Tab\there"}},
      {{"name", "Line\nbreak"}},
      {{"name", "Delete\x7f"}},
  };
  for (const auto& bad : badPlans) {
    auto res = postPlan(alice, bad);
    if (status(res) != 400) std::cerr << "Expected 400 for POST /api/me/plans: " << bad.dump() << "\n";
    CHECK(status(res) == 400);
  }
  CHECK(body(postPlan(alice, {{"name", "Tab\there"}}))["error"] == "Plan name can't contain control characters");
  CHECK(status(alice.Post("/api/me/plans", R"({"name": "x"})", "text/plain")) == 400);
  CHECK(body(alice.Get("/api/me/plans")).size() == 3);
}

// Trimmed like JavaScript's trim(), which the frontend uses: a name of only Unicode spaces
// (no-break space, ideographic space, ...) is empty, and they're trimmed off the ends.
static void testPlanNameTrimsUnicodeSpaces() {
  AliceWithThreePlans plans;
  auto& alice = *plans.alice;
  for (const char* blank : {"\xC2\xA0", "\xE3\x80\x80", "\xC2\xA0 \xE2\x80\x83\xE2\x80\xA8\xEF\xBB\xBF"}) {
    auto res = postPlan(alice, {{"name", blank}});
    CHECK(status(res) == 400);
    CHECK(body(res)["error"] == "Plan name can't be empty");
    CHECK(status(patchPlan(alice, plans.copyId, {{"name", blank}})) == 400);
  }
  auto spaced = postPlan(alice, {{"name", "\xE3\x80\x80Spaced\xC2\xA0\xE2\x80\xAF"}});
  CHECK(status(spaced) == 201);
  CHECK(body(spaced)["name"] == "Spaced");
  CHECK(status(alice.Delete(planUrl(body(spaced).value("planId", 0)))) == 204);
}

// PATCH renames and changes the emphasis, each on its own; null clears the emphasis.
static void testPatchPlan() {
  AliceWithThreePlans plans;
  auto& alice = *plans.alice;
  const int copyId = plans.copyId;
  auto renamed = patchPlan(alice, copyId, {{"name", "Abroad in spring"}});
  CHECK(status(renamed) == 200);
  CHECK(body(renamed)["name"] == "Abroad in spring");
  CHECK(body(renamed)["programId"] == 2);
  auto cleared = patchPlan(alice, copyId, {{"programId", nullptr}});
  CHECK(body(cleared)["programId"] == nullptr);
  CHECK(body(cleared)["name"] == "Abroad in spring");
  CHECK(body(patchPlan(alice, copyId, {{"programId", 2}}))["programId"] == 2);
  CHECK(status(patchPlan(alice, copyId, json::object())) == 200);
  CHECK(status(patchPlan(alice, copyId, {{"name", ""}})) == 400);
  CHECK(status(patchPlan(alice, copyId, {{"name", std::string("a\0b", 3)}})) == 400);
  CHECK(status(patchPlan(alice, copyId, {{"programId", 1}})) == 400);
  CHECK(status(alice.Patch(planUrl(copyId), R"({"name": "Plain text"})", "text/plain")) == 400);
  CHECK(body(alice.Get("/api/me/plans"))[1]["name"] == "Abroad in spring");  // unchanged by the 400s
}

// PUT saves one plan and leaves the others alone.
static void testPutSavesOnePlan() {
  AliceWithThreePlans plans;
  auto& alice = *plans.alice;
  auto saved = putPlan(alice, planUrl(plans.copyId), R"({"courses": [{"code": "CHEM 11", "quarter": 2, "status": "planned"}]})");
  CHECK(status(saved) == 200);
  CHECK(body(saved)["planId"] == plans.copyId);
  CHECK(body(alice.Get(planUrl(plans.copyId)))["courses"].size() == 1);
  CHECK(body(alice.Get(planUrl(plans.mainId)))["courses"] == plans.mainPlan["courses"]);
  CHECK(status(putPlan(alice, planUrl(plans.copyId), R"({"courses": "nope"})")) == 400);
  CHECK(status(alice.Put(planUrl(plans.copyId), R"({"courses": []})", "text/plain")) == 400);
}

// Another student's plans are 404s, the same as plans that don't exist.
static void testOtherStudentsPlansNotFound() {
  AliceWithThreePlans plans;
  const int mainId = plans.mainId;
  auto carol = plans.api.newStudent("carol@scu.edu");
  json carolsPlans = body(carol->Get("/api/me/plans"));  // only her own "Main plan"
  CHECK(carolsPlans.size() == 1);
  CHECK(carolsPlans[0]["planId"] != mainId);
  CHECK(status(carol->Get(planUrl(mainId))) == 404);
  CHECK(status(putPlan(*carol, planUrl(mainId), R"({"courses": []})")) == 404);
  CHECK(status(patchPlan(*carol, mainId, {{"name", "Mine now"}})) == 404);
  CHECK(status(carol->Delete(planUrl(mainId))) == 404);
  CHECK(status(postPlan(*carol, {{"name", "Copy"}, {"copyFrom", mainId}})) == 404);
  CHECK(status(postPlan(*carol, {{"name", "Copy"}, {"copyFrom", 2147483648LL}})) == 404);
  CHECK(body(plans.alice->Get(planUrl(mainId))) == plans.mainPlan);  // untouched
}

// Ids that can't be a plan are 404s; leading zeros are the same number.
static void testPlanIdsInUrl() {
  AliceWithThreePlans plans;
  auto& alice = *plans.alice;
  CHECK(status(alice.Get("/api/me/plans/99999")) == 404);
  CHECK(status(alice.Get("/api/me/plans/99999999999999999999")) == 404);
  CHECK(status(alice.Get("/api/me/plans/abc")) == 404);
  CHECK(status(alice.Get("/api/me/plans/0")) == 404);
  CHECK(body(alice.Get("/api/me/plans/0000000" + std::to_string(plans.mainId))) == plans.mainPlan);
  CHECK(status(alice.Get("/api/me/plans/" + std::string(30, '0') + std::to_string(plans.mainId))) == 200);
  CHECK(status(alice.Get("/api/me/plans/2147483648")) == 404);
}

// DELETE removes a plan and its courses, but never the student's last plan.
static void testDeletePlan() {
  AliceWithThreePlans plans;
  auto& alice = *plans.alice;
  CHECK(status(alice.Delete(planUrl(plans.copyId))) == 204);
  CHECK(status(alice.Get(planUrl(plans.copyId))) == 404);
  CHECK(status(alice.Delete(planUrl(plans.copyId))) == 404);
  CHECK(status(alice.Delete(planUrl(plans.emptyId))) == 204);
  auto last = alice.Delete(planUrl(plans.mainId));
  CHECK(status(last) == 400);
  CHECK(body(last)["error"] == "You need at least one plan");
  CHECK(body(alice.Get("/api/me/plans")).size() == 1);
}

static void testPlanLimit() {
  TestServer api;
  // A student can have at most 20 plans, copies included.
  auto paz = api.newStudent("paz@scu.edu");
  auto create = [&](const json& b) { return paz->Post("/api/me/plans", b.dump(), "application/json"); };
  int mainId = body(paz->Get("/api/me/plans"))[0].value("planId", 0);
  for (int i = 2; i <= 20; ++i) CHECK(status(create({{"name", "Plan " + std::to_string(i)}})) == 201);
  auto tooMany = create({{"name", "Plan 21"}});
  CHECK(status(tooMany) == 400);
  CHECK(body(tooMany)["error"] == "You can have at most 20 plans");
  CHECK(status(create({{"name", "Copy"}, {"copyFrom", mainId}})) == 400);
  CHECK(body(paz->Get("/api/me/plans")).size() == 20);
  // Deleting one makes room again.
  CHECK(status(paz->Delete("/api/me/plans/" + std::to_string(mainId))) == 204);
  CHECK(status(create({{"name", "Plan 21"}})) == 201);
}

static void testCredits() {
  TestServer api;
  // GET /api/me/plans/:planId includes "credits", and PUT replaces them when it sends
  // "credits" and leaves them when it doesn't.
  auto rosa = api.newStudent("rosa@scu.edu");
  auto url = [](int id) { return "/api/me/plans/" + std::to_string(id); };
  auto putJson = [&](httplib::Client& c, int id, const json& b) { return c.Put(url(id), b.dump(), "application/json"); };
  int planId = body(rosa->Get("/api/me/plans"))[0].value("planId", 0);
  json courses = json::parse(R"([{"code": "CSCI 10", "quarter": 0, "status": "completed"}])");

  // A new plan has no credits.
  CHECK(body(rosa->Get(url(planId)))["credits"] == json::array());

  // Saved credits come back in the order they were sent. requirementId is optional and
  // defaults to null; descriptions are trimmed.
  json credits = json::parse(R"([
    {"kind": "ap", "description": "AP Calculus BC", "units": 8, "requirementId": 19},
    {"kind": "transfer", "description": "  English 1A at De Anza  ", "units": 4},
    {"kind": "abroad", "description": "Semester in Rome", "units": 12, "requirementId": null},
    {"kind": "core", "description": "Core: Cultures & Ideas", "units": 4, "requirementId": 16},
    {"kind": "elective", "description": "Elective units", "units": 60, "requirementId": null}
  ])");
  CHECK(status(putJson(*rosa, planId, {{"courses", courses}, {"credits", credits}})) == 200);
  json expected = json::parse(R"([
    {"kind": "ap", "description": "AP Calculus BC", "units": 8, "requirementId": 19, "courseCode": null},
    {"kind": "transfer", "description": "English 1A at De Anza", "units": 4, "requirementId": null, "courseCode": null},
    {"kind": "abroad", "description": "Semester in Rome", "units": 12, "requirementId": null, "courseCode": null},
    {"kind": "core", "description": "Core: Cultures & Ideas", "units": 4, "requirementId": 16, "courseCode": null},
    {"kind": "elective", "description": "Elective units", "units": 60, "requirementId": null, "courseCode": null}
  ])");
  json saved = body(rosa->Get(url(planId)));
  CHECK(saved["credits"] == expected);
  CHECK(saved["courses"] == courses);

  // A PUT without "credits" (what the app sends today) changes the courses and keeps them.
  CHECK(status(putJson(*rosa, planId, {{"courses", json::array()}})) == 200);
  saved = body(rosa->Get(url(planId)));
  CHECK(saved["credits"] == expected);
  CHECK(saved["courses"] == json::array());

  // A copied plan gets the credits too; changing the copy's credits leaves the original's.
  auto copy = rosa->Post("/api/me/plans", json{{"name", "What if"}, {"copyFrom", planId}}.dump(), "application/json");
  CHECK(status(copy) == 201);
  int copyId = body(copy).value("planId", 0);
  CHECK(body(rosa->Get(url(copyId)))["credits"] == expected);
  json one = json::parse(R"([{"kind": "ap", "description": "AP Physics C", "units": 4}])");
  CHECK(status(putJson(*rosa, copyId, {{"courses", json::array()}, {"credits", one}})) == 200);
  CHECK(body(rosa->Get(url(copyId)))["credits"].size() == 1);
  CHECK(body(rosa->Get(url(planId)))["credits"] == expected);
  // An empty plan doesn't copy anything.
  auto blank = rosa->Post("/api/me/plans", json{{"name", "Blank"}}.dump(), "application/json");
  CHECK(body(rosa->Get(url(body(blank).value("planId", 0))))["credits"] == json::array());

  // "credits": [] removes them all.
  CHECK(status(putJson(*rosa, copyId, {{"courses", json::array()}, {"credits", json::array()}})) == 200);
  CHECK(body(rosa->Get(url(copyId)))["credits"] == json::array());

  // Bad credits are 400s, and a rejected save changes neither the credits nor the courses.
  const char* bad[] = {
      R"({"courses": [], "credits": "nope"})",
      R"({"courses": [], "credits": null})",
      R"({"courses": [], "credits": [5]})",
      R"({"courses": [], "credits": [{"description": "x", "units": 4}]})",
      R"({"courses": [], "credits": [{"kind": "AP", "description": "x", "units": 4}]})",
      R"({"courses": [], "credits": [{"kind": "online", "description": "x", "units": 4}]})",
      R"({"courses": [], "credits": [{"kind": "ap", "units": 4}]})",
      R"({"courses": [], "credits": [{"kind": "ap", "description": "   ", "units": 4}]})",
      R"({"courses": [], "credits": [{"kind": "ap", "description": 7, "units": 4}]})",
      R"({"courses": [], "credits": [{"kind": "ap", "description": "x"}]})",
      R"({"courses": [], "credits": [{"kind": "ap", "description": "x", "units": 0}]})",
      R"({"courses": [], "credits": [{"kind": "ap", "description": "x", "units": 61}]})",
      R"({"courses": [], "credits": [{"kind": "ap", "description": "x", "units": -4}]})",
      R"({"courses": [], "credits": [{"kind": "ap", "description": "x", "units": 4.5}]})",
      R"({"courses": [], "credits": [{"kind": "ap", "description": "x", "units": "4"}]})",
      R"({"courses": [], "credits": [{"kind": "ap", "description": "x", "units": 4294967297}]})",
      R"({"courses": [], "credits": [{"kind": "ap", "description": "x", "units": 4, "requirementId": "2"}]})",
      R"({"courses": [], "credits": [{"kind": "ap", "description": "x", "units": 4, "requirementId": 99999}]})",
      R"({"courses": [], "credits": [{"kind": "ap", "description": "x", "units": 4, "requirementId": 0}]})",
      R"({"courses": [], "credits": [{"kind": "ap", "description": "x", "units": 4, "requirementId": 4294967298}]})",
      R"({"credits": []})",
  };
  for (const char* badBody : bad) {
    auto res = rosa->Put(url(planId), badBody, "application/json");
    if (status(res) != 400) std::cerr << "Expected 400 for credits: " << badBody << "\n";
    CHECK(status(res) == 400);
  }
  json longDescription = {{"kind", "ap"}, {"description", std::string(101, 'x')}, {"units", 4}};
  CHECK(status(putJson(*rosa, planId, {{"courses", json::array()}, {"credits", {longDescription}}})) == 400);
  for (std::string control : {std::string("a\0b", 3), std::string("Tab\there"), std::string("Bell\a"), std::string("x\x7f")}) {
    json withControl = {{"kind", "ap"}, {"description", control}, {"units", 4}};
    auto res = putJson(*rosa, planId, {{"courses", json::array()}, {"credits", {withControl}}});
    CHECK(status(res) == 400);
    CHECK(body(res)["error"] == "A credit's \"description\" can't contain control characters");
  }
  // A description of only Unicode spaces is empty, as JavaScript's trim() sees it.
  for (const char* blank : {"\xC2\xA0", "\xE3\x80\x80", "\xE1\x9A\x80\xE2\x80\x8A\xE2\x80\xA9\xE2\x81\x9F"}) {
    json blankCredit = {{"kind", "ap"}, {"description", blank}, {"units", 4}};
    auto res = putJson(*rosa, planId, {{"courses", json::array()}, {"credits", {blankCredit}}});
    CHECK(status(res) == 400);
    CHECK(body(res)["error"] == "A credit's \"description\" can't be empty");
  }
  // An id too big for 64 bits isn't read as -1.
  auto huge = rosa->Put(url(planId), R"({"courses": [], "credits": [{"kind": "ap", "description": "x", "units": 4,
                                                        "requirementId": 18446744073709551615}]})", "application/json");
  CHECK(status(huge) == 400);
  CHECK(body(huge)["error"] == "Requirement 18446744073709551615 doesn't exist");
  // Only a University Core requirement: a credit toward a course list names the course
  // instead (courseCode). 2 is the major's Mathematics, 7 a Software emphasis elective.
  for (int notCore : {1, 2, 7, 13}) {
    json credit = {{"kind", "ap"}, {"description", "AP Calculus BC"}, {"units", 8}, {"requirementId", notCore}};
    auto res = putJson(*rosa, planId, {{"courses", json::array()}, {"credits", {credit}}});
    CHECK(status(res) == 400);
    CHECK(body(res)["error"] == "\"requirementId\" must be a University Core requirement");
  }
  longDescription["description"] = std::string(100, 'x');  // exactly 100 is fine (checked on the copy)
  CHECK(status(putJson(*rosa, copyId, {{"courses", json::array()}, {"credits", {longDescription}}})) == 200);
  json tooMany = json::array();
  for (int i = 0; i < 101; ++i) tooMany.push_back({{"kind", "elective"}, {"description", "Units"}, {"units", 1}});
  CHECK(status(putJson(*rosa, planId, {{"courses", json::array()}, {"credits", tooMany}})) == 400);
  CHECK(body(rosa->Get(url(planId)))["credits"] == expected);

  // A bad credit also rejects the courses sent with it.
  json oneBad = json::parse(R"([{"kind": "ap", "description": "x", "units": 0}])");
  CHECK(status(putJson(*rosa, planId, {{"courses", courses}, {"credits", oneBad}})) == 400);
  CHECK(body(rosa->Get(url(planId)))["courses"] == json::array());

  // Another student can't read or change them.
  auto sam = api.newStudent("sam@scu.edu");
  CHECK(status(sam->Get(url(planId))) == 404);
  CHECK(status(putJson(*sam, planId, {{"courses", json::array()}, {"credits", json::array()}})) == 404);
  CHECK(body(rosa->Get(url(planId)))["credits"] == expected);

  // Deleting a plan deletes its credits with it.
  CHECK(status(rosa->Delete(url(copyId))) == 204);
  CHECK(status(rosa->Get(url(copyId))) == 404);
}

static void testCreditCourseCodes() {
  TestServer api;
  // A credit can stand in for a course in our catalog (AP Calculus for MATH 11, say) with
  // "courseCode". It's null when it doesn't, and a PUT can leave it out.
  auto vic = api.newStudent("vic@scu.edu");
  auto url = [](int id) { return "/api/me/plans/" + std::to_string(id); };
  auto putJson = [&](int id, const json& b) { return vic->Put(url(id), b.dump(), "application/json"); };
  int planId = body(vic->Get("/api/me/plans"))[0].value("planId", 0);
  json courses = json::parse(R"([{"code": "CSCI 10", "quarter": 0, "status": "completed"}])");
  json credits = json::parse(R"([
    {"kind": "ap", "description": "AP Calculus AB", "units": 4, "courseCode": "MATH 11"},
    {"kind": "transfer", "description": "Calculus II at De Anza", "units": 4, "requirementId": 19, "courseCode": "MATH 12"},
    {"kind": "ap", "description": "AP English", "units": 8, "requirementId": 14, "courseCode": null},
    {"kind": "elective", "description": "Elective units", "units": 4}
  ])");
  json expected = json::parse(R"([
    {"kind": "ap", "description": "AP Calculus AB", "units": 4, "requirementId": null, "courseCode": "MATH 11"},
    {"kind": "transfer", "description": "Calculus II at De Anza", "units": 4, "requirementId": 19, "courseCode": "MATH 12"},
    {"kind": "ap", "description": "AP English", "units": 8, "requirementId": 14, "courseCode": null},
    {"kind": "elective", "description": "Elective units", "units": 4, "requirementId": null, "courseCode": null}
  ])");
  CHECK(status(putJson(planId, {{"courses", courses}, {"credits", credits}})) == 200);
  CHECK(body(vic->Get(url(planId)))["credits"] == expected);

  // Bad course codes are 400s, and nothing is saved.
  auto bad = [&](const json& courses, const std::vector<json>& credits, const std::string& error) {
    auto res = putJson(planId, {{"courses", courses}, {"credits", credits}});
    if (status(res) != 400) std::cerr << "Expected 400 for courseCode: " << json(credits).dump() << "\n";
    CHECK(status(res) == 400);
    CHECK(body(res)["error"] == error);
  };
  auto credit = [](const json& code) { return json{{"kind", "ap"}, {"description", "x"}, {"units", 4}, {"courseCode", code}}; };
  bad(courses, {credit(5)}, "\"courseCode\" must be a course code or null");
  bad(courses, {credit(json::array())}, "\"courseCode\" must be a course code or null");
  bad(courses, {credit("FAKE 1")}, "FAKE 1 is not an offered course");
  bad(courses, {credit("math 11")}, "math 11 is not an offered course");
  bad(courses, {credit("MATH 11"), credit("MATH 11")}, "Two credits can't both stand in for MATH 11");
  // The student already has the course, so there's nothing for a credit to stand in for,
  // whatever its status.
  bad(courses, {credit("CSCI 10")}, "CSCI 10 is already in the plan, so a credit can't also stand in for it");
  bad(json::parse(R"([{"code": "MATH 11", "quarter": 3, "status": "failed"}])"), {credit("MATH 11")},
      "MATH 11 is already in the plan, so a credit can't also stand in for it");
  // Without "credits", the saved credits are kept, so a new course is checked against them.
  auto keepCredits = putJson(planId, {{"courses", json::parse(R"([{"code": "MATH 12", "quarter": 1, "status": "planned"}])")}});
  CHECK(status(keepCredits) == 400);
  CHECK(body(keepCredits)["error"] == "MATH 12 is already in the plan, so a credit can't also stand in for it");
  CHECK(body(vic->Get(url(planId)))["credits"] == expected);
  CHECK(body(vic->Get(url(planId)))["courses"] == courses);

  // A copy keeps each credit's course; reseeding keeps it too (course ids don't change).
  int copyId = body(vic->Post("/api/me/plans", json{{"name", "Copy"}, {"copyFrom", planId}}.dump(), "application/json"))
                   .value("planId", 0);
  CHECK(body(vic->Get(url(copyId)))["credits"] == expected);
  api.db.seed(DEFAULT_DATA_DIR);
  CHECK(body(vic->Get(url(planId)))["credits"] == expected);

  // The shared view shows it.
  json token = body(vic->Post(url(planId) + "/share", "", ""))["shareToken"];
  CHECK(token.is_string());
  if (token.is_string()) CHECK(body(api.client.Get("/api/shared/" + token.get<std::string>()))["credits"] == expected);

  // Confirming a quarter where the student took MATH 11 would leave the copy with both the
  // course and a credit standing in for it, so nothing is confirmed until the copy changes.
  json taken = json::parse(R"([{"code": "MATH 11", "quarter": 0, "status": "completed"}])");
  CHECK(status(putJson(planId, {{"courses", taken}, {"credits", json::array()}})) == 200);
  auto confirm = vic->Patch("/api/me", json{{"confirmedThrough", 0}, {"planId", planId}}.dump(), "application/json");
  CHECK(status(confirm) == 400);
  CHECK(body(confirm)["error"] == "In \"Copy\": MATH 11 is already in the plan, so a credit can't also stand in for it");
  CHECK(body(vic->Get("/api/me"))["confirmedThrough"].is_null());
  CHECK(status(putJson(copyId, {{"courses", json::array()}, {"credits", json::array()}})) == 200);
  CHECK(status(vic->Patch("/api/me", json{{"confirmedThrough", 0}, {"planId", planId}}.dump(), "application/json")) == 200);
}

// A course that isn't in the course list, like a University Core class we don't list, is
// saved in its quarter with its name, units and Core requirement, in the order it was added,
// and the share link shows it too.
static void testUnlistedCourseRoundTrip() {
  TestServer api;
  auto alice = api.newStudent("alice@scu.edu");
  const std::string alicePlan = mainPlanUrl(*alice);
  auto res = putPlan(*alice, alicePlan, R"({"courses": [
    {"code": "CSCI 10", "quarter": 0, "status": "completed"},
    {"name": "  PHIL 26: Ethics ", "units": 4, "requirementId": 27, "quarter": 0, "status": "completed"},
    {"code": "MATH 11", "quarter": 0, "status": "planned"},
    {"name": "Rock climbing", "units": 1, "quarter": 3, "status": "planned"}
  ]})");
  CHECK(status(res) == 200);
  const json expected = json::parse(R"([
    {"code": "CSCI 10", "quarter": 0, "status": "completed"},
    {"name": "PHIL 26: Ethics", "units": 4, "requirementId": 27, "quarter": 0, "status": "completed"},
    {"code": "MATH 11", "quarter": 0, "status": "planned"},
    {"name": "Rock climbing", "units": 1, "requirementId": null, "quarter": 3, "status": "planned"}
  ])");
  CHECK(body(alice->Get(alicePlan))["courses"] == expected);

  int planId = body(alice->Get(alicePlan)).value("planId", 0);
  std::string token = body(alice->Post(planUrl(planId) + "/share", "", ""))["shareToken"];
  CHECK(body(api.client.Get("/api/shared/" + token))["courses"] == expected);
}

// The server checks an unlisted course the way it checks the rest of the plan, and a
// rejected save changes nothing.
static void testUnlistedCourseRules() {
  TestServer api;
  auto alice = api.newStudent("alice@scu.edu");
  const std::string alicePlan = mainPlanUrl(*alice);
  auto error = [&](const std::string& course) {
    auto res = putPlan(*alice, alicePlan, R"({"courses": [)" + course + "]}");
    return status(res) == 200 ? std::string() : body(res)["error"].get<std::string>();
  };
  CHECK(error(R"({"name": "Ethics", "units": 4, "quarter": 0, "status": "planned"})") == "");

  // The field checks.
  CHECK(error(R"({"name": " ", "units": 4, "quarter": 0, "status": "planned"})") == "A course's \"name\" can't be empty");
  CHECK(error(R"({"name": "a\tb", "units": 4, "quarter": 0, "status": "planned"})") ==
        "A course's \"name\" can't contain control characters");
  CHECK(error(R"({"name": ")" + std::string(101, 'x') + R"(", "units": 4, "quarter": 0, "status": "planned"})") ==
        "A course's \"name\" must be at most 100 characters");
  CHECK(error(R"({"name": 5, "units": 4, "quarter": 0, "status": "planned"})") == "A course's \"name\" must be a string");
  CHECK(error(R"({"name": "x", "code": "CSCI 10", "units": 4, "quarter": 0, "status": "planned"})") ==
        "A course has a \"code\" or a \"name\", not both");
  CHECK(error(R"({"name": "x", "quarter": 0, "status": "planned"})") ==
        "A course with a \"name\" needs an integer \"units\"");
  CHECK(error(R"({"name": "x", "units": 0, "quarter": 0, "status": "planned"})") == "A course's \"units\" must be 1 to 18");
  CHECK(error(R"({"name": "x", "units": 19, "quarter": 0, "status": "planned"})") == "A course's \"units\" must be 1 to 18");
  CHECK(error(R"({"name": "x", "units": 4, "requirementId": 0, "quarter": 0, "status": "planned"})") ==
        "Requirement 0 doesn't exist");

  // The plan rules.
  CHECK(error(R"({"name": "csci 61", "units": 4, "quarter": 0, "status": "planned"})") ==
        "CSCI 61 is in the course list, so search for it instead");
  // Names match ignoring case, so these would be one course twice.
  CHECK(error(R"({"name": "PHIL 26", "units": 4, "quarter": 0, "status": "planned"},
                 {"name": "phil 26", "units": 4, "quarter": 1, "status": "planned"})") ==
        "phil 26 is already in your plan as PHIL 26");
  CHECK(error(R"({"name": "x", "units": 4, "requirementId": 1, "quarter": 0, "status": "planned"})") ==
        "\"requirementId\" must be a University Core requirement");
  CHECK(error(R"({"name": "x", "units": 4, "requirementId": 999, "quarter": 0, "status": "planned"})") ==
        "Requirement 999 doesn't exist");
  CHECK(error(R"({"name": "x", "units": 18, "quarter": 0, "status": "planned"},
                 {"code": "CSCI 10", "quarter": 0, "status": "planned"},
                 {"code": "CSCI 60", "quarter": 0, "status": "planned"})") == "Year 1 Fall can't have more than 25 units");
  // Retaking works like a listed course: only after a failed attempt, in a later quarter.
  CHECK(error(R"({"name": "Ethics", "units": 4, "quarter": 0, "status": "failed"},
                 {"name": "Ethics", "units": 4, "quarter": 1, "status": "planned"})") == "");
  CHECK(error(R"({"name": "Ethics", "units": 4, "quarter": 0, "status": "completed"},
                 {"name": "Ethics", "units": 4, "quarter": 1, "status": "planned"})") ==
        "Ethics is in the plan more than once; only a failed attempt can be retaken");

  CHECK(body(alice->Get(alicePlan))["courses"].size() == 2);  // the last save that worked
}

// Confirming copies unlisted courses into the student's other plans like listed ones, and
// locks them: their results can change, but not their name, units or requirement. Copies and
// new plans get them too.
static void testConfirmedUnlistedCourses() {
  TestServer api;
  auto uma = api.newStudent("uma@scu.edu");
  int planId = body(uma->Get("/api/me/plans"))[0].value("planId", 0);
  const std::string url = planUrl(planId);
  int otherId = body(postPlan(*uma, {{"name", "Other"}})).value("planId", 0);
  CHECK(status(putPlan(*uma, url, R"({"courses": [
    {"name": "PHIL 26: Ethics", "units": 4, "requirementId": 27, "quarter": 0, "status": "completed"},
    {"name": "Dance", "units": 2, "quarter": 5, "status": "planned"}
  ]})")) == 200);
  CHECK(status(patchMe(*uma, {{"confirmedThrough", 0}, {"planId", planId}})) == 200);

  const json past = json::parse(R"(
    {"name": "PHIL 26: Ethics", "units": 4, "requirementId": 27, "quarter": 0, "status": "completed"})");
  CHECK(body(uma->Get(planUrl(otherId)))["courses"] == json::array({past}));
  int copyId = body(postPlan(*uma, {{"name", "Copy"}, {"copyFrom", planId}})).value("planId", 0);
  CHECK(body(uma->Get(planUrl(copyId)))["courses"] == body(uma->Get(url))["courses"]);
  int newId = body(postPlan(*uma, {{"name", "New"}})).value("planId", 0);
  CHECK(body(uma->Get(planUrl(newId)))["courses"] == json::array({past}));

  auto save = [&](const char* ethics) {
    return status(putPlan(*uma, url, std::string(R"({"courses": [)") + ethics + "]}"));
  };
  CHECK(save(R"({"name": "PHIL 26: Ethics", "units": 4, "requirementId": 27, "quarter": 0, "status": "failed"})") == 200);
  CHECK(save(R"({"name": "PHIL 26: Ethics", "units": 5, "requirementId": 27, "quarter": 0, "status": "failed"})") == 400);
  CHECK(save(R"({"name": "PHIL 26: Ethics", "units": 4, "quarter": 0, "status": "failed"})") == 400);
  CHECK(save(R"({"name": "PHIL 26", "units": 4, "requirementId": 27, "quarter": 0, "status": "failed"})") == 400);
}

// Confirming checks the other plans against the unlisted name rule too: "PHIL 26" passed in
// one plan and "phil 26" planned in another would be one course under two names once the
// past quarters are copied, so nothing is confirmed or copied.
static void testConfirmUnlistedNameConflict() {
  TestServer api;
  auto uma = api.newStudent("uma@scu.edu");
  int planId = body(uma->Get("/api/me/plans"))[0].value("planId", 0);
  int otherId = body(postPlan(*uma, {{"name", "Other"}})).value("planId", 0);
  CHECK(status(putPlan(*uma, planUrl(planId), R"({"courses": [
    {"name": "PHIL 26", "units": 4, "quarter": 0, "status": "completed"}
  ]})")) == 200);
  CHECK(status(putPlan(*uma, planUrl(otherId), R"({"courses": [
    {"name": "phil 26", "units": 4, "quarter": 5, "status": "planned"}
  ]})")) == 200);
  json other = body(uma->Get(planUrl(otherId)));

  auto conflict = patchMe(*uma, {{"confirmedThrough", 0}, {"planId", planId}});
  CHECK(status(conflict) == 400);
  CHECK(body(conflict)["error"] == "In \"Other\": phil 26 is already in your plan as PHIL 26");
  CHECK(body(uma->Get("/api/me"))["confirmedThrough"].is_null());
  CHECK(body(uma->Get(planUrl(otherId))) == other);
}

static void testCreditTextWithNul() {
  TestServer api;
  // Text is read back in full, even past a NUL byte. The routes reject control characters,
  // so this saves one through Database directly.
  int studentId = api.db.createStudent("nul@scu.edu", auth::hashPassword("correct horse"), 2024);
  int planId = firstPlanId(api.db, studentId);
  std::string withNul("AP\0Calc", 7);
  api.db.savePlan(studentId, planId, {}, std::vector<PlanCredit>{{"ap", withNul, 4, std::nullopt}});
  auto plan = api.db.planById(studentId, planId);
  CHECK(plan && (*plan)["credits"][0]["description"] == withNul);
}

// PATCH /api/me confirms every quarter through confirmedThrough, using one plan's courses
// and results, and copies those quarters into the student's other plans.
static void testConfirmNeedsLogin() {
  TestServer api;
  CHECK(status(api.client.Patch("/api/me", R"({"confirmedThrough": 0, "planId": 1})", "application/json")) == 401);
}

// Bad bodies are 400s, and plans that aren't Quinn's are 404s. Nothing changes.
static void testConfirmRejectsBadBodies() {
  QuinnWithTwoPlans setup;
  const json badBodies[] = {
      json::object(),
      {{"planId", setup.mainId}},
      {{"confirmedThrough", "1"}, {"planId", setup.mainId}},
      {{"confirmedThrough", 12}, {"planId", setup.mainId}},
      {{"confirmedThrough", -1}, {"planId", setup.mainId}},
      {{"confirmedThrough", 4294967296LL}, {"planId", setup.mainId}},
      {{"confirmedThrough", 1}},
      {{"confirmedThrough", 1}, {"planId", std::to_string(setup.mainId)}},
  };
  for (const auto& bad : badBodies) {
    auto res = patchMe(*setup.quinn, bad);
    if (status(res) != 400) std::cerr << "Expected 400 for PATCH /api/me: " << bad.dump() << "\n";
    CHECK(status(res) == 400);
  }
  CHECK(status(setup.quinn->Patch("/api/me", json{{"confirmedThrough", 1}, {"planId", setup.mainId}}.dump(), "text/plain")) ==
        400);
  int alicesId = body(setup.alice->Get("/api/me/plans"))[0]["planId"];
  CHECK(status(patchMe(*setup.quinn, {{"confirmedThrough", 1}, {"planId", alicesId}})) == 404);
  CHECK(status(patchMe(*setup.quinn, {{"confirmedThrough", 1}, {"planId", 99999}})) == 404);
  CHECK(status(patchMe(*setup.quinn, {{"confirmedThrough", 1}, {"planId", 2147483648LL}})) == 404);
  CHECK(body(setup.quinn->Get("/api/me"))["confirmedThrough"].is_null());
  CHECK(body(setup.quinn->Get(setup.abroadUrl))["lastSaved"] == setup.abroadSaved);
}

// Confirming through Year 1 Winter copies quarters 0 and 1, results and retakes included,
// into "Abroad", which keeps its own later courses. The main plan is unchanged.
static void testConfirmCopiesPastQuarters() {
  QuinnWithTwoPlans setup;
  // lastSaved has millisecond precision, and on a fast machine this confirm can land in the
  // same millisecond as the setup's last save, which would hide the change checked below.
  std::this_thread::sleep_for(std::chrono::milliseconds(2));
  auto confirmed = patchMe(*setup.quinn, {{"confirmedThrough", 1}, {"planId", setup.mainId}});
  CHECK(status(confirmed) == 200);
  CHECK(body(confirmed) == json({{"email", "quinn@scu.edu"}, {"startYear", 2024}, {"confirmedThrough", 1}}));
  CHECK(body(setup.quinn->Get("/api/me"))["confirmedThrough"] == 1);
  json abroad = body(setup.quinn->Get(setup.abroadUrl));
  CHECK(abroad["courses"] == json::parse(R"([
    {"code": "CSCI 10", "quarter": 0, "status": "completed"},
    {"code": "MATH 11", "quarter": 0, "status": "failed"},
    {"code": "CSCI 60", "quarter": 1, "status": "completed"},
    {"code": "MATH 11", "quarter": 1, "status": "completed"},
    {"code": "CSCI 62", "quarter": 6, "status": "planned"}
  ])"));
  CHECK(abroad["lastSaved"] != setup.abroadSaved);
  CHECK(body(setup.quinn->Get(setup.mainUrl)) == setup.mainBefore);
  // Other students' plans and confirmations aren't touched.
  CHECK(body(setup.alice->Get("/api/me"))["confirmedThrough"].is_null());
  CHECK(body(setup.alice->Get(setup.alicePlan))["courses"].size() == 5);
}

// Every course in a confirmed quarter needs a result: CSCI 61 in quarter 4 is still planned.
static void testConfirmNeedsResults() {
  QuinnWithTwoPlans setup;
  setup.confirmYearOneWinter();
  auto planned = patchMe(*setup.quinn, {{"confirmedThrough", 4}, {"planId", setup.mainId}});
  CHECK(status(planned) == 400);
  CHECK(body(planned)["error"] == "CSCI 61 in Year 2 Winter needs a result: completed or failed");
  CHECK(body(setup.quinn->Get("/api/me"))["confirmedThrough"] == 1);
}

// Passing CSCI 62 in Year 1 Spring would leave "Abroad" taking it again in Year 3 Fall, so
// nothing is confirmed or copied until that plan is changed. Once "Abroad" drops it (keeping
// its confirmed quarters, which can't change), the confirmation goes through.
static void testConfirmRetakeConflict() {
  QuinnWithTwoPlans setup;
  setup.confirmYearOneWinter();
  json abroad = body(setup.quinn->Get(setup.abroadUrl));
  json courses = setup.mainBefore["courses"];
  courses.push_back({{"code", "CSCI 62"}, {"quarter", 2}, {"status", "completed"}});
  CHECK(status(putPlan(*setup.quinn, setup.mainUrl, json{{"courses", courses}}.dump())) == 200);
  auto conflict = patchMe(*setup.quinn, {{"confirmedThrough", 2}, {"planId", setup.mainId}});
  CHECK(status(conflict) == 400);
  CHECK(body(conflict)["error"] ==
        "In \"Abroad\": CSCI 62 is in the plan more than once; only a failed attempt can be retaken");
  CHECK(body(setup.quinn->Get("/api/me"))["confirmedThrough"] == 1);
  CHECK(body(setup.quinn->Get(setup.abroadUrl)) == abroad);

  json abroadPast = abroad["courses"];
  abroadPast.erase(abroadPast.end() - 1);  // CSCI 62 in Year 3 Fall
  CHECK(status(putPlan(*setup.quinn, setup.abroadUrl, json{{"courses", abroadPast}}.dump())) == 200);
  CHECK(status(patchMe(*setup.quinn, {{"confirmedThrough", 2}, {"planId", setup.mainId}})) == 200);
  CHECK(body(setup.quinn->Get(setup.abroadUrl))["courses"].size() == 5);
}

// A new plan with no courses still starts with the confirmed quarters, results included,
// and nothing after them.
static void testNewPlanStartsWithConfirmedQuarters() {
  QuinnWithTwoPlans setup;
  // Quinn passes CSCI 62 in Year 1 Spring, "Abroad" no longer plans it later, and she
  // confirms through Year 1 Spring.
  json courses = setup.mainBefore["courses"];
  courses.push_back({{"code", "CSCI 62"}, {"quarter", 2}, {"status", "completed"}});
  CHECK(status(putPlan(*setup.quinn, setup.mainUrl, json{{"courses", courses}}.dump())) == 200);
  CHECK(status(putPlan(*setup.quinn, setup.abroadUrl, R"({"courses": [{"code": "CHEM 11", "quarter": 0, "status": "planned"}]})")) ==
        200);
  CHECK(status(patchMe(*setup.quinn, {{"confirmedThrough", 2}, {"planId", setup.mainId}})) == 200);

  json fresh = body(postPlan(*setup.quinn, {{"name", "Fresh"}}));
  json freshCourses = body(setup.quinn->Get(planUrl(fresh.value("planId", 0))))["courses"];
  json mainNow = body(setup.quinn->Get(setup.mainUrl));
  json mainPast = json::array();
  for (const auto& row : mainNow["courses"]) {
    if (row["quarter"] <= 2) mainPast.push_back(row);
  }
  CHECK(mainPast.size() == 5);
  CHECK(freshCourses == mainPast);
  // Another student's new plan starts empty, since they haven't confirmed anything.
  json alicesNew = body(postPlan(*setup.alice, {{"name", "Fresh"}}));
  CHECK(body(setup.alice->Get(planUrl(alicesNew.value("planId", 0))))["courses"] == json::array());
}

// "confirmedThrough": null unlocks every quarter, with or without planId, so the student
// can fix a past quarter and then confirm again. It copies nothing.
static void testUnlockConfirmedQuarters() {
  QuinnWithTwoPlans setup;
  setup.confirmYearOneWinter();
  json abroadNow = body(setup.quinn->Get(setup.abroadUrl));
  auto unlocked = patchMe(*setup.quinn, {{"confirmedThrough", nullptr}, {"planId", setup.mainId}});
  CHECK(status(unlocked) == 200);
  CHECK(body(unlocked) == json({{"email", "quinn@scu.edu"}, {"startYear", 2024}, {"confirmedThrough", nullptr}}));
  CHECK(body(setup.quinn->Get("/api/me"))["confirmedThrough"].is_null());
  CHECK(body(setup.quinn->Get(setup.abroadUrl)) == abroadNow);
  // A PUT may now change courses in quarters that were confirmed.
  CHECK(status(putPlan(*setup.quinn, setup.mainUrl, R"({"courses": [{"code": "CSCI 10", "quarter": 0, "status": "completed"}]})")) ==
        200);
  CHECK(body(setup.quinn->Get(setup.mainUrl))["courses"].size() == 1);
  CHECK(status(patchMe(*setup.quinn, {{"confirmedThrough", 0}, {"planId", setup.mainId}})) == 200);
  CHECK(body(setup.quinn->Get("/api/me"))["confirmedThrough"] == 0);
  auto unlockedAgain = patchMe(*setup.quinn, {{"confirmedThrough", nullptr}});
  CHECK(status(unlockedAgain) == 200);
  CHECK(body(unlockedAgain)["confirmedThrough"].is_null());
}

// A quarter that hasn't ended yet is a 400. Rex starts in 2100.
static void testConfirmQuarterNotEnded() {
  TestServer api;
  auto rex = std::make_unique<httplib::Client>("127.0.0.1", api.port);
  auto signup = post(*rex, "/api/signup", {{"email", "rex@scu.edu"}, {"password", "correct horse"}, {"startYear", 2100}});
  rex->set_default_headers({{"Cookie", sessionCookie(signup)}});
  int rexPlan = body(rex->Get("/api/me/plans"))[0]["planId"];
  auto early = patchMe(*rex, {{"confirmedThrough", 0}, {"planId", rexPlan}});
  CHECK(status(early) == 400);
  CHECK(body(early)["error"] == "Year 1 Fall hasn't ended yet");
  CHECK(body(rex->Get("/api/me"))["confirmedThrough"].is_null());
}

static void testConfirmedQuartersKeepCourses() {
  TestServer api;
  // A confirmed quarter keeps its courses: a PUT can change their results (completed or
  // failed, which "Change results" does before PATCH /api/me), but can't add, remove or move
  // a course there, or make one "planned" again. Later quarters are unaffected.
  auto uma = api.newStudent("uma@scu.edu");
  int planId = body(uma->Get("/api/me/plans"))[0].value("planId", 0);
  const std::string url = "/api/me/plans/" + std::to_string(planId);
  auto save = [&](const char* courses) {
    return uma->Put(url, std::string(R"({"courses": )") + courses + "}", "application/json");
  };
  CHECK(status(save(R"([
    {"code": "CSCI 10", "quarter": 0, "status": "completed"},
    {"code": "MATH 11", "quarter": 0, "status": "failed"},
    {"code": "CSCI 60", "quarter": 1, "status": "completed"},
    {"code": "CSCI 61", "quarter": 3, "status": "planned"}
  ])")) == 200);
  CHECK(status(uma->Patch("/api/me", json{{"confirmedThrough", 1}, {"planId", planId}}.dump(), "application/json")) == 200);
  json confirmed = body(uma->Get(url));

  const char* changesPast[] = {
      // Adds CHEM 11 to Year 1 Fall.
      R"([{"code": "CSCI 10", "quarter": 0, "status": "completed"}, {"code": "MATH 11", "quarter": 0, "status": "failed"},
          {"code": "CHEM 11", "quarter": 0, "status": "completed"}, {"code": "CSCI 60", "quarter": 1, "status": "completed"}])",
      // Removes MATH 11 from Year 1 Fall.
      R"([{"code": "CSCI 10", "quarter": 0, "status": "completed"}, {"code": "CSCI 60", "quarter": 1, "status": "completed"}])",
      // Moves CSCI 60 from Year 1 Winter to Year 1 Fall.
      R"([{"code": "CSCI 10", "quarter": 0, "status": "completed"}, {"code": "MATH 11", "quarter": 0, "status": "failed"},
          {"code": "CSCI 60", "quarter": 0, "status": "completed"}])",
      // Moves CSCI 60 into a later quarter.
      R"([{"code": "CSCI 10", "quarter": 0, "status": "completed"}, {"code": "MATH 11", "quarter": 0, "status": "failed"},
          {"code": "CSCI 60", "quarter": 3, "status": "completed"}])",
  };
  for (const char* courses : changesPast) {
    auto res = save(courses);
    if (status(res) != 400) std::cerr << "Expected 400 for a confirmed quarter: " << courses << "\n";
    CHECK(status(res) == 400);
  }
  CHECK(body(save(changesPast[0]))["error"] == "Year 1 Fall is confirmed: only its results can change");
  CHECK(body(save(changesPast[1]))["error"] == "Year 1 Fall is confirmed: only its results can change");

  // A confirmed quarter only holds results.
  auto planned = save(R"([{"code": "CSCI 10", "quarter": 0, "status": "planned"}, {"code": "MATH 11", "quarter": 0, "status": "failed"},
                         {"code": "CSCI 60", "quarter": 1, "status": "completed"}])");
  CHECK(status(planned) == 400);
  CHECK(body(planned)["error"] == "CSCI 10 in Year 1 Fall needs a result: completed or failed");
  CHECK(body(uma->Get(url)) == confirmed);  // nothing above was saved

  // Results can change both ways, in any order, and later quarters change freely.
  CHECK(status(save(R"([
    {"code": "CSCI 60", "quarter": 1, "status": "failed"},
    {"code": "MATH 11", "quarter": 0, "status": "completed"},
    {"code": "CSCI 10", "quarter": 0, "status": "failed"},
    {"code": "CSCI 10", "quarter": 4, "status": "planned"},
    {"code": "CHEM 11", "quarter": 2, "status": "planned"}
  ])")) == 200);
  // The retake rule still applies: CSCI 10 can't be passed in Year 1 Fall and planned again.
  CHECK(status(save(R"([
    {"code": "CSCI 60", "quarter": 1, "status": "failed"},
    {"code": "MATH 11", "quarter": 0, "status": "completed"},
    {"code": "CSCI 10", "quarter": 0, "status": "completed"},
    {"code": "CSCI 10", "quarter": 4, "status": "planned"}
  ])")) == 400);
}

static void testPrograms() {
  TestServer api;
  auto alice = api.newStudent("alice@scu.edu");

  // GET /api/programs needs no login (a shared plan's page uses it) and lists every program
  // in programs.json, by id.
  CHECK(status(api.client.Get("/api/programs")) == 200);
  auto res = alice->Get("/api/programs");
  CHECK(status(res) == 200);
  // R"json(...)json" because the name has )" in it, which would end a plain R"(...)".
  CHECK(body(res) == json::parse(R"json([
    {"programId": 1, "name": "Computer Science (B.S.)", "kind": "major"},
    {"programId": 2, "name": "Software", "kind": "emphasis"},
    {"programId": 3, "name": "Algorithms and Complexity", "kind": "emphasis"},
    {"programId": 4, "name": "Data Science", "kind": "emphasis"},
    {"programId": 5, "name": "Security", "kind": "emphasis"},
    {"programId": 6, "name": "University Core", "kind": "core"}
  ])json"));
  // Reseeding keeps the ids.
  api.db.seed(DEFAULT_DATA_DIR);
  CHECK(body(alice->Get("/api/programs")).size() == 6);
}

static void testNotFound() {
  TestServer api;
  // Unknown routes are a 404 with an error message.
  auto res = api.client.Get("/api/nope");
  CHECK(status(res) == 404);
  CHECK(body(res)["error"] == "Not found");
}

static void testBodyTooLarge() {
  TestServer api;
  // A body over 1 MB is a 413, before the server reads or parses it.
  auto res = api.client.Post("/api/login", std::string((1 << 20) + 1, 'x'), "application/json");
  CHECK(status(res) == 413);
  CHECK(body(res)["error"] == "Request body is too large");
  // Exactly 1 MB is read (and here rejected as bad JSON).
  CHECK(status(api.client.Post("/api/login", std::string(1 << 20, 'x'), "application/json")) == 400);
}

static void testReseedKeepsPlans() {
  TestServer api;
  auto alice = aliceWithFiveCourses(api);
  const std::string alicePlan = mainPlanUrl(*alice);

  // Reseeding keeps saved plans.
  api.db.seed(DEFAULT_DATA_DIR);
  json plan = body(alice->Get(alicePlan));
  CHECK(plan["courses"].size() == 5);
}

static void testShareLinks() {
  TestServer api;
  // Turning a link on or off needs a login; reading a shared plan doesn't.
  {
    CHECK(status(api.client.Post("/api/me/plans/1/share", "", "")) == 401);
    CHECK(status(api.client.Delete("/api/me/plans/1/share")) == 401);
    CHECK(status(api.client.Get("/api/shared/not-a-real-token")) == 404);
  }

  {
    auto shareUrl = [](int id) { return "/api/me/plans/" + std::to_string(id) + "/share"; };
    // Like the frontend's fetch: a POST with no body and no Content-Type.
    auto share = [&](httplib::Client& c, int id) { return c.Post(shareUrl(id), "", ""); };
    auto isShared = [&](httplib::Client& c, int id) {
      for (auto& p : body(c.Get("/api/me/plans"))) {
        if (p["planId"] == id) return p["shared"].get<bool>();
      }
      return false;
    };
    auto isHex64 = [](const json& token) {
      if (!token.is_string() || token.get<std::string>().size() != 64) return false;
      std::string t = token;
      return std::all_of(t.begin(), t.end(), [](char ch) { return std::isdigit(ch) || (ch >= 'a' && ch <= 'f'); });
    };

    auto rosa = api.newStudent("rosa.share@scu.edu");
    int planId = body(rosa->Get("/api/me/plans"))[0]["planId"];
    std::string planUrl = "/api/me/plans/" + std::to_string(planId);
    rosa->Patch(planUrl, R"({"programId": 2})", "application/json");
    rosa->Put(planUrl, R"({"courses": [{"code": "CSCI 10", "quarter": 0, "status": "completed"}],
                         "credits": [{"kind": "ap", "description": "AP Calculus BC", "units": 8}]})",
              "application/json");
    CHECK(!isShared(*rosa, planId));

    // Sharing returns a 64-character hex token, and sharing again returns the same one.
    auto shared = share(*rosa, planId);
    CHECK(status(shared) == 200);
    json token = body(shared)["shareToken"];
    CHECK(isHex64(token));
    CHECK(body(share(*rosa, planId))["shareToken"] == token);
    CHECK(isShared(*rosa, planId));
    std::string link = "/api/shared/" + token.get<std::string>();

    // Anyone with the link sees the plan without logging in, but not the email or plan id.
    auto view = api.client.Get(link);
    CHECK(status(view) == 200);
    CHECK(view && view->get_header_value("Cache-Control") == "no-store");
    json plan = body(rosa->Get(planUrl));
    CHECK(body(view) == json({{"name", "Main plan"},
                              {"programId", 2},
                              {"startYear", 2024},
                              {"lastSaved", plan["lastSaved"]},
                              {"courses", plan["courses"]},
                              {"credits", plan["credits"]}}));
    CHECK(view && view->body.find("rosa") == std::string::npos);

    // The link shows the plan as it is now, not as it was when it was shared.
    rosa->Put(planUrl, R"({"courses": [{"code": "CSCI 60", "quarter": 1, "status": "planned"}]})", "application/json");
    CHECK(body(api.client.Get(link))["courses"] == json::parse(R"([{"code": "CSCI 60", "quarter": 1, "status": "planned"}])"));

    // Another student can't share or unshare Rosa's plan, and nobody can share a plan that doesn't exist.
    auto tom = api.newStudent("tom.share@scu.edu");
    CHECK(status(share(*tom, planId)) == 404);
    CHECK(status(tom->Delete(shareUrl(planId))) == 404);
    CHECK(isShared(*rosa, planId));
    CHECK(status(share(*rosa, 999999)) == 404);
    CHECK(status(share(*rosa, 0)) == 404);
    CHECK(status(rosa->Post("/api/me/plans/99999999999999/share", "", "")) == 404);
    // Being logged in as someone else doesn't matter for reading a link.
    CHECK(status(tom->Get(link)) == 200);

    // A copy of a shared plan isn't shared, and another shared plan gets its own token.
    int copyId = body(rosa->Post("/api/me/plans", json({{"name", "Copy"}, {"copyFrom", planId}}).dump(),
                                 "application/json"))["planId"];
    CHECK(!isShared(*rosa, copyId));
    json copyToken = body(share(*rosa, copyId))["shareToken"];
    CHECK(isHex64(copyToken));
    CHECK(copyToken != token);
    CHECK(body(api.client.Get("/api/shared/" + copyToken.get<std::string>()))["name"] == "Copy");

    // Turning the link off: 204, and the old link stops working. Turning it off again is fine.
    CHECK(status(rosa->Delete(shareUrl(planId))) == 204);
    CHECK(!isShared(*rosa, planId));
    CHECK(status(api.client.Get(link)) == 404);
    CHECK(body(api.client.Get(link))["error"] == "This link was turned off or doesn't exist");
    CHECK(status(rosa->Delete(shareUrl(planId))) == 204);
    // The copy's link still works.
    CHECK(status(api.client.Get("/api/shared/" + copyToken.get<std::string>())) == 200);

    // Sharing again makes a new link, so the old one never comes back.
    json newToken = body(share(*rosa, planId))["shareToken"];
    CHECK(isHex64(newToken));
    CHECK(newToken != token);
    CHECK(status(api.client.Get(link)) == 404);
    CHECK(status(api.client.Get("/api/shared/" + newToken.get<std::string>())) == 200);

    // Deleting a plan takes its link with it.
    CHECK(status(rosa->Delete("/api/me/plans/" + std::to_string(copyId))) == 204);
    CHECK(status(api.client.Get("/api/shared/" + copyToken.get<std::string>())) == 404);

    // Tokens nobody was given are 404s.
    CHECK(status(api.client.Get("/api/shared/" + std::string(64, '0'))) == 404);
    CHECK(status(api.client.Get("/api/shared/" + newToken.get<std::string>().substr(0, 63))) == 404);
  }
}

static void testNeverSavedPlans() {
  TestServer api;
  // A plan nobody has saved has no save time, so the app doesn't say "Saved" for it. Saving
  // gives it one, and a copy has one because its courses are saved.
  auto nora = api.newStudent("nora@scu.edu");
  auto plans = [&] { return body(nora->Get("/api/me/plans")); };
  int mainId = plans()[0].value("planId", 0);
  CHECK(plans()[0]["lastSaved"].is_null());
  CHECK(body(nora->Get(planUrl(mainId)))["lastSaved"].is_null());

  json fresh = body(nora->Post("/api/me/plans", R"({"name": "Fresh"})", "application/json"));
  CHECK(fresh.contains("lastSaved") && fresh["lastSaved"].is_null());

  auto saved = nora->Put(planUrl(mainId), R"({"courses": [{"code": "CSCI 10", "quarter": 0, "status": "planned"}]})", "application/json");
  CHECK(status(saved) == 200);
  CHECK(body(saved)["lastSaved"].is_string());
  CHECK(plans()[0]["lastSaved"] == body(saved)["lastSaved"]);

  json copy = body(nora->Post("/api/me/plans", json{{"name", "Copy"}, {"copyFrom", mainId}}.dump(), "application/json"));
  CHECK(copy["lastSaved"].is_string());

  // A shared plan that was never saved says so too.
  int freshId = fresh.value("planId", 0);
  json token = body(nora->Post(planUrl(freshId) + "/share", "", ""))["shareToken"];
  CHECK(token.is_string());
  if (token.is_string()) CHECK(body(api.client.Get("/api/shared/" + token.get<std::string>()))["lastSaved"].is_null());
}

static void testPersistence() {
  // A plan saved to a database file is still there after the server restarts.
  auto path = std::filesystem::temp_directory_path() / "degree_planner_api_test.db";
  std::filesystem::remove(path);
  {
    Database first(path.string());
    first.seed(DEFAULT_DATA_DIR);
    int studentId = first.createStudent("carol@scu.edu", auth::hashPassword("correct horse"), 2024);
    first.createSession("carols-token", studentId, 60);
    first.savePlan(studentId, firstPlanId(first, studentId), {{"CSCI 10", 0, "completed"}, {"CSCI 60", 1, "planned"}},
                   std::vector<PlanCredit>{{"ap", "AP Calculus BC", 8, 19}});
    first.sharePlan(studentId, firstPlanId(first, studentId), std::string(64, 'c'));
  }
  Database second(path.string());
  second.seed(DEFAULT_DATA_DIR);
  // The account, its session and its plan all survive.
  auto login = second.findStudentByEmail("carol@scu.edu");
  CHECK(login && auth::verifyPassword("correct horse", login->passwordHash));
  CHECK(second.studentForSession("carols-token") == login->studentId);
  auto plan = firstPlan(second, login->studentId);
  CHECK(plan && (*plan)["courses"] == json::parse(R"([
    {"code": "CSCI 10", "quarter": 0, "status": "completed"},
    {"code": "CSCI 60", "quarter": 1, "status": "planned"}
  ])"));
  // Its other credit too.
  CHECK(plan && (*plan)["credits"] == json::parse(R"([
    {"kind": "ap", "description": "AP Calculus BC", "units": 8, "requirementId": 19, "courseCode": null}
  ])"));
  // And its share link.
  CHECK(second.plans(login->studentId)[0]["shared"] == true);
  CHECK(second.sharedPlan(std::string(64, 'c')).has_value());
  std::filesystem::remove(path);
}

static void testMigrateCreditCourse() {
  // A database from before courseCode: plan_credit has no course_id. It's added, and the
  // saved credits stand in for no course.
  auto path = std::filesystem::temp_directory_path() / "degree_planner_credit_course_test.db";
  std::filesystem::remove(path);
  int studentId;
  {
    Database fresh(path.string());
    fresh.seed(DEFAULT_DATA_DIR);
    studentId = fresh.createStudent("kai@scu.edu", auth::hashPassword("correct horse"), 2025);
    fresh.savePlan(studentId, firstPlanId(fresh, studentId), {}, std::vector<PlanCredit>{{"ap", "AP Calculus BC", 8, 19}});
  }
  sqlite3* old = nullptr;
  sqlite3_open(path.string().c_str(), &old);
  CHECK(sqlite3_exec(old, "ALTER TABLE plan_credit DROP COLUMN course_id", nullptr, nullptr, nullptr) == SQLITE_OK);
  sqlite3_close(old);
  {
    Database migrated(path.string());
    migrated.seed(DEFAULT_DATA_DIR);
    auto plan = firstPlan(migrated, studentId);
    CHECK(plan && (*plan)["credits"] == json::parse(R"([
      {"kind": "ap", "description": "AP Calculus BC", "units": 8, "requirementId": 19, "courseCode": null}
    ])"));
    PlanCredit calculus{"ap", "AP Calculus AB", 4, std::nullopt, "MATH 11"};
    migrated.savePlan(studentId, firstPlanId(migrated, studentId), {}, std::vector<PlanCredit>{calculus});
    CHECK((*firstPlan(migrated, studentId))["credits"][0]["courseCode"] == "MATH 11");
  }
  std::filesystem::remove(path);
}

static void testMigrateSeveralPlans() {
  // A database from before several plans: degree_plan has no name or program_id. The
  // columns are added and the saved plan becomes "Main plan", with its courses kept.
  auto path = std::filesystem::temp_directory_path() / "degree_planner_one_plan_test.db";
  std::filesystem::remove(path);
  sqlite3* old = nullptr;
  sqlite3_open(path.string().c_str(), &old);
  sqlite3_exec(old, R"sql(
    CREATE TABLE student (student_id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE,
                          password_hash TEXT NOT NULL, start_year INTEGER NOT NULL);
    CREATE TABLE degree_plan (plan_id INTEGER PRIMARY KEY,
                              student_id INTEGER NOT NULL REFERENCES student(student_id) ON DELETE CASCADE,
                              last_saved TEXT NOT NULL);
    INSERT INTO student VALUES (1, 'fay@scu.edu', 'not-a-real-hash', 2024);
    INSERT INTO degree_plan VALUES (7, 1, '2026-11-01T00:00:00.000Z');
  )sql", nullptr, nullptr, nullptr);
  sqlite3_close(old);
  {
    Database migrated(path.string());
    migrated.seed(DEFAULT_DATA_DIR);
    migrated.savePlan(1, firstPlanId(migrated, 1), {{"CSCI 10", 0, "planned"}});
    json plans = migrated.plans(1);
    CHECK(plans.size() == 1);
    CHECK(plans[0]["planId"] == 7);
    CHECK(plans[0]["name"] == "Main plan");
    CHECK(plans[0]["programId"] == nullptr);
    CHECK(plans[0]["shared"] == false);  // share_token is added too, empty
    auto plan = migrated.planById(1, 7);
    CHECK(plan && (*plan)["courses"].size() == 1);
    // confirmed_through is added too, empty for students from before it.
    CHECK(!migrated.confirmedThrough(1));
    CHECK(migrated.student(1).has_value());
  }
  {
    Database reopened(path.string());  // opening again doesn't add the columns twice
    CHECK(reopened.plans(1).size() == 1);
    CHECK(!reopened.confirmedThrough(1));
    CHECK(reopened.sharePlan(1, 7, std::string(64, 'a')) == std::string(64, 'a'));
  }
  std::filesystem::remove(path);
}

static void testMigrateBeforeAccounts() {
  // A database from before accounts: its plans have no owner, so they're dropped and
  // degree_plan is recreated with student_id. Everything else still works.
  auto path = std::filesystem::temp_directory_path() / "degree_planner_old_schema_test.db";
  std::filesystem::remove(path);
  sqlite3* old = nullptr;
  sqlite3_open(path.string().c_str(), &old);
  sqlite3_exec(old, R"sql(
    CREATE TABLE degree_plan (plan_id INTEGER PRIMARY KEY, last_saved TEXT NOT NULL);
    CREATE TABLE plan_course (plan_id INTEGER, course_id INTEGER, quarter INTEGER, status TEXT, position INTEGER);
    INSERT INTO degree_plan VALUES (1, '2026-10-01T00:00:00.000Z');
    INSERT INTO plan_course VALUES (1, 1, 0, 'planned', 0);
  )sql", nullptr, nullptr, nullptr);
  sqlite3_close(old);
  {
    Database migrated(path.string());
    migrated.seed(DEFAULT_DATA_DIR);
    int studentId = migrated.createStudent("dana@scu.edu", auth::hashPassword("correct horse"), 2025);
    // The ownerless plan was dropped, so her own new "Main plan" is empty.
    auto own = firstPlan(migrated, studentId);
    CHECK(own && (*own)["courses"].empty());
    migrated.savePlan(studentId, firstPlanId(migrated, studentId), {{"CSCI 10", 0, "planned"}});
    auto plan = firstPlan(migrated, studentId);
    CHECK(plan && (*plan)["courses"].size() == 1);
  }
  std::filesystem::remove(path);
}

static void testMigrateBeforePrograms() {
  // A database from before programs: degree_requirement has no program_id or units yet.
  // They're added, and the reseed fills them in.
  auto path = std::filesystem::temp_directory_path() / "degree_planner_no_programs_test.db";
  std::filesystem::remove(path);
  sqlite3* old = nullptr;
  sqlite3_open(path.string().c_str(), &old);
  sqlite3_exec(old, R"sql(
    CREATE TABLE degree_requirement (requirement_id INTEGER PRIMARY KEY, description TEXT NOT NULL,
                                     count INTEGER NOT NULL);
    INSERT INTO degree_requirement VALUES (1, 'Lower-division computer science', 4);
  )sql", nullptr, nullptr, nullptr);
  sqlite3_close(old);
  {
    Database migrated(path.string());
    migrated.seed(DEFAULT_DATA_DIR);
    json reqs = migrated.requirements();
    CHECK(reqs.size() == 33);
    CHECK(reqs[0]["programId"] == 1);
    CHECK(reqs.back()["units"] == 16);
  }
  std::filesystem::remove(path);
}

static void testMigrateBeforeRetakes() {
  // A database from before retakes: plan_course allowed each course once per plan and had
  // no 'failed' status. It's rebuilt with every saved row kept, and retakes then save.
  auto path = std::filesystem::temp_directory_path() / "degree_planner_before_retakes_test.db";
  std::filesystem::remove(path);
  {
    Database fresh(path.string());  // today's tables, then plan_course swapped for the old one
    fresh.seed(DEFAULT_DATA_DIR);
    int studentId = fresh.createStudent("erin@scu.edu", auth::hashPassword("correct horse"), 2025);
    fresh.savePlan(studentId, firstPlanId(fresh, studentId), {{"CSCI 10", 0, "completed"}, {"MATH 11", 0, "planned"}});
  }
  sqlite3* old = nullptr;
  sqlite3_open(path.string().c_str(), &old);
  sqlite3_exec(old, R"sql(
    CREATE TABLE plan_course_old (
      plan_id   INTEGER NOT NULL REFERENCES degree_plan(plan_id) ON DELETE CASCADE,
      course_id INTEGER NOT NULL REFERENCES course(course_id) ON DELETE CASCADE,
      quarter   INTEGER NOT NULL CHECK (quarter BETWEEN 0 AND 11),
      status    TEXT NOT NULL CHECK (status IN ('planned', 'completed')),
      position  INTEGER NOT NULL,
      PRIMARY KEY (plan_id, course_id));
    INSERT INTO plan_course_old SELECT plan_id, course_id, quarter, status, position FROM plan_course;
    DROP TABLE plan_course;
    ALTER TABLE plan_course_old RENAME TO plan_course;
  )sql", nullptr, nullptr, nullptr);
  sqlite3_close(old);
  {
    Database migrated(path.string());
    migrated.seed(DEFAULT_DATA_DIR);
    auto login = migrated.findStudentByEmail("erin@scu.edu");
    CHECK(login.has_value());
    auto plan = firstPlan(migrated, login->studentId);
    CHECK(plan && (*plan)["courses"] == json::parse(R"([
      {"code": "CSCI 10", "quarter": 0, "status": "completed"},
      {"code": "MATH 11", "quarter": 0, "status": "planned"}
    ])"));
    migrated.savePlan(login->studentId, firstPlanId(migrated, login->studentId), {{"MATH 11", 0, "failed"}, {"MATH 11", 1, "planned"}});
    plan = firstPlan(migrated, login->studentId);
    CHECK(plan && (*plan)["courses"].size() == 2);

    // The rebuilt table still deletes a plan's courses with the plan.
    json copy = migrated.createPlan(login->studentId, "Copy", std::nullopt, (*plan)["planId"].get<int>());
    migrated.deletePlan(login->studentId, copy["planId"].get<int>());
  }
  auto count = [&](const char* sql) {
    sqlite3* db = nullptr;
    sqlite3_open(path.string().c_str(), &db);
    sqlite3_stmt* stmt = nullptr;
    sqlite3_prepare_v2(db, sql, -1, &stmt, nullptr);
    int n = sqlite3_step(stmt) == SQLITE_ROW ? sqlite3_column_int(stmt, 0) : -1;
    sqlite3_finalize(stmt);
    sqlite3_close(db);
    return n;
  };
  CHECK(count("SELECT COUNT(*) FROM plan_course") == 2);  // only the main plan's rows are left
  CHECK(count("SELECT COUNT(*) FROM pragma_foreign_key_list('plan_course') WHERE on_delete = 'CASCADE'") == 2);
  {
    Database again(path.string());  // a second start doesn't rebuild or lose anything
    auto login = again.findStudentByEmail("erin@scu.edu");
    auto plan = firstPlan(again, login->studentId);
    CHECK(plan && (*plan)["courses"].size() == 2);
  }
  CHECK(count("SELECT COUNT(*) FROM pragma_table_info('plan_course') WHERE pk > 0") == 3);
  std::filesystem::remove(path);
}

static void testMigrateMainPlanBackfill() {
  // Students who signed up before sign-up made a plan, and never saved one, get an empty
  // "Main plan" when the server starts. Students who already have plans get no extra one.
  auto path = std::filesystem::temp_directory_path() / "degree_planner_main_plan_test.db";
  std::filesystem::remove(path);
  int withPlan;
  {
    Database fresh(path.string());
    fresh.seed(DEFAULT_DATA_DIR);
    withPlan = fresh.createStudent("gina@scu.edu", auth::hashPassword("correct horse"), 2025);
    fresh.createPlan(withPlan, "Abroad", std::nullopt, std::nullopt);
  }
  sqlite3* old = nullptr;
  sqlite3_open(path.string().c_str(), &old);
  sqlite3_exec(old, "INSERT INTO student (email, password_hash, start_year) VALUES ('hal@scu.edu', 'x', 2024)",
               nullptr, nullptr, nullptr);
  int noPlan = static_cast<int>(sqlite3_last_insert_rowid(old));
  sqlite3_close(old);
  {
    Database restarted(path.string());
    json plans = restarted.plans(noPlan);
    CHECK(plans.size() == 1);
    CHECK(plans[0]["name"] == "Main plan");
    CHECK(plans[0]["programId"].is_null());
    CHECK(restarted.plans(withPlan).size() == 2);
  }
  {
    Database again(path.string());  // a second start adds nothing
    CHECK(again.plans(noPlan).size() == 1);
  }
  std::filesystem::remove(path);
}

static void testPlanIdsNeverReused() {
  // A deleted plan's id is never given to a new plan, even when it was the newest (#22).
  // A database from before AUTOINCREMENT is rebuilt with every plan, id and course kept.
  auto path = std::filesystem::temp_directory_path() / "degree_planner_plan_ids_test.db";
  std::filesystem::remove(path);
  int studentId;
  int mainId;
  {
    Database fresh(path.string());
    fresh.seed(DEFAULT_DATA_DIR);
    studentId = fresh.createStudent("ivy@scu.edu", auth::hashPassword("correct horse"), 2025);
    mainId = fresh.plans(studentId)[0]["planId"].get<int>();
    int newest = fresh.createPlan(studentId, "Abroad", std::nullopt, std::nullopt)["planId"].get<int>();
    fresh.deletePlan(studentId, newest);
    int next = fresh.createPlan(studentId, "Fresh", std::nullopt, std::nullopt)["planId"].get<int>();
    CHECK(next > newest);
    fresh.deletePlan(studentId, next);
    fresh.savePlan(studentId, firstPlanId(fresh, studentId), {{"CSCI 10", 0, "completed"}, {"MATH 11", 1, "planned"}});
  }
  sqlite3* old = nullptr;
  sqlite3_open(path.string().c_str(), &old);
  // The table as it was before AUTOINCREMENT, with the same rows.
  sqlite3_exec(old, R"sql(
    PRAGMA foreign_keys = OFF;
    CREATE TABLE degree_plan_old (
      plan_id    INTEGER PRIMARY KEY,
      student_id INTEGER NOT NULL REFERENCES student(student_id) ON DELETE CASCADE,
      last_saved TEXT NOT NULL,
      name       TEXT NOT NULL DEFAULT 'Main plan',
      program_id INTEGER REFERENCES program(program_id) ON DELETE SET NULL);
    INSERT INTO degree_plan_old SELECT plan_id, student_id, last_saved, name, program_id FROM degree_plan;
    DROP TABLE degree_plan;
    ALTER TABLE degree_plan_old RENAME TO degree_plan;
  )sql", nullptr, nullptr, nullptr);
  sqlite3_close(old);
  auto count = [&](const char* sql) {
    sqlite3* db = nullptr;
    sqlite3_open(path.string().c_str(), &db);
    sqlite3_stmt* stmt = nullptr;
    sqlite3_prepare_v2(db, sql, -1, &stmt, nullptr);
    int n = sqlite3_step(stmt) == SQLITE_ROW ? sqlite3_column_int(stmt, 0) : -1;
    sqlite3_finalize(stmt);
    sqlite3_close(db);
    return n;
  };
  CHECK(count("SELECT COUNT(*) FROM sqlite_master WHERE name = 'degree_plan' AND sql LIKE '%AUTOINCREMENT%'") == 0);
  {
    Database migrated(path.string());
    migrated.seed(DEFAULT_DATA_DIR);
    json plans = migrated.plans(studentId);
    CHECK(plans.size() == 1);
    CHECK(plans[0]["planId"] == mainId);
    CHECK(firstPlan(migrated, studentId) && (*firstPlan(migrated, studentId))["courses"].size() == 2);
    int copy = migrated.createPlan(studentId, "Copy", std::nullopt, mainId)["planId"].get<int>();
    migrated.deletePlan(studentId, copy);  // still deletes the copy's courses
    int next = migrated.createPlan(studentId, "Next", std::nullopt, std::nullopt)["planId"].get<int>();
    CHECK(next > copy);
  }
  CHECK(count("SELECT COUNT(*) FROM sqlite_master WHERE name = 'degree_plan' AND sql LIKE '%AUTOINCREMENT%'") == 1);
  CHECK(count("SELECT COUNT(*) FROM plan_course") == 2);
  CHECK(count("SELECT COUNT(*) FROM pragma_foreign_key_list('plan_course') WHERE \"table\" = 'degree_plan'") == 1);
  {
    Database again(path.string());  // a second start keeps everything
    CHECK(again.plans(studentId).size() == 2);
    CHECK((*firstPlan(again, studentId))["courses"].size() == 2);
  }
  std::filesystem::remove(path);
}

static void testRebuildKeepsShareToken() {
  // Rebuilding degree_plan for AUTOINCREMENT keeps every column it has, including a share
  // link, in case a database has one before it was rebuilt.
  auto path = std::filesystem::temp_directory_path() / "degree_planner_rebuild_share_test.db";
  std::filesystem::remove(path);
  int studentId;
  {
    Database fresh(path.string());
    fresh.seed(DEFAULT_DATA_DIR);
    studentId = fresh.createStudent("jo@scu.edu", auth::hashPassword("correct horse"), 2025);
    fresh.sharePlan(studentId, firstPlanId(fresh, studentId), std::string(64, 'd'));
  }
  sqlite3* old = nullptr;
  sqlite3_open(path.string().c_str(), &old);
  sqlite3_exec(old, R"sql(
    PRAGMA foreign_keys = OFF;
    CREATE TABLE degree_plan_old (
      plan_id     INTEGER PRIMARY KEY,
      student_id  INTEGER NOT NULL REFERENCES student(student_id) ON DELETE CASCADE,
      last_saved  TEXT NOT NULL,
      name        TEXT NOT NULL DEFAULT 'Main plan',
      program_id  INTEGER REFERENCES program(program_id) ON DELETE SET NULL,
      share_token TEXT);
    INSERT INTO degree_plan_old SELECT plan_id, student_id, last_saved, name, program_id, share_token FROM degree_plan;
    DROP TABLE degree_plan;
    ALTER TABLE degree_plan_old RENAME TO degree_plan;
  )sql", nullptr, nullptr, nullptr);
  sqlite3_close(old);
  {
    Database migrated(path.string());
    CHECK(migrated.plans(studentId)[0]["shared"] == true);
    CHECK(migrated.sharedPlan(std::string(64, 'd')).has_value());
  }
  std::filesystem::remove(path);
}

static void testServerError() {
  // A database error is a 500 with a generic message, not a crash, and the server keeps
  // answering. Dropping plan_credit behind the server's back makes loading a plan fail.
  auto path = std::filesystem::temp_directory_path() / "degree_planner_server_error_test.db";
  std::filesystem::remove(path);
  {
    Database broken(path.string());
    broken.seed(DEFAULT_DATA_DIR);
    httplib::Server errorServer;
    registerRoutes(errorServer, broken);
    int errorPort = errorServer.bind_to_any_port("127.0.0.1");
    std::thread errorThread([&] { errorServer.listen_after_bind(); });
    errorServer.wait_until_ready();

    httplib::Client c("127.0.0.1", errorPort);
    auto signup = post(c, "/api/signup", {{"email", "lee@scu.edu"}, {"password", "correct horse"}, {"startYear", 2025}});
    c.set_default_headers({{"Cookie", sessionCookie(signup)}});
    std::string planUrl = "/api/me/plans/" + std::to_string(body(c.Get("/api/me/plans"))[0].value("planId", 0));
    CHECK(status(c.Get(planUrl)) == 200);

    sqlite3* other = nullptr;
    sqlite3_open(path.string().c_str(), &other);
    sqlite3_exec(other, "DROP TABLE plan_credit", nullptr, nullptr, nullptr);
    sqlite3_close(other);

    std::cerr << "(The next line is the expected log of a test's server error.)\n";
    auto failed = c.Get(planUrl);
    CHECK(status(failed) == 500);
    CHECK(body(failed) == json({{"error", "Internal server error"}}));
    CHECK(status(c.Get("/api/courses")) == 200);

    errorServer.stop();
    errorThread.join();
  }
  std::filesystem::remove(path);
}

static void testSantaClaraDate() {
  // "Today" is the date in Santa Clara (America/Los_Angeles), whatever the server's own time
  // zone: UTC-8, or UTC-7 from the second Sunday in March to the first Sunday in November.
  auto same = [](Date a, Date b) { return a.year == b.year && a.month == b.month && a.day == b.day; };
  CHECK(same(santaClaraDate(1797321599), {2026, 12, 14}));  // 2026-12-15 07:59:59 UTC
  CHECK(same(santaClaraDate(1797321600), {2026, 12, 15}));  // 08:00 UTC is midnight PST
  CHECK(same(santaClaraDate(1781506799), {2026, 6, 14}));   // 2026-06-15 06:59:59 UTC
  CHECK(same(santaClaraDate(1781506800), {2026, 6, 15}));   // 07:00 UTC is midnight PDT
  CHECK(same(santaClaraDate(1772955000), {2026, 3, 7}));    // 2026-03-08 07:30 UTC, still PST
  CHECK(same(santaClaraDate(1773041400), {2026, 3, 9}));    // 2026-03-09 07:30 UTC, now PDT
  CHECK(same(santaClaraDate(1793518200), {2026, 11, 1}));   // 2026-11-01 07:30 UTC, still PDT
  CHECK(same(santaClaraDate(1793604600), {2026, 11, 1}));   // 2026-11-02 07:30 UTC, now PST
  CHECK(same(santaClaraDate(1798790399), {2026, 12, 31}));  // 2027-01-01 07:59:59 UTC
}

static void testQuarterEnds() {
  // A quarter ends on Dec 15 (Fall), Mar 25 (Winter) or Jun 15 (Spring) of its school year,
  // and can be confirmed from that day on.
  Database dates(":memory:");
  dates.seed(DEFAULT_DATA_DIR);
  int studentId = dates.createStudent("sam@scu.edu", auth::hashPassword("correct horse"), 2025);
  int planId = firstPlanId(dates, studentId);
  auto canConfirm = [&](int quarter, Date today) {
    try {
      dates.confirmQuarters(studentId, planId, quarter, today);
      return true;
    } catch (const RuleViolation&) {
      return false;
    }
  };
  CHECK(!canConfirm(0, {2025, 12, 14}));
  CHECK(canConfirm(0, {2025, 12, 15}));  // Year 1 Fall: Fall 2025
  CHECK(!canConfirm(1, {2026, 3, 24}));
  CHECK(canConfirm(1, {2026, 3, 25}));  // Year 1 Winter: Winter 2026
  CHECK(!canConfirm(2, {2026, 6, 14}));
  CHECK(canConfirm(2, {2026, 6, 15}));  // Year 1 Spring
  CHECK(!canConfirm(3, {2026, 6, 16}));  // Year 2 Fall hasn't started
  CHECK(canConfirm(3, {2026, 12, 15}));
  CHECK(!canConfirm(11, {2029, 6, 14}));
  CHECK(canConfirm(11, {2029, 6, 15}));  // Year 4 Spring: Spring 2029
  CHECK(dates.confirmedThrough(studentId) == 11);
  CHECK(!canConfirm(5, {2026, 1, 1}));  // a rejected confirm leaves the last one as it was
  CHECK(dates.confirmedThrough(studentId) == 11);
  CHECK(canConfirm(2, {2030, 1, 1}));  // confirming an earlier quarter lowers it
  CHECK(dates.confirmedThrough(studentId) == 2);
}

// The input checks on their own, without a server, so a failure points at the check itself.
static void testIsValidEmail() {
  CHECK(isValidEmail("ana@scu.edu"));
  CHECK(isValidEmail("a.b+tag@mail.scu.edu"));
  CHECK(!isValidEmail(""));
  CHECK(!isValidEmail("ana"));
  CHECK(!isValidEmail("@scu.edu"));
  CHECK(!isValidEmail("ana@scu"));
  CHECK(!isValidEmail("ana@.scu.edu"));
  CHECK(!isValidEmail("ana@scu.edu."));
  CHECK(!isValidEmail("ana@scu..edu"));
  CHECK(!isValidEmail("ana@b@scu.edu"));
  CHECK(!isValidEmail("ana b@scu.edu"));
  CHECK(!isValidEmail("ana\t@scu.edu"));
  CHECK(!isValidEmail("\"ana\"@scu.edu"));
  CHECK(!isValidEmail("\xC3\xA9@scu.edu"));  // é: not ASCII
  // 254 characters is the most allowed.
  const std::string domain = "@scu.edu";
  CHECK(isValidEmail(std::string(254 - domain.size(), 'a') + domain));
  CHECK(!isValidEmail(std::string(255 - domain.size(), 'a') + domain));
}

static void testNormalizeEmail() {
  CHECK(normalizeEmail("  Ana@SCU.edu ") == "ana@scu.edu");
  CHECK(normalizeEmail("\xC2\xA0" "ana@scu.edu") == "ana@scu.edu");  // no-break space
}

static void testTrimmed() {
  CHECK(trimmed("") == "");
  CHECK(trimmed("   ") == "");
  CHECK(trimmed(" \t\nplan\r ") == "plan");
  CHECK(trimmed("two words") == "two words");
  CHECK(trimmed("a b ") == "a b");
  // The Unicode spaces JavaScript's trim() removes, at either end but not in the middle.
  CHECK(trimmed("\xE3\x80\x80Spaced\xC2\xA0\xE2\x80\xAF") == "Spaced");
  CHECK(trimmed("\xEF\xBB\xBF" "a" "\xE2\x80\xA8") == "a");
  CHECK(trimmed("a\xC2\xA0" "b") == "a\xC2\xA0" "b");
  CHECK(trimmed("\xC2\xA0 \xE2\x80\x83\xE2\x80\xA8\xEF\xBB\xBF").empty());
  // A non-space character that shares a first byte with a space is kept.
  CHECK(trimmed("\xE2\x80\x8B") == "\xE2\x80\x8B");  // zero-width space: trim() keeps it too
}

static void testCharacterCount() {
  CHECK(utf8Length("") == 0);
  CHECK(utf8Length("plan") == 4);
  CHECK(utf8Length("\xC3\xA9") == 1);          // é, 2 bytes
  CHECK(utf8Length("\xE3\x80\x80") == 1);      // ideographic space, 3 bytes
  CHECK(utf8Length("\xF0\x9F\x93\x9A") == 1);  // an emoji, 4 bytes
  CHECK(utf8Length("caf\xC3\xA9") == 4);
}

static void testControlCharacters() {
  CHECK(!hasControlCharacter("Plan A"));
  CHECK(!hasControlCharacter("caf\xC3\xA9"));
  CHECK(hasControlCharacter(std::string("a\0b", 3)));
  CHECK(hasControlCharacter("Tab\there"));
  CHECK(hasControlCharacter("Delete\x7f"));
}

static void testParseId() {
  CHECK(parseId(json(1)) == 1);
  CHECK(parseId(json(2147483647)) == 2147483647);
  CHECK(!parseId(json(0)));
  CHECK(!parseId(json(-1)));
  CHECK(!parseId(json(2147483648LL)));
  CHECK(!parseId(json::parse("18446744073709551615")));  // 2^64 - 1, unsigned in nlohmann
  CHECK(integerOf(json::parse("18446744073709551615")) == INT64_MAX);
}

// The error a credit gets, or "" if it parses.
static std::string creditError(const json& credit) {
  try {
    parseCredit(credit);
    return "";
  } catch (const BadRequest& e) {
    return e.what();
  }
}

static void testParseCredit() {
  PlanCredit credit = parseCredit(
      {{"kind", "ap"}, {"description", "  AP Calculus BC "}, {"units", 8}, {"requirementId", 3}, {"courseCode", "MATH 11"}});
  CHECK(credit.kind == "ap");
  CHECK(credit.description == "AP Calculus BC");
  CHECK(credit.units == 8);
  CHECK(credit.requirementId == 3);
  CHECK(credit.courseCode == std::optional<std::string>("MATH 11"));

  PlanCredit bare = parseCredit({{"kind", "core"}, {"description", "x"}, {"units", 1}, {"requirementId", nullptr}});
  CHECK(!bare.requirementId);
  CHECK(!bare.courseCode);

  const json ok = {{"kind", "elective"}, {"description", "Units"}, {"units", 4}};
  auto with = [&](const std::string& key, const json& value) {
    json changed = ok;
    changed[key] = value;
    return changed;
  };
  CHECK(creditError(ok) == "");
  CHECK(creditError(json::array()) == "Each credit must be an object");
  CHECK(creditError(with("kind", "minor")) ==
        "\"kind\" must be \"core\", \"elective\", \"ap\", \"transfer\" or \"abroad\"");
  CHECK(creditError(with("description", "\xC2\xA0 ")) == "A credit's \"description\" can't be empty");
  CHECK(creditError(with("description", "a\nb")) == "A credit's \"description\" can't contain control characters");
  CHECK(creditError(with("description", std::string(100, 'x'))) == "");
  CHECK(creditError(with("description", std::string(101, 'x'))) ==
        "A credit's \"description\" must be at most 100 characters");
  CHECK(creditError(with("units", 0)) == "A credit's \"units\" must be 1 to 60");
  CHECK(creditError(with("units", 60)) == "");
  CHECK(creditError(with("units", 61)) == "A credit's \"units\" must be 1 to 60");
  CHECK(creditError(with("units", 4294967297LL)) == "A credit's \"units\" must be 1 to 60");
  CHECK(creditError(with("units", "4")) == "Each credit needs an integer \"units\"");
  CHECK(creditError(with("requirementId", "3")) == "\"requirementId\" must be an integer or null");
  CHECK(creditError(with("requirementId", 0)) == "Requirement 0 doesn't exist");
  CHECK(creditError(with("courseCode", 11)) == "\"courseCode\" must be a course code or null");
  // The first problem wins, in field order.
  json twoMistakes = with("units", 0);
  twoMistakes["kind"] = "minor";
  CHECK(creditError(twoMistakes) == "\"kind\" must be \"core\", \"elective\", \"ap\", \"transfer\" or \"abroad\"");
}

struct Test {
  const char* name;
  void (*run)();
};

// CMakeLists.txt reads this list to register each test with ctest, so keep one per line.
#define NAMED(test) {#test, test}
const Test kTests[] = {
    NAMED(testCourses),
    NAMED(testRequirements),
    NAMED(testSignUp),
    NAMED(testAuthNeedsJson),
    NAMED(testLogin),
    NAMED(testSessions),
    NAMED(testSignUpMakesMainPlan),
    NAMED(testOldPlanRoutesGone),
    NAMED(testSavePlanRoundTrip),
    NAMED(testSavePlanReplaces),
    NAMED(testSavePlanRejectsBadBodies),
    NAMED(testSavePlanRetakes),
    NAMED(testSavePlanUnitLimit),
    NAMED(testSavePlanOnlyOwnPlan),
    NAMED(testPlansNeedLogin),
    NAMED(testPlanList),
    NAMED(testCreatePlanCopy),
    NAMED(testCreateEmptyPlan),
    NAMED(testPlanNameLength),
    NAMED(testCreatePlanRejectsBadBodies),
    NAMED(testPlanNameTrimsUnicodeSpaces),
    NAMED(testPatchPlan),
    NAMED(testPutSavesOnePlan),
    NAMED(testOtherStudentsPlansNotFound),
    NAMED(testPlanIdsInUrl),
    NAMED(testDeletePlan),
    NAMED(testPlanLimit),
    NAMED(testCredits),
    NAMED(testCreditCourseCodes),
    NAMED(testCreditTextWithNul),
    NAMED(testUnlistedCourseRoundTrip),
    NAMED(testUnlistedCourseRules),
    NAMED(testConfirmedUnlistedCourses),
    NAMED(testConfirmUnlistedNameConflict),
    NAMED(testConfirmNeedsLogin),
    NAMED(testConfirmRejectsBadBodies),
    NAMED(testConfirmCopiesPastQuarters),
    NAMED(testConfirmNeedsResults),
    NAMED(testConfirmRetakeConflict),
    NAMED(testNewPlanStartsWithConfirmedQuarters),
    NAMED(testUnlockConfirmedQuarters),
    NAMED(testConfirmQuarterNotEnded),
    NAMED(testConfirmedQuartersKeepCourses),
    NAMED(testPrograms),
    NAMED(testNotFound),
    NAMED(testBodyTooLarge),
    NAMED(testReseedKeepsPlans),
    NAMED(testShareLinks),
    NAMED(testNeverSavedPlans),
    NAMED(testPersistence),
    NAMED(testMigrateCreditCourse),
    NAMED(testMigrateSeveralPlans),
    NAMED(testMigrateBeforeAccounts),
    NAMED(testMigrateBeforePrograms),
    NAMED(testMigrateBeforeRetakes),
    NAMED(testMigrateMainPlanBackfill),
    NAMED(testPlanIdsNeverReused),
    NAMED(testRebuildKeepsShareToken),
    NAMED(testServerError),
    NAMED(testSantaClaraDate),
    NAMED(testQuarterEnds),
    NAMED(testIsValidEmail),
    NAMED(testNormalizeEmail),
    NAMED(testTrimmed),
    NAMED(testCharacterCount),
    NAMED(testControlCharacters),
    NAMED(testParseId),
    NAMED(testParseCredit),
};

int main(int argc, char** argv) {
  auth::init();
  const std::string only = argc > 1 ? argv[1] : "";
  int ran = 0;
  int failed = 0;
  for (const Test& test : kTests) {
    if (!only.empty() && only != test.name) continue;
    ++ran;
    int before = failures;
    try {
      test.run();
    } catch (const std::exception& e) {
      std::cerr << "FAILED: threw " << e.what() << std::endl;
      ++failures;
    }
    bool passed = failures == before;
    if (!passed) ++failed;
    std::cout << (passed ? "PASS " : "FAIL ") << test.name << std::endl;
  }
  if (ran == 0) {
    std::cerr << "No test named " << only << "\n";
    return 1;
  }
  if (failed == 0) {
    std::cout << (only.empty() ? "All API tests passed" : "Passed") << " (" << ran << " tests)\n";
  } else {
    std::cout << failed << " of " << ran << " tests failed\n";
  }
  return failed == 0 ? 0 : 1;
}
