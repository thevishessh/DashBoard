// Sidebar modules. Add a new module here; set enabled:false to list it as "Coming soon".
export type ModuleId = "overview" | "verification" | "uploads" | "queue" | "complaints" | "id-cards";

export interface DashboardModule {
  id: ModuleId;
  label: string;
  enabled: boolean;
}

export const MODULES: DashboardModule[] = [
  { id: "overview", label: "Overview", enabled: true },
  { id: "verification", label: "Document verification", enabled: true }, // tabs: summary, student records
  { id: "uploads", label: "Online verification", enabled: true }, // students upload at /upload, AI pre-checks, staff approve
  { id: "queue", label: "Verification queue", enabled: true }, // token desk; students take tokens at /queue, standee at /standee
  { id: "complaints", label: "Complaints and requests", enabled: true },
  { id: "id-cards", label: "ID cards", enabled: false },
];

export const COMING_SOON_LABEL = "Coming soon";
