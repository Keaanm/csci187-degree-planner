// The tables, and the migrations that bring a database made by an older version of the
// server up to date. Every step is safe to run again, so they all run on every start.

#include "Database.h"
#include "DatabaseDetail.h"

namespace {

// A CHECK that `column` is from `low` to `high`. The limits come from the server's own
// constants, so the tables and the checks in PlanRules and Validation can't drift apart.
std::string checkBetween(const std::string& column, int low, int high) {
  return "CHECK (" + column + " BETWEEN " + std::to_string(low) + " AND " + std::to_string(high) + ")";
}

// Quarters are numbered from 0, a student's first Fall (see Dates.h).
const std::string kQuarterCheck = checkBetween("quarter", 0, kLastQuarter);

}  // namespace

// Order matters: each step expects the tables and columns the ones before it made.
void Database::migrate() {
  createTables();
  createProgramTable();
  addPlanColumns();
  addStudentColumns();
  createCreditTable();
  addShareColumn();
  addCreditCourseColumn();
  createUnlistedCourseTable();
}

bool Database::hasColumn(const std::string& table, const std::string& column) {
  Statement info(db_, "SELECT 1 FROM pragma_table_info(?) WHERE name = ?");
  info.bind(1, table).bind(2, column);
  return info.step();
}

// Tables from the ER diagram (see API.md).
void Database::createTables() {
  // Plans saved before accounts have no owner, so no student could ever reach them.
  // Drop them so degree_plan is recreated with student_id below.
  if (hasColumn("degree_plan", "plan_id") && !hasColumn("degree_plan", "student_id")) {
    exec("DROP TABLE IF EXISTS plan_course; DROP TABLE degree_plan;");
  }
  exec(R"sql(
    CREATE TABLE IF NOT EXISTS student (
      student_id    INTEGER PRIMARY KEY,
      email         TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      start_year    INTEGER NOT NULL
    );
    -- A logged-in browser. token is the value of the session cookie.
    CREATE TABLE IF NOT EXISTS session (
      token      TEXT PRIMARY KEY,
      student_id INTEGER NOT NULL REFERENCES student(student_id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL  -- Unix time in seconds
    );
    CREATE TABLE IF NOT EXISTS course (
      course_id   INTEGER PRIMARY KEY,
      code        TEXT NOT NULL UNIQUE,
      title       TEXT NOT NULL,
      units       INTEGER NOT NULL,
      description TEXT NOT NULL
    );
    -- Rebuilt from courses.json on every start, so it's safe to drop. Dropping it also
    -- replaces the old version that stored prerequisite codes instead of ids.
    DROP TABLE IF EXISTS course_prerequisite;
    CREATE TABLE course_prerequisite (
      course_id       INTEGER NOT NULL REFERENCES course(course_id) ON DELETE CASCADE,
      prerequisite_id INTEGER NOT NULL REFERENCES course(course_id) ON DELETE CASCADE,
      prereq_group    INTEGER NOT NULL,
      PRIMARY KEY (course_id, prerequisite_id, prereq_group)
    );
    CREATE TABLE IF NOT EXISTS degree_requirement (
      requirement_id INTEGER PRIMARY KEY,
      description    TEXT NOT NULL,
      count          INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS course_requirement (
      course_id      INTEGER NOT NULL REFERENCES course(course_id) ON DELETE CASCADE,
      requirement_id INTEGER NOT NULL REFERENCES degree_requirement(requirement_id) ON DELETE CASCADE,
      position       INTEGER NOT NULL,
      PRIMARY KEY (course_id, requirement_id)
    );
    -- Not UNIQUE on student_id: a student can own several plans.
    -- AUTOINCREMENT so a deleted plan's id is never given to a new plan (see
    -- neverReusePlanIds).
    CREATE TABLE IF NOT EXISTS degree_plan (
      plan_id    INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES student(student_id) ON DELETE CASCADE,
      last_saved TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS degree_plan_student ON degree_plan(student_id);
  )sql");
  createPlanCourse("plan_course");

  // Before retakes, plan_course allowed each course once per plan and had no 'failed'
  // status. Rebuild it with the new key and status, copying every saved row.
  // The old table's primary key is (plan_id, course_id); the new one adds quarter.
  bool beforeRetakes;
  {
    // Scoped so the statement is finished before the table is dropped.
    Statement keyColumns(db_, "SELECT COUNT(*) FROM pragma_table_info('plan_course') WHERE pk > 0");
    keyColumns.step();
    beforeRetakes = keyColumns.intAt(0) == 2;
  }
  if (beforeRetakes) {
    exec("BEGIN");
    try {
      createPlanCourse("plan_course_new");
      exec(R"sql(
        INSERT INTO plan_course_new (plan_id, course_id, quarter, status, position)
          SELECT plan_id, course_id, quarter, status, position FROM plan_course;
        DROP TABLE plan_course;
        ALTER TABLE plan_course_new RENAME TO plan_course;
      )sql");
      exec("COMMIT");
    } catch (...) {
      exec("ROLLBACK");
      throw;
    }
  }
}

// position keeps the order courses were added within each quarter. A course can be in a
// plan more than once (a retake after a failed attempt), but only once per quarter.
void Database::createPlanCourse(const std::string& table) {
  exec("CREATE TABLE IF NOT EXISTS " + table + R"sql( (
      plan_id   INTEGER NOT NULL REFERENCES degree_plan(plan_id) ON DELETE CASCADE,
      course_id INTEGER NOT NULL REFERENCES course(course_id) ON DELETE CASCADE,
      quarter   INTEGER NOT NULL )sql" + kQuarterCheck + R"sql(,
      status    TEXT NOT NULL CHECK (status IN ('planned', 'completed', 'failed')),
      position  INTEGER NOT NULL,
      PRIMARY KEY (plan_id, course_id, quarter)
    ))sql");
}

// Courses a student added that aren't in the course list, like a University Core class we
// don't list. Each is in a quarter like a plan_course row and shares its position numbers,
// so the two tables together keep the order the student added courses. requirement_id is
// the University Core requirement it meets; like plan_credit's, it has no foreign key.
void Database::createUnlistedCourseTable() {
  exec(R"sql(
    CREATE TABLE IF NOT EXISTS plan_unlisted_course (
      plan_id        INTEGER NOT NULL REFERENCES degree_plan(plan_id) ON DELETE CASCADE,
      name           TEXT NOT NULL,
      units          INTEGER NOT NULL )sql" + checkBetween("units", rules::kMinUnits, rules::kMaxCourseUnits) + R"sql(,
      requirement_id INTEGER,
      quarter        INTEGER NOT NULL )sql" + kQuarterCheck + R"sql(,
      status         TEXT NOT NULL CHECK (status IN ('planned', 'completed', 'failed')),
      position       INTEGER NOT NULL,
      PRIMARY KEY (plan_id, name, quarter)
    )
  )sql");
}

// A credit can stand in for a catalog course (AP Calculus for MATH 11): course_id, NULL when
// it doesn't. Added with ALTER TABLE so existing credits are kept, standing in for nothing.
// course_ids survive a reseed (seed() upserts by code), so the link does too; if a course is
// dropped from courses.json, its credits stay and stand in for nothing (SET NULL).
void Database::addCreditCourseColumn() {
  if (!hasColumn("plan_credit", "course_id")) {
    exec("ALTER TABLE plan_credit ADD COLUMN course_id INTEGER REFERENCES course(course_id) ON DELETE SET NULL");
  }
}

// Share link: a plan's read-only link token, NULL while the plan isn't shared. Added with
// ALTER TABLE so existing plans are kept, not shared. ALTER TABLE can't add UNIQUE, so a
// unique index makes sure two plans never get the same token (several NULLs are fine).
void Database::addShareColumn() {
  if (!hasColumn("degree_plan", "share_token")) {
    exec("ALTER TABLE degree_plan ADD COLUMN share_token TEXT");
  }
  exec("CREATE UNIQUE INDEX IF NOT EXISTS degree_plan_share_token ON degree_plan(share_token)");
}

// Other credit: units on a plan that aren't courses in our catalog. requirement_id has no
// foreign key because seed() reloads degree_requirement on every start; savePlan checks it
// instead. Requirement ids are their position in requirements.json, so they stay the same
// as long as requirements are only added at the end of that file.
void Database::createCreditTable() {
  exec(R"sql(
    CREATE TABLE IF NOT EXISTS plan_credit (
      credit_id      INTEGER PRIMARY KEY AUTOINCREMENT,
      plan_id        INTEGER NOT NULL REFERENCES degree_plan(plan_id) ON DELETE CASCADE,
      kind           TEXT NOT NULL CHECK (kind IN ('core', 'elective', 'ap', 'transfer', 'abroad')),
      description    TEXT NOT NULL,
      units          INTEGER NOT NULL )sql" + checkBetween("units", rules::kMinUnits, rules::kMaxCreditUnits) + R"sql(,
      requirement_id INTEGER,
      position       INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS plan_credit_plan ON plan_credit(plan_id);
  )sql");
}

// Finished quarters: the last quarter whose results the student confirmed, NULL until they
// confirm one. Added with ALTER TABLE so existing students are kept.
void Database::addStudentColumns() {
  if (!hasColumn("student", "confirmed_through")) {
    exec("ALTER TABLE student ADD COLUMN confirmed_through INTEGER " + checkBetween("confirmed_through", 0, kLastQuarter));
  }
}

// Several plans: each has a name and the emphasis it follows (NULL until one is chosen).
// Added with ALTER TABLE so existing plans are kept; they're named "Main plan".
void Database::addPlanColumns() {
  if (!hasColumn("degree_plan", "name")) {
    exec("ALTER TABLE degree_plan ADD COLUMN name TEXT NOT NULL DEFAULT 'Main plan'");
  }
  if (!hasColumn("degree_plan", "program_id")) {
    exec("ALTER TABLE degree_plan ADD COLUMN program_id INTEGER REFERENCES program(program_id) ON DELETE SET NULL");
  }
  neverReusePlanIds();
  // Every student has at least one plan. Sign-up makes a "Main plan"; students who signed
  // up before it did (and never saved) get an empty one here.
  Statement backfill(db_, R"sql(
    INSERT INTO degree_plan (student_id, last_saved)
      SELECT student_id, ? FROM student
      WHERE student_id NOT IN (SELECT student_id FROM degree_plan))sql");
  backfill.bind(1, NEVER_SAVED);
  backfill.run();
}

// Without AUTOINCREMENT, SQLite gives a new plan the id of the newest plan if it was
// deleted. A browser that still had the deleted plan open would then save its courses over
// the new plan (#22). Older databases are rebuilt with AUTOINCREMENT, keeping every plan
// and its id, so saved courses stay attached. The share link's unique index is dropped with
// the old table; addShareColumn, which runs after this, makes it again.
void Database::neverReusePlanIds() {
  Statement autoincrement(db_, R"sql(
    SELECT 1 FROM sqlite_master
    WHERE type = 'table' AND name = 'degree_plan' AND sql LIKE '%AUTOINCREMENT%')sql");
  if (autoincrement.step()) return;

  // This runs before addShareColumn, so share_token is usually added afterwards, but copy it
  // if it's already there. Any other column would be lost, so refuse to start instead: a
  // new degree_plan column added before this point must be copied here too.
  std::string columns = "plan_id, student_id, last_saved, name, program_id";
  std::string shareColumn;
  if (hasColumn("degree_plan", "share_token")) {
    columns += ", share_token";
    shareColumn = ",\n        share_token TEXT";
  }
  {
    Statement unknown(db_, R"sql(
      SELECT name FROM pragma_table_info('degree_plan')
      WHERE name NOT IN ('plan_id', 'student_id', 'last_saved', 'name', 'program_id', 'share_token'))sql");
    if (unknown.step()) {
      throw std::runtime_error("Rebuilding degree_plan would lose its column " + unknown.textAt(0));
    }
  }

  // Foreign keys must be off while degree_plan is dropped, or dropping it would delete
  // every plan_course row. The pragma can't change inside a transaction.
  exec("PRAGMA foreign_keys = OFF");
  exec("BEGIN");
  try {
    exec(R"sql(
      CREATE TABLE degree_plan_new (
        plan_id    INTEGER PRIMARY KEY AUTOINCREMENT,
        student_id INTEGER NOT NULL REFERENCES student(student_id) ON DELETE CASCADE,
        last_saved TEXT NOT NULL,
        name       TEXT NOT NULL DEFAULT 'Main plan',
        program_id INTEGER REFERENCES program(program_id) ON DELETE SET NULL)sql" +
         shareColumn + R"sql(
      );
      INSERT INTO degree_plan_new ()sql" + columns + ") SELECT " + columns + R"sql( FROM degree_plan;
      DROP TABLE degree_plan;
      ALTER TABLE degree_plan_new RENAME TO degree_plan;
      CREATE INDEX IF NOT EXISTS degree_plan_student ON degree_plan(student_id);
    )sql");
    Statement broken(db_, "SELECT 1 FROM pragma_foreign_key_check");
    if (broken.step()) throw std::runtime_error("Rebuilding degree_plan broke a foreign key");
    exec("COMMIT");
  } catch (...) {
    exec("ROLLBACK");
    exec("PRAGMA foreign_keys = ON");
    throw;
  }
  exec("PRAGMA foreign_keys = ON");
}

// The major, its emphases and the University Core. Seeded from programs.json.
void Database::createProgramTable() {
  exec(R"sql(
    CREATE TABLE IF NOT EXISTS program (
      program_id INTEGER PRIMARY KEY,
      name       TEXT NOT NULL,
      kind       TEXT NOT NULL CHECK (kind IN ('major', 'emphasis', 'core'))
    );
  )sql");
  // Each requirement belongs to one program. units is the minimum units, for the requirements
  // the bulletin also measures in units (a Pathway), and NULL otherwise. Added with ALTER
  // TABLE so a database from before programs keeps working; seed() fills them in.
  if (!hasColumn("degree_requirement", "program_id")) {
    exec("ALTER TABLE degree_requirement ADD COLUMN program_id INTEGER REFERENCES program(program_id)");
  }
  if (!hasColumn("degree_requirement", "units")) {
    exec("ALTER TABLE degree_requirement ADD COLUMN units INTEGER");
  }
}
