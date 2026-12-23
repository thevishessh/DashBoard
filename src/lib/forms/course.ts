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

/** The degree behind any way of writing it, honours and specialisations included; "Other" when it cannot be told. */
export function courseName(text: string): string {
  const s = text
    .toLowerCase()
    .replace(/^\s*b\w*l[oe]re?s?\s+(of|in)\b/, "b") // Bachelor of, and misspellings of it
    .replace(/^\s*masters?\s+(of|in)\b/, "m")
    .replace(/^\s*doctor of philosophy/, "phd")
    .replace(/[^a-z]/g, "");
  return DEGREES.find(([re]) => re.test(s))?.[1] ?? OTHER_COURSE;
}
