// Students type their course freely ("B .Tech", "BTECH CSE", "Bachelor of Technology"). One name per degree, first match wins.
const DEGREES: [RegExp, string][] = [
  [/^phd/, "PhD"],
  [/^(llm|mlaw)/, "LLM"],
  [/^(mba|mbus)/, "MBA"],
  [/^(mca|mcomp)/, "MCA"],
  [/^mtech/, "M.Tech"],
  [/^msc/, "M.Sc"],
  [/^(llb|blaw)/, "LLB"],
  [/^(bba|bbus).*(llb|law)/, "BBA LLB"],
  [/^ba.*(llb|law)/, "BA LLB"],
  [/^(bba|bbus)/, "BBA"],
  [/^(bca|bcomp)/, "BCA"], // before B.Com: "Bachelor of Computer Applications"
  [/^bcom/, "B.Com"],
  [/^btech/, "B.Tech"],
  [/^bsc/, "B.Sc"],
  [/^(bdes|bfashion)/, "B.Des"],
  [/^bpharm/, "B.Pharm"],
  [/^barch/, "B.Arch"],
  [/^ba/, "BA"],
];

export const OTHER_COURSE = "Other";

/** The degree behind any way of writing it; "Other" when it cannot be told. */
export function courseName(text: string): string {
  const s = text
    .toLowerCase()
    .replace(/^\s*b\w*l[oe]re?s?\s+(of|in)\b/, "b") // Bachelor of, and misspellings of it
    .replace(/^\s*masters?\s+(of|in)\b/, "m")
    .replace(/^\s*doctor of philosophy/, "phd")
    .replace(/[^a-z]/g, "");
  return DEGREES.find(([re]) => re.test(s))?.[1] ?? OTHER_COURSE;
}

const SHORT: [RegExp, string][] = [
  [/computer science (and )?engineering/gi, "CSE"],
  [/artificial intelligence (and )?machine learning/gi, "AI ML"],
  [/artificial intelligence/gi, "AI"],
  [/electronics and communication engineering/gi, "ECE"],
  [/information technology/gi, "IT"],
  [/journalism and mass communication/gi, "Journalism"],
  [/ engineering$/i, ""],
];

/** The branch in an official programme name, e.g. "CSE AI ML" or "Biotechnology"; "" for the plain degree. */
function branchName(program: string): string {
  if (/\+ ACCA/.test(program) && /^b\.?com/i.test(program)) return "ACCA";
  let s = program
    .replace(/^(bachelor|master|doctor) of (technology|business administration|arts|science|commerce|computer applications?|design|pharmacy|architecture|laws?|philosophy)/i, "")
    .replace(/^\s*and bachelor of laws?/i, "")
    .replace(/\s*(\+ ACCA\b.*|\bwith [A-Z].*)$/, "")
    .replace(/\(?\bhons\b\.?\s*\)?/gi, " ")
    .replace(/\bintegrated\b/gi, " ")
    .replace(/^\s*in\b/i, " ")
    .replace(/[(),-]/g, " ");
  const lateral = /lateral entry/i.test(s);
  s = s.replace(/lateral entry/i, " ").replace(/\s+/g, " ").trim();
  for (const [re, short] of SHORT) s = s.replace(re, short);
  return `${s}${lateral ? " Lateral Entry" : ""}`.trim();
}

// Degrees offered both plain and with branches: the plain one needs a name of its own beside "all BBA".
const PLAIN: Record<string, string> = { BBA: "General", BCA: "General", MBA: "General", MCA: "General", "B.Com": "Hons" };
const NO_BRANCHES = ["B.Pharm", "B.Arch", "LLB", "BA LLB", "BBA LLB", OTHER_COURSE];

/** Course and branch of a submission: from the official programme, else the degree from what was typed. */
export function courseOf(official: string | undefined, typed: string): { course: string; branch: string } {
  const course = courseName(official || typed);
  if (official) return { course, branch: branchName(official) || PLAIN[course] || "" };
  return { course, branch: NO_BRANCHES.includes(course) ? "" : "(branch not known)" };
}

/** Course and branch as one name: what the list shows and the filter matches. */
export const fullCourse = (r: { course: string; branch: string }) => (r.branch ? `${r.course} ${r.branch}` : r.course);
