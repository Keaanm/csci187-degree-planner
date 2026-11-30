#include "Database.h"

#include <algorithm>
#include <fstream>
#include <map>
#include <set>

#include <sqlite3.h>

#include "DatabaseDetail.h"

using nlohmann::json;

namespace {

json readJsonFile(const std::string& path) {
  std::ifstream in(path);
  if (!in) throw std::runtime_error("Can't open " + path);
  return json::parse(in);
}

// Same limit and quarter names as the frontend (src/DegreePlan.ts).
constexpr int kMaxUnitsPerQuarter = 18;

// Plenty for "what if" plans; stops someone filling the database with them.
constexpr int kMaxPlans = 20;

std::string quarterLabel(int quarter) {
  static const char* terms[] = {"Fall", "Winter", "Spring"};
  return "Year " + std::to_string(quarter / 3 + 1) + " " + terms[quarter % 3];
}

json lastSavedJson(const std::string& lastSaved) {
  return lastSaved == NEVER_SAVED ? json(nullptr) : json(lastSaved);
}

// A credit stands in for a course the student doesn't otherwise have, so a plan can't have
// both the course and a credit for it, whatever the course's status.
void checkCreditCourses(const std::vector<PlanRow>& rows, const std::set<std::string>& creditCourses,
                        const std::string& errorPrefix = "") {
  for (const auto& row : rows) {
    if (creditCourses.count(row.code)) {
      throw BadRequest(errorPrefix + row.code + " is already in the plan, so a credit can't also stand in for it");
    }
  }
}

// A course can be in a plan more than once only if every attempt but the last is failed,
// and each attempt is in a later quarter than the one before. Rows can be in any order.
// The frontend's DegreePlan.addCourse and setStatus follow the same rule.
void checkAttempts(const std::vector<PlanRow>& rows, const std::string& errorPrefix = "") {
  std::map<std::string, std::vector<const PlanRow*>> attempts;  // code -> its rows
  for (const auto& row : rows) attempts[row.code].push_back(&row);
  for (auto& [code, list] : attempts) {
    std::stable_sort(list.begin(), list.end(),
                     [](const PlanRow* a, const PlanRow* b) { return a->quarter < b->quarter; });
    for (size_t i = 1; i < list.size(); ++i) {
      if (list[i]->quarter == list[i - 1]->quarter) {
        throw BadRequest(errorPrefix + code + " is in " + quarterLabel(list[i]->quarter) + " more than once");
      }
      if (list[i - 1]->status != "failed") {
        throw BadRequest(errorPrefix + code +
                         " is in the plan more than once; only a failed attempt can be retaken");
      }
    }
  }
}

}  // namespace

Database::Database(const std::string& path) {
  if (sqlite3_open(path.c_str(), &db_) != SQLITE_OK) {
    std::string message = sqlite3_errmsg(db_);
    sqlite3_close(db_);
    throw std::runtime_error("Can't open database " + path + ": " + message);
  }
  exec("PRAGMA foreign_keys = ON");
  migrate();
}

Database::~Database() { sqlite3_close(db_); }

void Database::exec(const std::string& sql) {
  char* error = nullptr;
  if (sqlite3_exec(db_, sql.c_str(), nullptr, nullptr, &error) != SQLITE_OK) {
    std::string message = error ? error : "unknown error";
    sqlite3_free(error);
    throw std::runtime_error("SQL error: " + message);
  }
}

void Database::seed(const std::string& dataDir) {
  json courseData = readJsonFile(dataDir + "/courses.json");
  json requirementData = readJsonFile(dataDir + "/requirements.json");
  json programData = readJsonFile(dataDir + "/programs.json");

  std::lock_guard<std::mutex> lock(mutex_);
  exec("BEGIN");
  try {
    std::map<std::string, int> courseIds = seedCourses(courseData);
    seedPrerequisites(courseData, courseIds);
    // Requirements are deleted first because they point at programs.
    exec("DELETE FROM course_requirement");
    exec("DELETE FROM degree_requirement");
    std::map<std::string, int> programIds = seedPrograms(programData);
    seedRequirements(requirementData, courseIds, programIds);
    exec("COMMIT");
  } catch (...) {
    exec("ROLLBACK");
    throw;
  }
}

