// Keaan Mirchandani
// Makes a demo student with a realistic plan, for the demo video and for trying the app:
// a CS student in the Software emphasis who started in Fall 2024, with results for its first two years
// confirmed results (one failed course, retaken), AP and University Core credit, and a
// "what if" copy for a study abroad quarter. Uses only the public API (see API.md).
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
const done = (code, quarter) => ({ code, quarter, status: 'completed' });
const planned = (code, quarter) => ({ code, quarter, status: 'planned' });
const courses = [
  done('CSCI 10', 0), done('MATH 12', 0), done('MATH 51', 0),
  done('CSCI 60', 1), { code: 'MATH 13', quarter: 1, status: 'failed' }, done('PHYS 31', 1),
  done('CSCI 61', 2), done('MATH 13', 2), done('ECEN 21', 2),
  done('CSCI 62', 3), done('MATH 14', 3), done('CSEN 20', 3),
  done('MATH 53', 4), done('CSCI 161', 4), done('CSEN 146', 4),
  done('CSCI 163', 5), done('MATH 122', 5), done('CSEN 177', 5),
  planned('CSCI 169', 6), planned('CSCI 168', 6),
  planned('CSCI 183', 7),
  planned('CSCI 187', 8),
];

// University Core requirement ids are positions in src/data/requirements.json (14-33).
const core = (requirementId, description, units = 4) => ({ kind: 'core', description, units, requirementId, courseCode: null });
const credits = [
  { kind: 'ap', description: 'AP Calculus AB (score 5)', units: 4, requirementId: null, courseCode: 'MATH 11' },
  core(14, 'ENGL 1A: Composition and Rhetoric'),
  core(15, 'ENGL 2A: Critical Thinking and Writing II'),
  core(16, 'HIST 11A: Cultures and Ideas I'),
  core(17, 'HIST 12A: Cultures and Ideas II'),
  core(18, 'ANTH 3: Cultures and Ideas III'),
  core(19, 'MATH 8: Calculus for the Core'),
  core(20, 'RSOC 9: Religion, Theology and Culture I'),
  core(21, 'TESP 65: Religion, Theology and Culture II'),
  core(22, 'RSOC 132: Religion, Theology and Culture III'),
  core(23, 'SPAN 2: Elementary Spanish II'),
  core(24, 'ARTS 74: Digital Photography'),
  core(25, 'POLI 1: Introduction to U.S. Politics'),
  core(26, 'ETHN 5: Introduction to Ethnic Studies'),
  core(27, 'PHIL 6: Ethics in the Digital Age'),
  core(28, 'ENVS 21: Introduction to Environmental Science'),
  core(29, 'ENGR 19: Ethics in Technology'),
  core(30, 'ECON 1: Principles of Microeconomics'),
  core(31, 'ENGL 181: Writing for Technical Professions'),
  core(32, 'SOCI 49: Community Engagement (Arrupe)'),
  core(33, 'Pathway: Public Health, PHSC 1'),
  core(33, 'Pathway: Public Health, PHSC 100'),
  core(33, 'Pathway: Public Health, PSYC 120'),
  core(33, 'Pathway: Public Health, SOCI 165'),
];

async function main() {
  try {
    await call('POST', '/api/signup', { email: EMAIL, password: PASSWORD, startYear: 2024 });
  } catch (e) {
    if (!String(e.message).includes('409')) throw e;
    console.log(`${EMAIL} already exists. Delete server/degree_planner.db (with the server stopped) to start over.`);
    return;
  }
  const [main] = await call('GET', '/api/me/plans');
  await call('PATCH', `/api/me/plans/${main.planId}`, { programId: 2 }); // Software emphasis
  await call('PUT', `/api/me/plans/${main.planId}`, { courses, credits });
  await call('PATCH', '/api/me', { confirmedThrough: 4, planId: main.planId });

  // A "what if": study abroad in Year 3 Fall, with that quarter's courses moved later and
  // the abroad program's Spanish credit standing in for SPAN 2.
  const abroad = await call('POST', '/api/me/plans', { name: 'Study abroad, Fall 2026', copyFrom: main.planId, programId: 2 });
  await call('PUT', `/api/me/plans/${abroad.planId}`, {
    courses: courses.map((c) =>
      c.code === 'CSCI 169' ? { ...c, quarter: 8 } : c.code === 'CSCI 168' ? { ...c, quarter: 9 } : c,
    ),
    credits: [
      ...credits.filter((c) => c.requirementId !== 23),
      { kind: 'abroad', description: 'Spanish language and culture, Barcelona', units: 8, requirementId: 23, courseCode: null },
    ],
  });

  console.log(`Made ${EMAIL} (password ${PASSWORD}) with two plans. Log in at http://localhost:5173.`);
}

main().catch((e) => {
  console.error(e.message);
  console.error(`Is the API running at ${API}? Start it with npm run dev.`);
  process.exit(1);
});
