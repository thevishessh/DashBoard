import { describe, expect, it } from "vitest";
import { courseName } from "./course";

// Spellings students really used, and official programme names.
const SAME: Record<string, string[]> = {
  "B.Tech": ["B .Tech", "B-Tech CSE", "b.tech", "BTECH", "B. Tech CSE AIML-2026", "BTech Electronic communication and engineering", "Bachelor of Technology (Civil Engineering)"],
  "B.Com": ["B.com", "B.com hons ACCA", "BCOM HONS (ACCA)", "Bcom.hons acca", "Bachelor of Commerce (Hons.)", "B.Com (Hons.) + ACCA (International Accounting and Finance) with Grant Thornton"],
  BBA: ["B.BA BA", "BBA[BA]", "Bba /ba.hon", "BBA in bussinus analytics", "BACHELOR OF BUSINESS ADMINISTRATION"],
  "BBA LLB": ["BBALLB", "BBA.LL.B", "BBA_LLb", "Bachelor of Business Administration and Bachelor of Law (Hons) Integrated"],
  "BA LLB": ["B.A.LL.B.", "BALLB", "BA_LLB(Hons.)", "Bachelor of Arts and Bachelor of Laws(Hons.) Integrated"],
  LLB: ["LL.B", "Bachelor of Law"],
  BA: ["Ba.jmc", "BA (Hons)", "BA.LA", "Bachelor of arts", "Ba psychology hons"],
  BCA: ["Bca hon", "BCA_HONS_AIML", "Bachelor of Computer Applications (Hons.)"],
  "B.Sc": ["B.S.c Biotechnology (Hons.)", "Bsc. (Hons) Microbiology", "Bachelor of Science (B.Sc.)", "B.Sc -(H&HM)"],
  "B.Des": ["B.des ( F&D )", "Bachelor of fashion designing", "Bhechlore of fashion designing", "Bachelor of Design (Interior Design)"],
  "B.Pharm": ["B-Pharm", "Bpharma", "Bachelor of Pharmacy"],
  "B.Arch": ["B.Arch", "Bachelor of Architecture"],
  MCA: ["Mca", "MASTER OF COMPUTER APPLICATION ARTIFICIAL INTELLIGENCE AND MACHINE LEARNING"],
  MBA: ["MBA Flagship", "Master of Business Administration (FinTech) with NSE Academy"],
  "M.Sc": ["Msc Data science", "Master of Science (Biotechnology)"],
  "M.Tech": ["Master of Technology (Computer Science and Engineering)"],
  LLM: ["LL.M.", "Master of Laws in Criminal Law"],
  PhD: ["Doctor of Philosophy - Law"],
  Other: ["", "Computing", "gbgrbgbbfb"],
};

describe("courseName", () => {
  for (const [name, spellings] of Object.entries(SAME))
    it(name, () => {
      for (const s of spellings) expect(`${s} -> ${courseName(s)}`).toBe(`${s} -> ${name}`);
    });
});