std::map<std::string, int> Database::seedCourses(const json& courseData) {
  // Upsert by code so course_ids (and the saved plans that use them) survive a reseed.
  Statement upsert(db_, R"sql(
    INSERT INTO course (code, title, units, description) VALUES (?, ?, ?, ?)
    ON CONFLICT(code) DO UPDATE SET
      title = excluded.title, units = excluded.units, description = excluded.description)sql");
  std::set<std::string> offered;
  for (const auto& c : courseData) {
    std::string code = c.at("code");
    offered.insert(code);
    upsert.bind(1, code).bind(2, c.at("title").get<std::string>())
        .bind(3, c.at("units").get<int>()).bind(4, c.at("description").get<std::string>());
    upsert.run();
  }

  // Courses dropped from the list are removed (and so are plan rows that used them).
  std::vector<std::string> dropped;
  {
    Statement all(db_, "SELECT code FROM course");
    while (all.step()) {
      if (!offered.count(all.textAt(0))) dropped.push_back(all.textAt(0));
    }
  }
  Statement drop(db_, "DELETE FROM course WHERE code = ?");
  for (const auto& code : dropped) {
    drop.bind(1, code);
    drop.run();
  }

  std::map<std::string, int> ids;
  Statement all(db_, "SELECT code, course_id FROM course");
  while (all.step()) ids[all.textAt(0)] = all.intAt(1);
  return ids;
}

void Database::seedPrerequisites(const json& courseData, const std::map<std::string, int>& courseIds) {
  exec("DELETE FROM course_prerequisite");
  Statement prereq(db_,
      "INSERT OR IGNORE INTO course_prerequisite (course_id, prerequisite_id, prereq_group) VALUES (?, ?, ?)");
  for (const auto& c : courseData) {
    int courseId = courseIds.at(c.at("code").get<std::string>());
    int group = 0;
    for (const auto& alternatives : c.at("prerequisites")) {
      for (const auto& code : alternatives) {
        auto it = courseIds.find(code.get<std::string>());
        if (it == courseIds.end()) {
          throw std::runtime_error(c.at("code").get<std::string>() + " lists the prerequisite " +
                                   code.get<std::string>() + ", which isn't in courses.json");
        }
        prereq.bind(1, courseId).bind(2, it->second).bind(3, group);
        prereq.run();
      }
      ++group;
    }
  }
}

std::map<std::string, int> Database::seedPrograms(const json& programData) {
  // Program ids are their position in programs.json, starting at 1. Upserted by id, not
  // deleted and reinserted, so anything that points at a program keeps pointing at it.
  Statement program(db_, R"sql(
    INSERT INTO program (program_id, name, kind) VALUES (?, ?, ?)
    ON CONFLICT(program_id) DO UPDATE SET name = excluded.name, kind = excluded.kind)sql");
  std::map<std::string, int> programIds;  // name -> program_id
  int programId = 1;
  for (const auto& p : programData) {
    std::string kind = p.at("kind");
    if (kind != "major" && kind != "emphasis" && kind != "core") {
      throw std::runtime_error("programs.json: \"" + kind + "\" isn't major, emphasis or core");
    }
    std::string name = p.at("name");
    programIds[name] = programId;
    program.bind(1, programId++).bind(2, name).bind(3, kind);
    program.run();
  }
  Statement dropPrograms(db_, "DELETE FROM program WHERE program_id >= ?");
  dropPrograms.bind(1, programId);
  dropPrograms.run();
  return programIds;
}

void Database::seedRequirements(const json& requirementData, const std::map<std::string, int>& courseIds,
                                const std::map<std::string, int>& programIds) {
  // Requirement ids are their position in requirements.json, starting at 1.
  Statement requirement(db_, R"sql(
    INSERT INTO degree_requirement (requirement_id, description, count, program_id, units)
    VALUES (?, ?, ?, ?, ?))sql");
  Statement satisfies(db_,
      "INSERT OR IGNORE INTO course_requirement (course_id, requirement_id, position) VALUES (?, ?, ?)");
  int requirementId = 1;
  for (const auto& r : requirementData) {
    const auto& courses = r.at("courses");
    std::string description = r.at("description");
    int count = r.contains("count") ? r.at("count").get<int>() : static_cast<int>(courses.size());
    auto owner = programIds.find(r.at("program").get<std::string>());
    if (owner == programIds.end()) {
      throw std::runtime_error("requirements.json: \"" + description + "\" names the program \"" +
                               r.at("program").get<std::string>() + "\", which isn't in programs.json");
    }
    requirement.bind(1, requirementId).bind(2, description).bind(3, count).bind(4, owner->second);
    if (r.contains("units")) requirement.bind(5, r.at("units").get<int>());  // left unbound: NULL
    requirement.run();
    int position = 0;
    for (const auto& code : courses) {
      auto it = courseIds.find(code.get<std::string>());
      if (it == courseIds.end()) {
        throw std::runtime_error("requirements.json lists " + code.get<std::string>() +
                                 ", which isn't in courses.json");
      }
      satisfies.bind(1, it->second).bind(2, requirementId).bind(3, position++);
      satisfies.run();
    }
    ++requirementId;
  }
}

