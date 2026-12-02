#include "Database.h"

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

json lastSavedJson(const std::string& lastSaved) {
  return lastSaved == NEVER_SAVED ? json(nullptr) : json(lastSaved);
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
    SELECT r.requirement_id, r.description, r.count, r.program_id, r.units, c.code, p.kind
    FROM degree_requirement r
    JOIN program p ON p.program_id = r.program_id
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
                        {"programKind", all.textAt(6)},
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

  for (const auto& row : quarterRows(planId, ">=", 0)) {
    json course = {{"quarter", row.quarter}, {"status", row.status}};
    if (row.unlisted) {
      course["name"] = row.code;
      course["units"] = row.unlisted->units;
      course["requirementId"] = row.unlisted->requirementId ? json(*row.unlisted->requirementId) : json(nullptr);
    } else {
      course["code"] = row.code;
    }
    result["courses"].push_back(course);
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

int Database::planCount(int studentId) {
  Statement count(db_, "SELECT COUNT(*) FROM degree_plan WHERE student_id = ?");
  count.bind(1, studentId);
  count.step();
  return count.intAt(0);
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
  Statement find(db_, "SELECT kind FROM program WHERE program_id = ?");
  find.bind(1, *programId);
  rules::checkIsEmphasis(find.step() ? std::optional<std::string>(find.textAt(0)) : std::nullopt);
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
  if (copyFrom && !ownsPlan(studentId, *copyFrom)) throw PlanNotFound("Plan not found");
  checkEmphasis(programId);
  rules::checkCanAddPlan(planCount(studentId));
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
      copyCourses(planId, *copyFrom, kLastQuarter);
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
      Statement oldest(db_, "SELECT MIN(plan_id) FROM degree_plan WHERE student_id = ? AND plan_id <> ?");
      oldest.bind(1, studentId).bind(2, planId);
      if (confirmed.step() && !confirmed.isNull(0) && oldest.step() && !oldest.isNull(0)) {
        copyCourses(planId, oldest.intAt(0), confirmed.intAt(0));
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
  if (!ownsPlan(studentId, planId)) throw PlanNotFound("Plan not found");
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
  if (!ownsPlan(studentId, planId)) throw PlanNotFound("Plan not found");
  rules::checkCanDeletePlan(planCount(studentId));
  // Its courses and credits go with it (ON DELETE CASCADE), and so does its share link.
  Statement remove(db_, "DELETE FROM degree_plan WHERE plan_id = ?");
  remove.bind(1, planId);
  remove.run();
}

// The past is the same in every plan (confirmQuarters copies it into all of them).
void Database::checkConfirmedQuarters(int studentId, int planId, const std::vector<PlanRow>& rows) {
  Statement confirmed(db_, "SELECT confirmed_through FROM student WHERE student_id = ?");
  confirmed.bind(1, studentId);
  if (!confirmed.step() || confirmed.isNull(0)) return;
  int through = confirmed.intAt(0);

  rules::checkConfirmedQuarters(rows, quarterRows(planId, "<=", through), through);
}

std::vector<int> Database::courseIdsFor(const std::vector<PlanRow>& rows) {
  std::vector<int> courseIds;
  std::vector<std::optional<int>> units;  // std::nullopt: not an offered course
  std::vector<std::optional<std::string>> listedCode;  // the listed course's code, matched ignoring case
  std::vector<std::optional<std::string>> requirementKinds;  // an unlisted course's requirement
  Statement findCourse(db_, "SELECT course_id, units, code = ?, code FROM course WHERE code = ? COLLATE NOCASE");
  for (const auto& row : rows) {
    findCourse.bind(1, row.code).bind(2, row.code);
    bool found = findCourse.step();
    bool offered = found && findCourse.intAt(2) != 0 && !row.unlisted;
    courseIds.push_back(offered ? findCourse.intAt(0) : 0);
    if (row.unlisted) units.push_back(row.unlisted->units);
    else units.push_back(offered ? std::optional<int>(findCourse.intAt(1)) : std::nullopt);
    listedCode.push_back(found ? std::optional<std::string>(findCourse.textAt(3)) : std::nullopt);
    findCourse.reset();
    bool hasRequirement = row.unlisted && row.unlisted->requirementId;
    requirementKinds.push_back(hasRequirement ? requirementKind(*row.unlisted->requirementId) : std::nullopt);
  }
  rules::checkUnlistedNames(rows, listedCode);
  rules::checkUnlistedRequirements(rows, requirementKinds);
  rules::checkCourses(rows, units);
  return courseIds;
}

std::optional<std::string> Database::requirementKind(int id) {
  Statement find(db_, R"sql(
    SELECT p.kind FROM degree_requirement r JOIN program p ON p.program_id = r.program_id
    WHERE r.requirement_id = ?)sql");
  find.bind(1, id);
  if (!find.step()) return std::nullopt;
  return find.textAt(0);
}

void Database::checkCreditRequirements(const std::vector<PlanCredit>& credits) {
  std::vector<std::optional<std::string>> kinds;  // each requirement's program kind
  for (const auto& credit : credits) {
    kinds.push_back(credit.requirementId ? requirementKind(*credit.requirementId) : std::nullopt);
  }
  rules::checkCreditRequirements(credits, kinds);
}

std::vector<std::optional<int>> Database::creditCourseIdsFor(const std::vector<PlanCredit>& credits,
                                                             const std::vector<PlanRow>& rows) {
  std::vector<std::optional<int>> creditCourseIds;
  std::vector<bool> offered;
  Statement findCourse(db_, "SELECT course_id FROM course WHERE code = ?");
  for (const auto& credit : credits) {
    creditCourseIds.emplace_back();
    offered.push_back(false);
    if (!credit.courseCode) continue;
    findCourse.bind(1, *credit.courseCode);
    if (findCourse.step()) {
      creditCourseIds.back() = findCourse.intAt(0);
      offered.back() = true;
    }
    findCourse.reset();
  }
  rules::checkCreditCourses(credits, offered, rows);
  return creditCourseIds;
}

void Database::replacePlanCourses(int planId, const std::vector<PlanRow>& rows, const std::vector<int>& courseIds) {
  clearCourses(planId, kLastQuarter);
  Statement insert(db_,
      "INSERT INTO plan_course (plan_id, course_id, quarter, status, position) VALUES (?, ?, ?, ?, ?)");
  Statement insertUnlisted(db_, R"sql(
    INSERT INTO plan_unlisted_course (plan_id, name, units, requirement_id, quarter, status, position)
    VALUES (?, ?, ?, ?, ?, ?, ?))sql");
  // One position count across both tables, so loading them together keeps the order.
  for (size_t i = 0; i < rows.size(); ++i) {
    const PlanRow& row = rows[i];
    if (row.unlisted) {
      insertUnlisted.bind(1, planId).bind(2, row.code).bind(3, row.unlisted->units)
          .bind(5, row.quarter).bind(6, row.status).bind(7, static_cast<int>(i));
      if (row.unlisted->requirementId) insertUnlisted.bind(4, *row.unlisted->requirementId);  // else NULL
      insertUnlisted.run();
    } else {
      insert.bind(1, planId).bind(2, courseIds[i]).bind(3, row.quarter)
          .bind(4, row.status).bind(5, static_cast<int>(i));
      insert.run();
    }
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
  rules::checkAttempts(rows);
  // The course each credit stands in for (course_id, in the same order as credits).
  std::vector<std::optional<int>> creditCourseIds;
  if (credits) {
    checkCreditRequirements(*credits);
    creditCourseIds = creditCourseIdsFor(*credits, rows);
  }

  std::string lastSaved = nowIso();
  exec("BEGIN");
  try {
    if (!ownsPlan(studentId, planId)) throw PlanNotFound("Plan not found");
    checkConfirmedQuarters(studentId, planId, rows);
    // Without new credits the saved ones stay, so check the courses against those.
    if (!credits) rules::checkNoCourseHasCredit(rows, creditCourses(planId));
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
  if (!ownsPlan(studentId, planId)) throw PlanNotFound("Plan not found");
  checkQuarterHasEnded(studentId, quarter, today);
  std::vector<PlanRow> past = quarterRows(planId, "<=", quarter);
  rules::checkHasResults(past);
  std::vector<int> others = otherPlansAccepting(studentId, planId, quarter, past);

  exec("BEGIN");
  try {
    copyPastInto(others, planId, quarter);
    saveConfirmedThrough(studentId, quarter);
    exec("COMMIT");
  } catch (...) {
    exec("ROLLBACK");
    throw;
  }
}

void Database::checkQuarterHasEnded(int studentId, int quarter, const Date& today) {
  Statement findYear(db_, "SELECT start_year FROM student WHERE student_id = ?");
  findYear.bind(1, studentId);
  if (!findYear.step()) throw PlanNotFound("Plan not found");
  rules::checkQuarterEnded(findYear.intAt(0), quarter, today);
}

std::vector<PlanRow> Database::quarterRows(int planId, const char* comparison, int quarter) {
  std::string inQuarters = std::string("quarter ") + comparison + " ?";
  // Listed and unlisted courses together, in the order they were added. Columns: code (or
  // name), quarter, status, position, is_unlisted, units, requirement_id.
  Statement rows(db_, R"sql(
    SELECT c.code, pc.quarter AS quarter, pc.status, pc.position AS position, 0, NULL, NULL FROM plan_course pc
    JOIN course c ON c.course_id = pc.course_id
    WHERE pc.plan_id = ? AND pc.)sql" + inQuarters + R"sql(
    UNION ALL
    SELECT name, quarter, status, position, 1, units, requirement_id FROM plan_unlisted_course
    WHERE plan_id = ? AND )sql" + inQuarters + R"sql(
    ORDER BY quarter, position)sql");
  rows.bind(1, planId).bind(2, quarter).bind(3, planId).bind(4, quarter);
  std::vector<PlanRow> result;
  while (rows.step()) {
    PlanRow row{rows.textAt(0), rows.intAt(1), rows.textAt(2)};
    if (rows.intAt(4) != 0) {
      row.unlisted = UnlistedCourse{rows.intAt(5), rows.isNull(6) ? std::nullopt : std::optional<int>(rows.intAt(6))};
    }
    result.push_back(row);
  }
  return result;
}

// Every other plan gets the confirmed quarters in place of its own, and keeps its later
// ones, so those must still follow the rules alongside the new past. Checked for every plan
// before any is changed.
std::vector<int> Database::otherPlansAccepting(int studentId, int planId, int quarter,
                                               const std::vector<PlanRow>& past) {
  std::vector<int> others;
  Statement all(db_, "SELECT plan_id, name FROM degree_plan WHERE student_id = ? AND plan_id <> ? ORDER BY plan_id");
  all.bind(1, studentId).bind(2, planId);
  while (all.step()) {
    int other = all.intAt(0);
    std::vector<PlanRow> merged = past;
    for (auto& row : quarterRows(other, ">", quarter)) merged.push_back(row);
    std::string prefix = "In \"" + all.textAt(1) + "\": ";
    // Every row was checked against the course list when its plan was saved, so only the
    // names are compared here.
    rules::checkUnlistedNames(merged, std::vector<std::optional<std::string>>(merged.size()), prefix);
    rules::checkAttempts(merged, prefix);
    rules::checkNoCourseHasCredit(merged, creditCourses(other), prefix);
    others.push_back(other);
  }
  return others;
}

void Database::copyPastInto(const std::vector<int>& others, int planId, int quarter) {
  std::string lastSaved = nowIso();
  Statement touch(db_, "UPDATE degree_plan SET last_saved = ? WHERE plan_id = ?");
  for (int other : others) {
    clearCourses(other, quarter);
    copyCourses(other, planId, quarter);
    touch.bind(1, lastSaved).bind(2, other);
    touch.run();
  }
}

// Every column but plan_id, so a copy keeps whatever the tables store.
void Database::copyCourses(int toPlan, int fromPlan, int quarter) {
  const std::pair<const char*, const char*> tables[] = {
      {"plan_course", "course_id, quarter, status, position"},
      {"plan_unlisted_course", "name, units, requirement_id, quarter, status, position"}};
  for (const auto& [table, columns] : tables) {
    Statement copy(db_, std::string("INSERT INTO ") + table + " (plan_id, " + columns + ") SELECT ?, " + columns +
                            " FROM " + table + " WHERE plan_id = ? AND quarter <= ?");
    copy.bind(1, toPlan).bind(2, fromPlan).bind(3, quarter);
    copy.run();
  }
}

void Database::clearCourses(int planId, int quarter) {
  for (const char* table : {"plan_course", "plan_unlisted_course"}) {
    Statement clear(db_, std::string("DELETE FROM ") + table + " WHERE plan_id = ? AND quarter <= ?");
    clear.bind(1, planId).bind(2, quarter);
    clear.run();
  }
}

void Database::saveConfirmedThrough(int studentId, int quarter) {
  Statement confirm(db_, "UPDATE student SET confirmed_through = ? WHERE student_id = ?");
  confirm.bind(1, quarter).bind(2, studentId);
  confirm.run();
}

void Database::clearConfirmedQuarters(int studentId) {
  std::lock_guard<std::mutex> lock(mutex_);
  Statement clear(db_, "UPDATE student SET confirmed_through = NULL WHERE student_id = ?");
  clear.bind(1, studentId);
  clear.run();
}

std::string Database::sharePlan(int studentId, int planId, const std::string& newToken) {
  std::lock_guard<std::mutex> lock(mutex_);
  if (!ownsPlan(studentId, planId)) throw PlanNotFound("Plan not found");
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
  if (!ownsPlan(studentId, planId)) throw PlanNotFound("Plan not found");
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
