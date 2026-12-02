#pragma once

#include <map>
#include <mutex>
#include <optional>
#include <set>
#include <stdexcept>
#include <string>
#include <vector>

#include <nlohmann/json.hpp>

#include "Dates.h"
#include "PlanRules.h"

struct sqlite3;

// The planner's own errors, besides RuleViolation (PlanRules.h). The Model only says what
// went wrong; whoever calls it decides how to report it. what() is a message a student can read.

// The student has no plan with that id: it doesn't exist, or it's someone else's.
struct PlanNotFound : std::runtime_error {
  using std::runtime_error::runtime_error;
};

// createStudent: the email already has an account.
struct EmailTaken : std::runtime_error {
  using std::runtime_error::runtime_error;
};

// What updatePlan changes. A field left empty stays as it is.
struct PlanChanges {
  std::optional<std::string> name;
  bool changeProgram = false;
  std::optional<int> programId;  // used when changeProgram; empty means no emphasis
};

// What login needs to check a password.
struct StudentLogin {
  int studentId;
  std::string passwordHash;
};

struct SavedPlan {
  int planId;
  std::string lastSaved;
};

// Owns the SQLite connection. Every public method locks a mutex, because it can be called
// from several threads at once.
class Database {
 public:
  // path can be ":memory:" for tests.
  explicit Database(const std::string& path);
  ~Database();
  Database(const Database&) = delete;
  Database& operator=(const Database&) = delete;

  // Loads courses.json, requirements.json and programs.json from dataDir. Run on every start so the
  // database always matches the files the frontend checks the plan against.
  void seed(const std::string& dataDir);

  nlohmann::json courses();
  nlohmann::json requirements();
  // Every program (the major, its emphases, the University Core), by id.
  nlohmann::json programs();
  // Replaces every course in one of the student's plans. Throws PlanNotFound if it isn't
  // theirs. With credits, also replaces all of the plan's other credit; without, leaves it as
  // it is. Throws RuleViolation for a credit whose requirementId isn't a Core requirement, a credit whose
  // courseCode isn't a course, is another credit's too, or is also one of the plan's courses,
  // or for a change to a confirmed quarter's courses (only their results can change).
  SavedPlan savePlan(int studentId, int planId, const std::vector<PlanRow>& rows,
                     const std::optional<std::vector<PlanCredit>>& credits = std::nullopt);

  // Several plans. Every method throws PlanNotFound for a plan id that isn't the student's,
  // and RuleViolation for a program id that isn't an emphasis.
  // The student's plans, oldest first: { planId, name, programId, lastSaved, shared }.
  // shared is true while the plan has a share link.
  nlohmann::json plans(int studentId);
  // A new plan, empty or with copyFrom's courses and other credit. Returns it in the same
  // shape as plans(). Throws RuleViolation if the student already has 20 plans.
  nlohmann::json createPlan(int studentId, const std::string& name, std::optional<int> programId,
                            std::optional<int> copyFrom);
  nlohmann::json updatePlan(int studentId, int planId, const PlanChanges& changes);
  // Throws RuleViolation for the student's only plan.
  void deletePlan(int studentId, int planId);
  // { planId, lastSaved, courses, credits }, or std::nullopt if it isn't the student's.
  std::optional<nlohmann::json> planById(int studentId, int planId);

  // email should already be trimmed and lowercased. Throws EmailTaken. Returns the new id.
  // Also makes the student's first plan, an empty "Main plan".
  int createStudent(const std::string& email, const std::string& passwordHash, int startYear);
  std::optional<StudentLogin> findStudentByEmail(const std::string& email);
  // { "email", "startYear" }, or std::nullopt for an unknown id.
  std::optional<nlohmann::json> student(int studentId);

  // Finished quarters. The last quarter (0 to 11) whose results the student confirmed, or
  // std::nullopt if they haven't confirmed any.
  std::optional<int> confirmedThrough(int studentId);
  // Records that the student confirmed every quarter up to and including `quarter`, using
  // planId's courses and results, and copies those quarters into the student's other plans.
  // All or nothing. Throws PlanNotFound if planId isn't the student's, and RuleViolation if the
  // quarter hasn't ended by `today`, a course in a confirmed quarter is still "planned", or
  // another plan would then have a course again after passing it, or both a course and a
  // credit standing in for it.
  void confirmQuarters(int studentId, int planId, int quarter, const Date& today);
  // Unlocks every quarter (confirmedThrough becomes std::nullopt), so the student can change
  // a confirmed quarter's courses. Copies nothing.
  void clearConfirmedQuarters(int studentId);