json Database::courses() {
  std::lock_guard<std::mutex> lock(mutex_);
  json result = json::array();
  std::map<int, size_t> index;  // course_id -> position in result
  Statement all(db_, "SELECT course_id, code, title, description, units FROM course ORDER BY course_id");
  while (all.step()) {
    index[all.intAt(0)] = result.size();
    result.push_back({{"code", all.textAt(1)},
                      {"title", all.textAt(2)},
                      {"description", all.textAt(3)},
                      {"units", all.intAt(4)},
                      {"prerequisites", json::array()}});
  }
  Statement prereqs(db_, R"sql(
    SELECT p.course_id, p.prereq_group, c.code FROM course_prerequisite p
    JOIN course c ON c.course_id = p.prerequisite_id
    ORDER BY p.course_id, p.prereq_group, p.rowid)sql");
  while (prereqs.step()) {
    auto& groups = result[index.at(prereqs.intAt(0))]["prerequisites"];
    size_t group = static_cast<size_t>(prereqs.intAt(1));
    while (groups.size() <= group) groups.push_back(json::array());
    groups[group].push_back(prereqs.textAt(2));
  }
  return result;
}

json Database::requirements() {
  std::lock_guard<std::mutex> lock(mutex_);
  json result = json::array();
  Statement all(db_, R"sql(
    SELECT r.requirement_id, r.description, r.count, r.program_id, r.units, c.code
    FROM degree_requirement r
    LEFT JOIN course_requirement cr ON cr.requirement_id = r.requirement_id
    LEFT JOIN course c ON c.course_id = cr.course_id
    ORDER BY r.requirement_id, cr.position)sql");
  int current = -1;
  while (all.step()) {
    if (all.intAt(0) != current) {
      current = all.intAt(0);
      result.push_back({{"requirementId", current},
                        {"description", all.textAt(1)},
                        {"count", all.intAt(2)},
                        {"programId", all.intAt(3)},
                        {"units", all.isNull(4) ? json(nullptr) : json(all.intAt(4))},
                        {"courses", json::array()}});
    }
    if (!all.isNull(5)) result.back()["courses"].push_back(all.textAt(5));
  }
  return result;
}

json Database::programs() {
  std::lock_guard<std::mutex> lock(mutex_);
  json result = json::array();
  Statement all(db_, "SELECT program_id, name, kind FROM program ORDER BY program_id");
  while (all.step()) {
    result.push_back({{"programId", all.intAt(0)}, {"name", all.textAt(1)}, {"kind", all.textAt(2)}});
  }
  return result;
}

std::optional<json> Database::planById(int studentId, int planId) {
  std::lock_guard<std::mutex> lock(mutex_);
  if (!ownsPlan(studentId, planId)) return std::nullopt;
  return planWithCourses(planId);
}

json Database::planWithCourses(int planId) {
  Statement find(db_, "SELECT last_saved FROM degree_plan WHERE plan_id = ?");
  find.bind(1, planId);
  find.step();
  json result = {
      {"planId", planId}, {"lastSaved", lastSavedJson(find.textAt(0))}, {"courses", json::array()}, {"credits", json::array()}};

  Statement rows(db_, R"sql(
    SELECT c.code, pc.quarter, pc.status FROM plan_course pc
    JOIN course c ON c.course_id = pc.course_id
    WHERE pc.plan_id = ? ORDER BY pc.quarter, pc.position)sql");
  rows.bind(1, planId);
  while (rows.step()) {
    result["courses"].push_back(
        {{"code", rows.textAt(0)}, {"quarter", rows.intAt(1)}, {"status", rows.textAt(2)}});
  }

  Statement credits(db_, R"sql(
    SELECT pc.kind, pc.description, pc.units, pc.requirement_id, c.code FROM plan_credit pc
    LEFT JOIN course c ON c.course_id = pc.course_id
    WHERE pc.plan_id = ? ORDER BY pc.position)sql");
  credits.bind(1, planId);
  while (credits.step()) {
    json requirementId = credits.isNull(3) ? json(nullptr) : json(credits.intAt(3));
    json courseCode = credits.isNull(4) ? json(nullptr) : json(credits.textAt(4));
    result["credits"].push_back({{"kind", credits.textAt(0)}, {"description", credits.textAt(1)},
                                 {"units", credits.intAt(2)}, {"requirementId", requirementId},
                                 {"courseCode", courseCode}});
  }
  return result;
}

