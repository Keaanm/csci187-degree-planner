// Keaan Mirchandani
// Makes a demo student with a realistic plan, for the demo video and for trying the app:
// a CS student in the Software emphasis who started in Fall 2024, with confirmed results
// (one failed course, retaken), AP credit, University Core classes in its quarters (most of
// them unlisted courses), and a "what if" copy for a study abroad quarter. Uses only the
// public API (see API.md).
//
// Start the app (npm run dev), then: npm run demo
// API_URL picks another backend (default http://localhost:3001).

const API = process.env.API_URL ?? 'http://localhost:3001';
const EMAIL = 'demo.student@scu.edu';
const PASSWORD = 'planner-demo-2026';

let cookie = '';

async function call(method, path, body) {
  const response = await fetch(API + path, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const setCookie = response.headers.get('set-cookie');
  if (setCookie) cookie = setCookie.split(';')[0];
  const text = await response.text();
  const json = text ? JSON.parse(text) : null;
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${json?.error ?? text}`);
  return json;
}

// Year 1 Fall is quarter 0. Years 1 and 2 (quarters 0-5) have ended. Quarters 0-4 are confirmed;
// Year 2 Spring (quarter 5) is left for the demo video to confirm with "Confirm results".
// University Core classes go in their quarters: the ones our course list has by code, the
// rest as unlisted courses with the Core requirement they meet. Requirement ids are
// positions in src/data/requirements.json (the Core's are 14-33). MATH 12, PHYS 31 and
// CSCI 10 also meet the Core's Mathematics, Natural Science and Science, Technology &
// Society.
const done = (code, quarter) => ({ code, quarter, status: 'completed' });
const planned = (code, quarter) => ({ code, quarter, status: 'planned' });
// Most Core classes are 4 units.
const CORE_CLASS_UNITS = 4;
// Core: Second Language, which the study abroad plan meets with credit instead.
const SECOND_LANGUAGE = 23;
// Program ids are positions in src/data/programs.json.
const SOFTWARE_EMPHASIS = 2;
// Confirmed through Year 2 Winter, leaving Year 2 Spring for "Confirm results".
const CONFIRMED_THROUGH = 4;
const unlisted = (name, requirementId, quarter, status = 'planned') => ({
  name,
  units: CORE_CLASS_UNITS,
  requirementId,
  quarter,
  status,
});
const courses = [
  done('CSCI 10', 0), done('MATH 12', 0), done('MATH 51', 0), done('ENGL 1A', 0),
  done('CSCI 60', 1), { code: 'MATH 13', quarter: 1, status: 'failed' }, done('PHYS 31', 1), done('ENGL 2A', 1),
  done('CSCI 61', 2), done('MATH 13', 2), done('ECEN 21', 2), done('HIST 11A', 2),
  done('CSCI 62', 3), done('MATH 14', 3), done('CSEN 20', 3), done('HIST 12A', 3),
  done('MATH 53', 4), done('CSCI 161', 4), done('CSEN 146', 4), unlisted('TESP 65: Religion, Theology and Culture II', 21, 4, 'completed'),
  done('CSCI 163', 5), done('MATH 122', 5), done('CSEN 177', 5),
  planned('CSCI 169', 6), planned('CSCI 168', 6), unlisted('SPAN 2: Elementary Spanish II', SECOND_LANGUAGE, 6), unlisted('ARTS 74: Digital Photography', 24, 6),
  planned('CSCI 183', 7), planned('RSOC 9', 7), unlisted('POLI 1: Introduction to U.S. Politics', 25, 7), unlisted('ETHN 5: Introduction to Ethnic Studies', 26, 7),
  planned('CSCI 187', 8), unlisted('PHIL 6: Ethics in the Digital Age', 27, 8), unlisted('ECON 1: Principles of Microeconomics', 30, 8),
  unlisted('ENGL 181: Writing for Technical Professions', 31, 8),
  unlisted('RSOC 132: Religion, Theology and Culture III', 22, 9), unlisted('SOCI 49: Community Engagement (Arrupe)', 32, 9),
  unlisted('PHSC 1: Pathway in Public Health', 33, 9), unlisted('PHSC 100: Pathway in Public Health', 33, 9),
  planned('ANTH 6', 10), unlisted('PSYC 120: Pathway in Public Health', 33, 10), unlisted('SOCI 165: Pathway in Public Health', 33, 10),
];

const credits = [{ kind: 'ap', description: 'AP Calculus AB (score 5)', units: 4, requirementId: null, courseCode: 'MATH 11' }];

async function main() {
  try {
    await call('POST', '/api/signup', { email: EMAIL, password: PASSWORD, startYear: 2024 });
  } catch (e) {
    if (!String(e.message).includes('409')) throw e;
    console.log(`${EMAIL} already exists. Delete server/degree_planner.db (with the server stopped) to start over.`);
    return;
  }
  const [main] = await call('GET', '/api/me/plans');
  await call('PATCH', `/api/me/plans/${main.planId}`, { programId: SOFTWARE_EMPHASIS });
  await call('PUT', `/api/me/plans/${main.planId}`, { courses, credits });
  await call('PATCH', '/api/me', { confirmedThrough: CONFIRMED_THROUGH, planId: main.planId });

  // A "what if": study abroad in Year 3 Fall, with that quarter's classes moved later and
  // the abroad program's Spanish credit meeting Second Language in place of SPAN 2.
  const later = { 'CSCI 169': 11, 'CSCI 168': 10, 'ARTS 74: Digital Photography': 11 };
  const abroad = await call('POST', '/api/me/plans', { name: 'Study abroad, Fall 2026', copyFrom: main.planId, programId: SOFTWARE_EMPHASIS });
  await call('PUT', `/api/me/plans/${abroad.planId}`, {
    courses: courses
      .filter((c) => c.requirementId !== SECOND_LANGUAGE)
      .map((c) => ({ ...c, quarter: later[c.code ?? c.name] ?? c.quarter })),
    credits: [
      ...credits,
      { kind: 'abroad', description: 'Spanish language and culture, Barcelona', units: 8, requirementId: SECOND_LANGUAGE, courseCode: null },
    ],
  });

  console.log(`Made ${EMAIL} (password ${PASSWORD}) with two plans. Log in at http://localhost:5173.`);
}

main().catch((e) => {
  console.error(e.message);
  console.error(`Is the API running at ${API}? Start it with npm run dev.`);
  process.exit(1);
});
