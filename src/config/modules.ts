// Sidebar modules. Add a new module here; set enabled:false to list it as "Coming soon".
export type ModuleId = "overview" | "verification" | "forms" | "queue" | "complaints" | "id-cards" | "profile";

export interface DashboardModule {
  id: ModuleId;
  label: string;
  enabled: boolean;
}

export const MODULES: DashboardModule[] = [
  { id: "overview", label: "Overview", enabled: true },
  { id: "verification", label: "Document verification", enabled: true }, // tabs: summary, student records
  { id: "forms", label: "Form submissions", enabled: true }, // Google Form uploads; staff verify each document (Apps Script Web App)
  { id: "queue", label: "Verification queue", enabled: true }, // token desk; students take tokens at /queue, standee at /standee
  { id: "complaints", label: "Complaints and requests", enabled: true },
  { id: "id-cards", label: "ID cards", enabled: true }, // copy of the ID card Sheet (apps-script/id-cards)
  { id: "profile", label: "My profile", enabled: true }, // own work; admins also manage the staff list. Only with personal sign-in
];

export const COMING_SOON_LABEL = "Coming soon";