std::set<std::string> Database::creditCourses(int planId) {
  Statement find(db_, R"sql(
    SELECT c.code FROM plan_credit pc JOIN course c ON c.course_id = pc.course_id WHERE pc.plan_id = ?)sql");
  find.bind(1, planId);
  std::set<std::string> codes;
  while (find.step()) codes.insert(find.textAt(0));
  return codes;
}

bool Database::ownsPlan(int studentId, int planId) {
  Statement find(db_, "SELECT 1 FROM degree_plan WHERE plan_id = ? AND student_id = ?");
  find.bind(1, planId).bind(2, studentId);
  return find.step();
}

json Database::planSummary(int planId) {
  Statement find(db_, "SELECT name, program_id, last_saved, share_token IS NOT NULL FROM degree_plan WHERE plan_id = ?");
  find.bind(1, planId);
  find.step();
  return {{"planId", planId},
          {"name", find.textAt(0)},
          {"programId", find.isNull(1) ? json(nullptr) : json(find.intAt(1))},
          {"lastSaved", lastSavedJson(find.textAt(2))},
          {"shared", find.intAt(3) != 0}};
}

void Database::checkEmphasis(std::optional<int> programId) {
  if (!programId) return;
  Statement find(db_, "SELECT 1 FROM program WHERE program_id = ? AND kind = 'emphasis'");
  find.bind(1, *programId);
  if (!find.step()) throw BadRequest("\"programId\" must be an emphasis");
}

json Database::plans(int studentId) {
  std::lock_guard<std::mutex> lock(mutex_);
  json result = json::array();
  std::vector<int> ids;
  {
    Statement all(db_, "SELECT plan_id FROM degree_plan WHERE student_id = ? ORDER BY plan_id");
    all.bind(1, studentId);
    while (all.step()) ids.push_back(all.intAt(0));
  }
  for (int id : ids) result.push_back(planSummary(id));
  return result;
}

json Database::createPlan(int studentId, const std::string& name, std::optional<int> programId,
                          std::optional<int> copyFrom) {
  std::lock_guard<std::mutex> lock(mutex_);
  if (copyFrom && !ownsPlan(studentId, *copyFrom)) throw NotFound("Plan not found");
  checkEmphasis(programId);
  Statement count(db_, "SELECT COUNT(*) FROM degree_plan WHERE student_id = ?");
  count.bind(1, studentId);
  count.step();
  if (count.intAt(0) >= kMaxPlans) throw BadRequest("You can have at most " + std::to_string(kMaxPlans) + " plans");
  int planId;
  exec("BEGIN");
  try {
    Statement create(db_, "INSERT INTO degree_plan (student_id, last_saved, name, program_id) VALUES (?, ?, ?, ?)");
    // A copy's courses are saved, so it has a save time. A new plan hasn't been saved yet,
    // even when it starts with the student's confirmed quarters.
    create.bind(1, studentId).bind(2, copyFrom ? nowIso() : NEVER_SAVED).bind(3, name);
    if (programId) create.bind(4, *programId);  // left unbound, it's NULL
    create.run();
    planId = static_cast<int>(sqlite3_last_insert_rowid(db_));
    if (copyFrom) {
      // Every column but plan_id, so the copy keeps whatever plan_course stores.
      Statement copy(db_, R"sql(
        INSERT INTO plan_course (plan_id, course_id, quarter, status, position)
          SELECT ?, course_id, quarter, status, position FROM plan_course WHERE plan_id = ?)sql");
      copy.bind(1, planId).bind(2, *copyFrom);
      copy.run();
      Statement copyCredits(db_, R"sql(
        INSERT INTO plan_credit (plan_id, kind, description, units, requirement_id, course_id, position)
          SELECT ?, kind, description, units, requirement_id, course_id, position FROM plan_credit WHERE plan_id = ?)sql");
      copyCredits.bind(1, planId).bind(2, *copyFrom);
      copyCredits.run();
    } else {
      // The past is the same in every plan, so a plan with no courses still starts with the
      // quarters the student confirmed, copied from their oldest other plan.
      Statement confirmed(db_, "SELECT confirmed_through FROM student WHERE student_id = ?");
      confirmed.bind(1, studentId);
      if (confirmed.step() && !confirmed.isNull(0)) {
        Statement copyPast(db_, R"sql(
          INSERT INTO plan_course (plan_id, course_id, quarter, status, position)
            SELECT ?, course_id, quarter, status, position FROM plan_course
            WHERE quarter <= ? AND plan_id = (
              SELECT MIN(plan_id) FROM degree_plan WHERE student_id = ? AND plan_id <> ?))sql");
        copyPast.bind(1, planId).bind(2, confirmed.intAt(0)).bind(3, studentId).bind(4, planId);
        copyPast.run();
      }
    }
    exec("COMMIT");
  } catch (...) {
    exec("ROLLBACK");
    throw;
  }
  // After the try: once COMMIT has run there's no transaction left to roll back.
  return planSummary(planId);
}

