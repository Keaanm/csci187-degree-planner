#pragma once

// Shared by the Database*.cpp files only; nothing outside the Database class uses these.

#include <stdexcept>
#include <string>

#include <sqlite3.h>

// RAII wrapper around a prepared statement.
class Statement {
 public:
  Statement(sqlite3* db, const std::string& sql) : db_(db) {
    if (sqlite3_prepare_v2(db, sql.c_str(), -1, &stmt_, nullptr) != SQLITE_OK) {
      throw std::runtime_error(std::string("SQL error: ") + sqlite3_errmsg(db));
    }
  }
  ~Statement() { sqlite3_finalize(stmt_); }
  Statement(const Statement&) = delete;
  Statement& operator=(const Statement&) = delete;

  Statement& bind(int i, int value) {
    sqlite3_bind_int(stmt_, i, value);
    return *this;
  }
  Statement& bind(int i, const std::string& value) {
    // Pass the length, so a string with a NUL byte isn't cut short.
    sqlite3_bind_text(stmt_, i, value.c_str(), static_cast<int>(value.size()), SQLITE_TRANSIENT);
    return *this;
  }

  // True while there is a row to read.
  bool step() {
    int rc = sqlite3_step(stmt_);
    if (rc == SQLITE_ROW) return true;
    if (rc == SQLITE_DONE) return false;
    throw std::runtime_error(std::string("SQL error: ") + sqlite3_errmsg(db_));
  }
  // Clears the bindings and rewinds, so the statement can be run again.
  void reset() {
    sqlite3_reset(stmt_);
    sqlite3_clear_bindings(stmt_);
  }
  // For INSERT/UPDATE/DELETE: run once, then reset.
  void run() {
    step();
    reset();
  }

  int intAt(int col) { return sqlite3_column_int(stmt_, col); }
  // Reads the column's full length, so text with a NUL byte isn't cut short.
  std::string textAt(int col) {
    auto text = reinterpret_cast<const char*>(sqlite3_column_text(stmt_, col));
    return text ? std::string(text, sqlite3_column_bytes(stmt_, col)) : "";
  }
  bool isNull(int col) { return sqlite3_column_type(stmt_, col) == SQLITE_NULL; }

 private:
  sqlite3* db_;
  sqlite3_stmt* stmt_ = nullptr;
};

// A plan nobody has saved yet stores "" in last_saved (the column is NOT NULL in older
// databases), and the API sends it as null, so a new plan doesn't claim to have been saved.
const char* const NEVER_SAVED = "";
