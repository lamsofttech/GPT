// src/lib/types.ts

export type ProgramOpt = { name: string; url?: string | null };
export type SchoolOpt = {
    id: number;
    name: string;
    web_link?: string | null;
    programs: ProgramOpt[];
};

export type Components = Partial<{
    program: number;   // 0..100
    skill: number;     // 0..100
    gpa: number;       // 0..100
    financial: number; // 0..100
    geo: number;       // 0..100
    risk: number;      // 0..100
}>;

export type Explain = {
    positives?: string[];
    risks?: string[];
    because_you?: string[];
    suggestions?: string[];
    evidence?: {
        exam_gate?: {
            gre_required?: boolean;
            gmat_required?: boolean;
            gre_status?: string;
            gmat_status?: string;
            passed?: boolean;
        };
        intake?: {
            preferred_intake?: string;
            intake_fit?: number;
            spring_window?: [string, string];
            fall_window?: [string, string];
        };
        degree?: {
            masters_option_match?: boolean;
            specialization_match?: boolean;
            is_stem?: boolean;
            degree_fit?: number;
        };
        discipline?: {
            ug_map_ok?: boolean;
            ug_tokens_hit?: number;
            discipline_fit?: number;
            ug_degree?: string;
            ug_class?: string;
        };
        skills?: { matched_skills?: string[]; skill_fit?: number };
        finance?: {
            yearly_fee?: number;
            budget_usd?: number;
            app_cost?: string;
            financial_fit?: number;
            lender_tiers_raw?: any;
            partner_school?: boolean;
            residency_status?: string | null;
            cosigner_available?: boolean | string | null;
            sponsor_available?: boolean | string | null;
            reasons?: string[];
        };
        geo?: {
            country?: string;
            state?: string;
            target_region_match?: boolean | null;
            geo_fit?: number;
            partner?: boolean;
        };
        risk?: { acceptance_pct?: number; risk_fit?: number };
    };
};

export type Top5UI = {
    rank: number;
    school: string;
    program: string;
    program_id: string | null;
    score: number; // internal (0..1)
    reasons: string[];
    components?: Components;
    explain?: Explain;
    link?: string | null;
    _fit?: number; // internal composite (0..1)
};

export type ChatMsg = { id: string; role: "user" | "bot"; html: string };