json Database::updatePlan(int studentId, int planId, const PlanChanges& changes) {
  std::lock_guard<std::mutex> lock(mutex_);
  if (!ownsPlan(studentId, planId)) throw NotFound("Plan not found");
  if (changes.changeProgram) checkEmphasis(changes.programId);
  if (changes.name) {
    Statement rename(db_, "UPDATE degree_plan SET name = ? WHERE plan_id = ?");
    rename.bind(1, *changes.name).bind(2, planId);
    rename.run();
  }
  if (changes.changeProgram) {
    Statement program(db_, "UPDATE degree_plan SET program_id = ? WHERE plan_id = ?");
    if (changes.programId) program.bind(1, *changes.programId);  // left unbound, it's NULL
    program.bind(2, planId);
    program.run();
  }
  return planSummary(planId);
}

void Database::deletePlan(int studentId, int planId) {
  std::lock_guard<std::mutex> lock(mutex_);
  if (!ownsPlan(studentId, planId)) throw NotFound("Plan not found");
  Statement count(db_, "SELECT COUNT(*) FROM degree_plan WHERE student_id = ?");
  count.bind(1, studentId);
  count.step();
  if (count.intAt(0) <= 1) throw BadRequest("You need at least one plan");
  // Its courses and credits go with it (ON DELETE CASCADE), and so does its share link.
  Statement remove(db_, "DELETE FROM degree_plan WHERE plan_id = ?");
  remove.bind(1, planId);
  remove.run();
}

// The past is the same in every plan (confirmQuarters copies it into all of them), so a
// save can't change which courses a confirmed quarter has, only their results. "Change
// results" PUTs new results right before PATCH /api/me, so those must stay allowed.
// courseIds[i] is rows[i]'s course.
void Database::checkConfirmedQuarters(int studentId, int planId, const std::vector<PlanRow>& rows,
                                      const std::vector<int>& courseIds) {
  Statement confirmed(db_, "SELECT confirmed_through FROM student WHERE student_id = ?");
  confirmed.bind(1, studentId);
  if (!confirmed.step() || confirmed.isNull(0)) return;
  int through = confirmed.intAt(0);

  // (quarter, course_id) of every course in a confirmed quarter, sent and stored.
  std::set<std::pair<int, int>> sent;
  for (size_t i = 0; i < rows.size(); ++i) {
    if (rows[i].quarter <= through) sent.insert({rows[i].quarter, courseIds[i]});
  }
  std::set<std::pair<int, int>> stored;
  Statement find(db_, "SELECT quarter, course_id FROM plan_course WHERE plan_id = ? AND quarter <= ?");
  find.bind(1, planId).bind(2, through);
  while (find.step()) stored.insert({find.intAt(0), find.intAt(1)});

  for (int quarter = 0; quarter <= through; ++quarter) {
    auto inQuarter = [quarter](const std::set<std::pair<int, int>>& all) {
      std::set<int> courses;
      for (const auto& [q, course] : all) {
        if (q == quarter) courses.insert(course);
      }
      return courses;
    };
    if (inQuarter(sent) != inQuarter(stored)) {
      throw BadRequest(quarterLabel(quarter) + " is confirmed: only its results can change");
    }
  }
  for (const auto& row : rows) {
    if (row.quarter <= through && row.status == "planned") {
      throw BadRequest(row.code + " in " + quarterLabel(row.quarter) + " needs a result: completed or failed");
    }
  }
}

std::vector<int> Database::courseIdsFor(const std::vector<PlanRow>& rows) {
  std::vector<int> courseIds;
  std::map<int, int> unitsInQuarter;
  Statement findCourse(db_, "SELECT course_id, units FROM course WHERE code = ?");
  for (const auto& row : rows) {
    findCourse.bind(1, row.code);
    if (!findCourse.step()) throw BadRequest(row.code + " is not an offered course");
    courseIds.push_back(findCourse.intAt(0));
    if ((unitsInQuarter[row.quarter] += findCourse.intAt(1)) > kMaxUnitsPerQuarter) {
      throw BadRequest(quarterLabel(row.quarter) + " can't have more than " +
                       std::to_string(kMaxUnitsPerQuarter) + " units");
    }
    findCourse.reset();
  }
  return courseIds;
}