  // Share link. Turns on planId's read-only link and returns its token: newToken if the plan
  // wasn't shared yet, or the token it already has. Throws PlanNotFound if it isn't the
  // student's.
  std::string sharePlan(int studentId, int planId, const std::string& newToken);
  // Turns the link off, so its token stops working. Throws PlanNotFound if it isn't the
  // student's.
  void unsharePlan(int studentId, int planId);
  // The plan a token links to: { name, programId, startYear, lastSaved, courses, credits },
  // with no plan id or email. std::nullopt for an unknown token or one that was turned off.
  std::optional<nlohmann::json> sharedPlan(const std::string& token);

  // A negative lifetime makes a session that has already expired (used by the tests).
  void createSession(const std::string& token, int studentId, int lifetimeSeconds);
  // The logged-in student, or std::nullopt if the token is unknown or expired.
  std::optional<int> studentForSession(const std::string& token);
  void deleteSession(const std::string& token);

 private:
  void exec(const std::string& sql);

  // Schema and migrations (DatabaseSchema.cpp).
  // Creates the tables, and brings an older database up to date. Run by the constructor.
  void migrate();
  void createTables();
  void createPlanCourse(const std::string& table);
  bool hasColumn(const std::string& table, const std::string& column);

  void createProgramTable();
  void addPlanColumns();
  void neverReusePlanIds();
  void addStudentColumns();
  void createCreditTable();
  void addShareColumn();
  void addCreditCourseColumn();
  void createUnlistedCourseTable();

  // Callers must hold mutex_.
  // The codes of the courses planId's credits stand in for.
  std::set<std::string> creditCourses(int planId);
  bool ownsPlan(int studentId, int planId);
  int planCount(int studentId);
  nlohmann::json planSummary(int planId);
  nlohmann::json planWithCourses(int planId);
  // Throws RuleViolation if rows add, remove or move a course in a quarter the student has
  // confirmed, or leave one there "planned".
  void checkConfirmedQuarters(int studentId, int planId, const std::vector<PlanRow>& rows);
  void checkEmphasis(std::optional<int> programId);

  // confirmQuarters()'s steps.
  // Throws RuleViolation if `quarter` hasn't ended by `today` for this student.
  void checkQuarterHasEnded(int studentId, int quarter, const Date& today);
  // planId's courses in the quarters before or through `quarter` ("<=") or after it (">"),
  // in plan order.
  std::vector<PlanRow> quarterRows(int planId, const char* comparison, int quarter);
  // The student's other plans, after checking each can take `past` in place of its own
  // quarters through `quarter`.
  std::vector<int> otherPlansAccepting(int studentId, int planId, int quarter, const std::vector<PlanRow>& past);
  // Replaces each of others' quarters through `quarter` with planId's.
  void copyPastInto(const std::vector<int>& others, int planId, int quarter);
  // Copies fromPlan's courses, listed and unlisted, in quarters through `quarter` to toPlan.
  void copyCourses(int toPlan, int fromPlan, int quarter);
  // Deletes planId's courses, listed and unlisted, in quarters through `quarter`.
  void clearCourses(int planId, int quarter);
  void saveConfirmedThrough(int studentId, int quarter);

  // seed()'s steps, each inside its transaction. Return name -> id maps for the later steps.
  std::map<std::string, int> seedCourses(const nlohmann::json& courseData);
  void seedPrerequisites(const nlohmann::json& courseData, const std::map<std::string, int>& courseIds);
  std::map<std::string, int> seedPrograms(const nlohmann::json& programData);
  void seedRequirements(const nlohmann::json& requirementData, const std::map<std::string, int>& courseIds,
                        const std::map<std::string, int>& programIds);

  // savePlan()'s steps.
  // rows[i]'s course_id, or 0 for an unlisted course. Throws RuleViolation for a course that
  // isn't offered, a quarter over the unit limit, or an unlisted course with a listed course's
  // name or a requirement that isn't a University Core one.
  std::vector<int> courseIdsFor(const std::vector<PlanRow>& rows);
  // The program kind of requirement `id`, or std::nullopt if there's no such requirement.
  std::optional<std::string> requirementKind(int id);
  // Throws RuleViolation for a requirementId that isn't a University Core requirement.
  void checkCreditRequirements(const std::vector<PlanCredit>& credits);
  // The course_id each credit stands in for, if any. Throws RuleViolation for a course that isn't
  // offered, is named by two credits, or is also one of rows' courses.
  std::vector<std::optional<int>> creditCourseIdsFor(const std::vector<PlanCredit>& credits,
                                                     const std::vector<PlanRow>& rows);
  void replacePlanCourses(int planId, const std::vector<PlanRow>& rows, const std::vector<int>& courseIds);
  void replacePlanCredits(int planId, const std::vector<PlanCredit>& credits,
                          const std::vector<std::optional<int>>& creditCourseIds);

  sqlite3* db_ = nullptr;
  std::mutex mutex_;
};
