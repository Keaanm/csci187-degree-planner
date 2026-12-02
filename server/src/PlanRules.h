// William Tran-Nguyen
#pragma once

// The rules a degree plan has to follow. Pure functions: they don't touch the database.
// Database loads what a rule needs, calls it, and saves only if nothing was thrown.

#include <optional>
#include <set>
#include <stdexcept>
#include <string>
#include <vector>

#include "Dates.h"

// A plan, credit or confirmation breaks one of the planner's rules. what() is a message a
// student can read; whoever called the Model decides how to report it.
struct RuleViolation : std::runtime_error {
  using std::runtime_error::runtime_error;
};

// A course the student added that isn't in the course list, like a University Core class we
// don't list: its units, and the University Core requirement it meets, if any.
struct UnlistedCourse {
  int units;
  std::optional<int> requirementId;
};

struct PlanRow {
  std::string code;  // for an unlisted course, the name the student gave it
  int quarter;
  std::string status;  // "planned", "completed" or "failed"
  std::optional<UnlistedCourse> unlisted;  // set only for a course that isn't in the course list
};

// One unit of other credit on a plan: AP, transfer, study abroad, or Core/elective units
// that aren't courses in our catalog.
struct PlanCredit {
  std::string kind;  // "core", "elective", "ap", "transfer" or "abroad"
  std::string description;
  int units;  // rules::kMinUnits to rules::kMaxCreditUnits
  std::optional<int> requirementId;  // the University Core requirement it counts toward, if any
  std::optional<std::string> courseCode;  // the catalog course it stands in for, if any
};

namespace rules {

// Plenty for "what if" plans; stops someone filling the database with them.
constexpr int kMaxPlans = 20;
// Same limits as the frontend (src/domain/DegreePlan.ts): the most units a quarter can have,
// even with an overload approved, and the most one course can have.
constexpr int kMaxUnitsPerQuarter = 25;
constexpr int kMaxCourseUnits = 18;
// A course or a credit is worth at least one unit.
constexpr int kMinUnits = 1;
// Far more than any one credit is worth, so a bigger number is a typo.
constexpr int kMaxCreditUnits = 60;

// "Year 2 Winter" for quarter 4.
std::string quarterLabel(int quarter);

// A student with `planCount` plans can make one more only below kMaxPlans.
void checkCanAddPlan(int planCount);
// A student always keeps at least one plan.
void checkCanDeletePlan(int planCount);
// programKind is the kind of the program a plan picked, or std::nullopt if there is no such
// program. Only an emphasis can be picked.
void checkIsEmphasis(const std::optional<std::string>& programKind);

// unitsOf[i] is rows[i]'s course units, or std::nullopt if it isn't an offered course.
// Reports the first problem in row order: a course that isn't offered, or a quarter over
// the unit limit. For an unlisted course, unitsOf[i] is the units it was given.
void checkCourses(const std::vector<PlanRow>& rows, const std::vector<std::optional<int>>& unitsOf);
// listedCode[i] is the course list's code matching rows[i]'s, ignoring case, if there is one.
// An unlisted course can't take a listed course's name: the student should add the listed
// one, which has its prerequisites and counts toward its requirements. Unlisted names also
// match ignoring case, so "phil 26" and "PHIL 26" can't be two courses. errorPrefix names
// the plan when it isn't the one being saved.
void checkUnlistedNames(const std::vector<PlanRow>& rows, const std::vector<std::optional<std::string>>& listedCode,
                        const std::string& errorPrefix = "");
// requirementKinds[i] is the program kind of rows[i]'s requirement (see
// checkCreditRequirements). An unlisted course can only meet a University Core requirement.
void checkUnlistedRequirements(const std::vector<PlanRow>& rows,
                               const std::vector<std::optional<std::string>>& requirementKinds);
// The retake rule: a course can be in a plan more than once only if every attempt but the
// last is failed, each in a later quarter. errorPrefix names the plan when it isn't the
// one being saved.
void checkAttempts(const std::vector<PlanRow>& rows, const std::string& errorPrefix = "");

// requirementKinds[i] is the program kind of credits[i]'s requirement: std::nullopt if the
// credit names no requirement or one that doesn't exist (credits[i].requirementId says which).
void checkCreditRequirements(const std::vector<PlanCredit>& credits,
                             const std::vector<std::optional<std::string>>& requirementKinds);
// offered[i] says whether credits[i].courseCode is a course (ignored when it has none).
// Returns the codes the credits stand in for, after checking that each is offered, named by
// one credit only, and not also one of rows' courses.
std::set<std::string> checkCreditCourses(const std::vector<PlanCredit>& credits, const std::vector<bool>& offered,
                                         const std::vector<PlanRow>& rows);
// A plan can't have both a course and a credit standing in for it, whatever its status.
void checkNoCourseHasCredit(const std::vector<PlanRow>& rows, const std::set<std::string>& creditCourses,
                            const std::string& errorPrefix = "");

// Confirmed quarters (0 to confirmedThrough) are the same in every plan. A save can change
// their results, but not which courses they have: stored is the plan's saved rows in those
// quarters. Every course in a confirmed quarter needs a result.
void checkConfirmedQuarters(const std::vector<PlanRow>& rows, const std::vector<PlanRow>& stored,
                            int confirmedThrough);
// Each of rows needs a result: completed or failed.
void checkHasResults(const std::vector<PlanRow>& rows);
// A quarter can be confirmed from its last day on.
void checkQuarterEnded(int startYear, int quarter, const Date& today);

}  // namespace rules