void Database::checkCreditRequirements(const std::vector<PlanCredit>& credits) {
  // Only a Core requirement: Core courses aren't in our catalog, so credit is the only way
  // to meet them. A credit toward a course-list requirement names the course instead.
  Statement findRequirement(db_, R"sql(
    SELECT p.kind FROM degree_requirement r JOIN program p ON p.program_id = r.program_id
    WHERE r.requirement_id = ?)sql");
  for (const auto& credit : credits) {
    if (!credit.requirementId) continue;
    findRequirement.bind(1, *credit.requirementId);
    if (!findRequirement.step()) {
      throw BadRequest("Requirement " + std::to_string(*credit.requirementId) + " doesn't exist");
    }
    if (findRequirement.textAt(0) != "core") {
      throw BadRequest("\"requirementId\" must be a University Core requirement");
    }
    findRequirement.reset();
  }
}

std::vector<std::optional<int>> Database::creditCourseIdsFor(const std::vector<PlanCredit>& credits,
                                                             const std::vector<PlanRow>& rows) {
  std::vector<std::optional<int>> creditCourseIds;
  std::set<std::string> named;
  Statement findCourse(db_, "SELECT course_id FROM course WHERE code = ?");
  for (const auto& credit : credits) {
    creditCourseIds.emplace_back();
    if (!credit.courseCode) continue;
    findCourse.bind(1, *credit.courseCode);
    if (!findCourse.step()) throw BadRequest(*credit.courseCode + " is not an offered course");
    creditCourseIds.back() = findCourse.intAt(0);
    findCourse.reset();
    if (!named.insert(*credit.courseCode).second) {
      throw BadRequest("Two credits can't both stand in for " + *credit.courseCode);
    }
  }
  checkCreditCourses(rows, named);
  return creditCourseIds;
}

void Database::replacePlanCourses(int planId, const std::vector<PlanRow>& rows, const std::vector<int>& courseIds) {
  Statement clear(db_, "DELETE FROM plan_course WHERE plan_id = ?");
  clear.bind(1, planId);
  clear.run();

  Statement insert(db_,
      "INSERT INTO plan_course (plan_id, course_id, quarter, status, position) VALUES (?, ?, ?, ?, ?)");
  for (size_t i = 0; i < rows.size(); ++i) {
    insert.bind(1, planId).bind(2, courseIds[i]).bind(3, rows[i].quarter)
        .bind(4, rows[i].status).bind(5, static_cast<int>(i));
    insert.run();
  }
}

void Database::replacePlanCredits(int planId, const std::vector<PlanCredit>& credits,
                                  const std::vector<std::optional<int>>& creditCourseIds) {
  Statement clearCredits(db_, "DELETE FROM plan_credit WHERE plan_id = ?");
  clearCredits.bind(1, planId);
  clearCredits.run();
  Statement insertCredit(db_, R"sql(
    INSERT INTO plan_credit (plan_id, kind, description, units, requirement_id, course_id, position)
    VALUES (?, ?, ?, ?, ?, ?, ?))sql");
  for (size_t i = 0; i < credits.size(); ++i) {
    const PlanCredit& credit = credits[i];
    insertCredit.bind(1, planId).bind(2, credit.kind).bind(3, credit.description)
        .bind(4, credit.units).bind(7, static_cast<int>(i));
    // Left unbound, each is NULL.
    if (credit.requirementId) insertCredit.bind(5, *credit.requirementId);
    if (creditCourseIds[i]) insertCredit.bind(6, *creditCourseIds[i]);
    insertCredit.run();
  }
}

SavedPlan Database::savePlan(int studentId, int planId, const std::vector<PlanRow>& rows,
                             const std::optional<std::vector<PlanCredit>>& credits) {
  std::lock_guard<std::mutex> lock(mutex_);

  // Check every row and credit before writing anything.
  std::vector<int> courseIds = courseIdsFor(rows);
  checkAttempts(rows);
  // The course each credit stands in for (course_id, in the same order as credits).
  std::vector<std::optional<int>> creditCourseIds;
  if (credits) {
    checkCreditRequirements(*credits);
    creditCourseIds = creditCourseIdsFor(*credits, rows);
  }

  std::string lastSaved = nowIso();
  exec("BEGIN");
  try {
    if (!ownsPlan(studentId, planId)) throw NotFound("Plan not found");
    checkConfirmedQuarters(studentId, planId, rows, courseIds);
    // Without new credits the saved ones stay, so check the courses against those.
    if (!credits) checkCreditCourses(rows, creditCourses(planId));
    Statement touch(db_, "UPDATE degree_plan SET last_saved = ? WHERE plan_id = ?");
    touch.bind(1, lastSaved).bind(2, planId);
    touch.run();
    replacePlanCourses(planId, rows, courseIds);
    if (credits) replacePlanCredits(planId, *credits, creditCourseIds);
    exec("COMMIT");
  } catch (...) {
    exec("ROLLBACK");
    throw;
  }
  return {planId, lastSaved};
}

