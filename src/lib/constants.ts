export const SCHOOLS_API =
    "https://internationalscholarsdev.qhtestingserver.com/APIs/universities_api.php";


export const REPORT_URL =
    (import.meta.env.VITE_REPORT_URL as string) || "generate_report.php";


export const DEFAULTS = {
    STUDENT_EMAIL: (import.meta.env.VITE_STUDENT_EMAIL as string) || "",
    INTAKE: (import.meta.env.VITE_INTAKE as string) || "",
} as const;


export const ANALYTIC_WEIGHTS = {
    program: 0.35,
    gpa: 0.20,
    skill: 0.20,
    financial: 0.15,
    geo: 0.05,
    risk: 0.05,
} as const;


export const TABS = ["engine", "knowledge"] as const;
export type Tab = typeof TABS[number];