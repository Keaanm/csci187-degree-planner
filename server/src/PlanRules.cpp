// William Tran-Nguyen
#include "PlanRules.h"

#include <algorithm>
#include <cctype>
#include <iterator>
#include <map>

namespace rules {

namespace {

// ASCII letters in lowercase, so names compare ignoring case.
std::string lowercase(std::string text) {
  for (char& c : text) c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
  return text;
}

// The courses in one quarter, as a set: only which courses, not how many times or their
// results. An unlisted course is also its units and requirement, so editing those in a
// confirmed quarter counts as a change too.
std::set<std::string> coursesIn(const std::vector<PlanRow>& rows, int quarter) {
  std::set<std::string> courses;
  for (const auto& row : rows) {
    if (row.quarter != quarter) continue;
    std::string course = row.code;
    if (row.unlisted) {
      course += "|" + std::to_string(row.unlisted->units) + "|" +
                (row.unlisted->requirementId ? std::to_string(*row.unlisted->requirementId) : "");
    }
    courses.insert(course);
  }
  return courses;
}

// Throws unless `kind`, the program kind of requirement `id`, is a University Core one.
void checkCoreRequirement(int id, const std::optional<std::string>& kind) {
  if (!kind) throw RuleViolation("Requirement " + std::to_string(id) + " doesn't exist");
  if (*kind != "core") throw RuleViolation("\"requirementId\" must be a University Core requirement");
}

}  // namespace

std::string quarterLabel(int quarter) {
  static const char* terms[kQuartersPerYear] = {"Fall", "Winter", "Spring"};
  return "Year " + std::to_string(quarter / kQuartersPerYear + 1) + " " + terms[quarter % kQuartersPerYear];
}

void checkCanAddPlan(int planCount) {
  if (planCount >= kMaxPlans) throw RuleViolation("You can have at most " + std::to_string(kMaxPlans) + " plans");
}

void checkCanDeletePlan(int planCount) {
  if (planCount <= 1) throw RuleViolation("You need at least one plan");
}

void checkIsEmphasis(const std::optional<std::string>& programKind) {
  if (programKind != "emphasis") throw RuleViolation("\"programId\" must be an emphasis");
}

void checkCourses(const std::vector<PlanRow>& rows, const std::vector<std::optional<int>>& unitsOf) {
  std::map<int, int> unitsInQuarter;
  for (size_t i = 0; i < rows.size(); ++i) {
    if (!unitsOf[i]) throw RuleViolation(rows[i].code + " is not an offered course");
    if ((unitsInQuarter[rows[i].quarter] += *unitsOf[i]) > kMaxUnitsPerQuarter) {
      throw RuleViolation(quarterLabel(rows[i].quarter) + " can't have more than " +
                          std::to_string(kMaxUnitsPerQuarter) + " units");
    }
  }
}

// Rows can be in any order. The frontend's DegreePlan.addCourse and setStatus follow the
// same rule.
void checkAttempts(const std::vector<PlanRow>& rows, const std::string& errorPrefix) {
  std::map<std::string, std::vector<const PlanRow*>> attempts;  // code -> its rows
  for (const auto& row : rows) attempts[row.code].push_back(&row);
  for (auto& [code, list] : attempts) {
    std::stable_sort(list.begin(), list.end(),
                     [](const PlanRow* a, const PlanRow* b) { return a->quarter < b->quarter; });
    for (size_t i = 1; i < list.size(); ++i) {
      if (list[i]->quarter == list[i - 1]->quarter) {
        throw RuleViolation(errorPrefix + code + " is in " + quarterLabel(list[i]->quarter) + " more than once");
      }
      if (list[i - 1]->status != "failed") {
        throw RuleViolation(errorPrefix + code +
                            " is in the plan more than once; only a failed attempt can be retaken");
      }
    }
  }
}

// Only a Core requirement: a Core area lists just a few of the classes that meet it, so a
// credit can count toward the area itself. A credit toward a major or emphasis requirement
// names the course instead.
void checkCreditRequirements(const std::vector<PlanCredit>& credits,
                             const std::vector<std::optional<std::string>>& requirementKinds) {
  for (size_t i = 0; i < credits.size(); ++i) {
    if (credits[i].requirementId) checkCoreRequirement(*credits[i].requirementId, requirementKinds[i]);
  }
}

void checkUnlistedNames(const std::vector<PlanRow>& rows, const std::vector<std::optional<std::string>>& listedCode,
                        const std::string& errorPrefix) {
  std::map<std::string, std::string> byLowercase;  // lowercased name -> the name as saved first
  for (size_t i = 0; i < rows.size(); ++i) {
    if (!rows[i].unlisted) continue;
    const std::string& name = rows[i].code;
    if (listedCode[i]) throw RuleViolation(errorPrefix + *listedCode[i] + " is in the course list, so search for it instead");
    auto [first, added] = byLowercase.try_emplace(lowercase(name), name);
    if (!added && first->second != name) {
      throw RuleViolation(errorPrefix + name + " is already in your plan as " + first->second);
    }
  }
}

void checkUnlistedRequirements(const std::vector<PlanRow>& rows,
                               const std::vector<std::optional<std::string>>& requirementKinds) {
  for (size_t i = 0; i < rows.size(); ++i) {
    if (rows[i].unlisted && rows[i].unlisted->requirementId) {
      checkCoreRequirement(*rows[i].unlisted->requirementId, requirementKinds[i]);
    }
  }
}

std::set<std::string> checkCreditCourses(const std::vector<PlanCredit>& credits, const std::vector<bool>& offered,
                                         const std::vector<PlanRow>& rows) {
  std::set<std::string> named;
  for (size_t i = 0; i < credits.size(); ++i) {
    if (!credits[i].courseCode) continue;
    const std::string& code = *credits[i].courseCode;
    if (!offered[i]) throw RuleViolation(code + " is not an offered course");
    if (!named.insert(code).second) throw RuleViolation("Two credits can't both stand in for " + code);
  }
  checkNoCourseHasCredit(rows, named);
  return named;
}

// A credit stands in for a course the student doesn't otherwise have.
void checkNoCourseHasCredit(const std::vector<PlanRow>& rows, const std::set<std::string>& creditCourses,
                            const std::string& errorPrefix) {
  for (const auto& row : rows) {
    if (creditCourses.count(row.code)) {
      throw RuleViolation(errorPrefix + row.code + " is already in the plan, so a credit can't also stand in for it");
    }
  }
}

// Changing results saves the new ones right before confirming again, so a change to only the
// results must stay allowed.
void checkConfirmedQuarters(const std::vector<PlanRow>& rows, const std::vector<PlanRow>& stored,
                            int confirmedThrough) {
  for (int quarter = 0; quarter <= confirmedThrough; ++quarter) {
    if (coursesIn(rows, quarter) != coursesIn(stored, quarter)) {
      throw RuleViolation(quarterLabel(quarter) + " is confirmed: only its results can change");
    }
  }
  std::vector<PlanRow> confirmed;
  std::copy_if(rows.begin(), rows.end(), std::back_inserter(confirmed),
               [confirmedThrough](const PlanRow& row) { return row.quarter <= confirmedThrough; });
  checkHasResults(confirmed);
}

void checkHasResults(const std::vector<PlanRow>& rows) {
  for (const auto& row : rows) {
    if (row.status == "planned") {
      throw RuleViolation(row.code + " in " + quarterLabel(row.quarter) + " needs a result: completed or failed");
    }
  }
}

void checkQuarterEnded(int startYear, int quarter, const Date& today) {
  if (!hasEnded(startYear, quarter, today)) throw RuleViolation(quarterLabel(quarter) + " hasn't ended yet");
}

}  // namespace rules