int Database::createStudent(const std::string& email, const std::string& passwordHash, int startYear) {
  std::lock_guard<std::mutex> lock(mutex_);
  Statement taken(db_, "SELECT 1 FROM student WHERE email = ?");
  taken.bind(1, email);
  if (taken.step()) throw EmailTaken("An account with that email already exists");

  // The student and their first plan, an empty "Main plan" with no emphasis, together.
  exec("BEGIN");
  try {
    Statement insert(db_, "INSERT INTO student (email, password_hash, start_year) VALUES (?, ?, ?)");
    insert.bind(1, email).bind(2, passwordHash).bind(3, startYear);
    insert.run();
    int studentId = static_cast<int>(sqlite3_last_insert_rowid(db_));
    Statement plan(db_, "INSERT INTO degree_plan (student_id, last_saved, name) VALUES (?, ?, 'Main plan')");
    plan.bind(1, studentId).bind(2, NEVER_SAVED);
    plan.run();
    exec("COMMIT");
    return studentId;
  } catch (...) {
    exec("ROLLBACK");
    throw;
  }
}

std::optional<StudentLogin> Database::findStudentByEmail(const std::string& email) {
  std::lock_guard<std::mutex> lock(mutex_);
  Statement find(db_, "SELECT student_id, password_hash FROM student WHERE email = ?");
  find.bind(1, email);
  if (!find.step()) return std::nullopt;
  return StudentLogin{find.intAt(0), find.textAt(1)};
}

std::optional<json> Database::student(int studentId) {
  std::lock_guard<std::mutex> lock(mutex_);
  Statement find(db_, "SELECT email, start_year FROM student WHERE student_id = ?");
  find.bind(1, studentId);
  if (!find.step()) return std::nullopt;
  return json{{"email", find.textAt(0)}, {"startYear", find.intAt(1)}};
}

std::optional<int> Database::confirmedThrough(int studentId) {
  std::lock_guard<std::mutex> lock(mutex_);
  Statement find(db_, "SELECT confirmed_through FROM student WHERE student_id = ?");
  find.bind(1, studentId);
  if (!find.step() || find.isNull(0)) return std::nullopt;
  return find.intAt(0);
}

void Database::confirmQuarters(int studentId, int planId, int quarter, const Date& today) {
  std::lock_guard<std::mutex> lock(mutex_);
  if (!ownsPlan(studentId, planId)) throw NotFound("Plan not found");

  Statement findStudent(db_, "SELECT start_year, confirmed_through FROM student WHERE student_id = ?");
  findStudent.bind(1, studentId);
  if (!findStudent.step()) throw NotFound("Plan not found");
  if (!hasEnded(findStudent.intAt(0), quarter, today)) throw BadRequest(quarterLabel(quarter) + " hasn't ended yet");
  // Confirming never confirms fewer quarters than before: a confirmed quarter's courses are
  // locked in every plan. The same quarter again is fine ("Change results" re-confirms it).
  if (!findStudent.isNull(1) && quarter < findStudent.intAt(1)) {
    throw BadRequest(quarterLabel(findStudent.intAt(1)) + " is already confirmed; confirm through it or later");
  }

  // The plan's courses in the quarters being confirmed. Each needs a result.
  auto rowsOf = [&](int id, const char* quarters) {
    Statement rows(db_, std::string(R"sql(
      SELECT c.code, pc.quarter, pc.status FROM plan_course pc
      JOIN course c ON c.course_id = pc.course_id
      WHERE pc.plan_id = ? AND pc.quarter )sql") + quarters + " ? ORDER BY pc.quarter, pc.position");
    rows.bind(1, id).bind(2, quarter);
    std::vector<PlanRow> result;
    while (rows.step()) result.push_back({rows.textAt(0), rows.intAt(1), rows.textAt(2)});
    return result;
  };
  std::vector<PlanRow> past = rowsOf(planId, "<=");
  for (const auto& row : past) {
    if (row.status == "planned") {
      throw BadRequest(row.code + " in " + quarterLabel(row.quarter) + " needs a result: completed or failed");
    }
  }

  // Every other plan gets these quarters in place of its own. Its later quarters stay, so
  // check that they still follow the retake rule before changing anything.
  std::vector<int> others;
  {
    Statement all(db_, "SELECT plan_id, name FROM degree_plan WHERE student_id = ? AND plan_id <> ? ORDER BY plan_id");
    all.bind(1, studentId).bind(2, planId);
    while (all.step()) {
      std::vector<PlanRow> merged = past;
      for (auto& row : rowsOf(all.intAt(0), ">")) merged.push_back(row);
      std::string prefix = "In \"" + all.textAt(1) + "\": ";
      checkAttempts(merged, prefix);
      checkCreditCourses(merged, creditCourses(all.intAt(0)), prefix);
      others.push_back(all.intAt(0));
    }
  }

  std::string lastSaved = nowIso();
  exec("BEGIN");
  try {
    Statement clear(db_, "DELETE FROM plan_course WHERE plan_id = ? AND quarter <= ?");
    Statement copy(db_, R"sql(
      INSERT INTO plan_course (plan_id, course_id, quarter, status, position)
        SELECT ?, course_id, quarter, status, position FROM plan_course
        WHERE plan_id = ? AND quarter <= ?)sql");
    Statement touch(db_, "UPDATE degree_plan SET last_saved = ? WHERE plan_id = ?");
    for (int other : others) {
      clear.bind(1, other).bind(2, quarter);
      clear.run();
      copy.bind(1, other).bind(2, planId).bind(3, quarter);
      copy.run();
      touch.bind(1, lastSaved).bind(2, other);
      touch.run();
    }
    Statement confirm(db_, "UPDATE student SET confirmed_through = ? WHERE student_id = ?");
    confirm.bind(1, quarter).bind(2, studentId);
    confirm.run();
    exec("COMMIT");
  } catch (...) {
    exec("ROLLBACK");
    throw;
  }
}

std::string Database::sharePlan(int studentId, int planId, const std::string& newToken) {
  std::lock_guard<std::mutex> lock(mutex_);
  if (!ownsPlan(studentId, planId)) throw NotFound("Plan not found");
  // Only sets the token if there isn't one yet, so sharing again keeps the same link.
  Statement share(db_, "UPDATE degree_plan SET share_token = ? WHERE plan_id = ? AND share_token IS NULL");
  share.bind(1, newToken).bind(2, planId);
  share.run();
  Statement find(db_, "SELECT share_token FROM degree_plan WHERE plan_id = ?");
  find.bind(1, planId);
  find.step();
  return find.textAt(0);
}

void Database::unsharePlan(int studentId, int planId) {
  std::lock_guard<std::mutex> lock(mutex_);
  if (!ownsPlan(studentId, planId)) throw NotFound("Plan not found");
  Statement unshare(db_, "UPDATE degree_plan SET share_token = NULL WHERE plan_id = ?");
  unshare.bind(1, planId);
  unshare.run();
}

std::optional<json> Database::sharedPlan(const std::string& token) {
  std::lock_guard<std::mutex> lock(mutex_);
  Statement find(db_, R"sql(
    SELECT p.plan_id, p.name, p.program_id, s.start_year FROM degree_plan p
    JOIN student s ON s.student_id = p.student_id
    WHERE p.share_token = ?)sql");
  find.bind(1, token);
  if (!find.step()) return std::nullopt;
  int planId = find.intAt(0);
  json plan = planWithCourses(planId);
  // Read-only and public, so no plan id (or email): only what the plan page shows.
  plan.erase("planId");
  plan["name"] = find.textAt(1);
  plan["programId"] = find.isNull(2) ? json(nullptr) : json(find.intAt(2));
  plan["startYear"] = find.intAt(3);
  return plan;
}

void Database::createSession(const std::string& token, int studentId, int lifetimeSeconds) {
  std::lock_guard<std::mutex> lock(mutex_);
  // Clean up expired sessions here so the table doesn't grow forever.
  exec("DELETE FROM session WHERE expires_at <= unixepoch()");
  Statement insert(db_, "INSERT INTO session (token, student_id, expires_at) VALUES (?, ?, unixepoch() + ?)");
  insert.bind(1, token).bind(2, studentId).bind(3, lifetimeSeconds);
  insert.run();
}

std::optional<int> Database::studentForSession(const std::string& token) {
  std::lock_guard<std::mutex> lock(mutex_);
  Statement find(db_, "SELECT student_id FROM session WHERE token = ? AND expires_at > unixepoch()");
  find.bind(1, token);
  if (!find.step()) return std::nullopt;
  return find.intAt(0);
}

void Database::deleteSession(const std::string& token) {
  std::lock_guard<std::mutex> lock(mutex_);
  Statement remove(db_, "DELETE FROM session WHERE token = ?");
  remove.bind(1, token);
  remove.run();
}
