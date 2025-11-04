// src/utils/requestProfilePdf.ts
export function openProfilePdf(email: string, intake?: string) {
    if (!email) return;
    const url = new URL(
        "https://finsapdev.qhtestingserver.com/login/member/dashboard/profile_pdf.php"
    );
    url.searchParams.set("email", email);
    if (intake) url.searchParams.set("intake", intake);

    // Uses a new tab; no CORS required.
    window.open(url.toString(), "_blank", "noopener,noreferrer");
}

/**
 * Optional: Fetch as Blob (needs CORS headers on the PHP)
 * Use only if you've enabled CORS on the server.
 */
export async function fetchProfilePdf(email: string, intake?: string) {
    if (!email) throw new Error("Email is required");
    const url = new URL(
        "https://finsapdev.qhtestingserver.com/login/member/dashboard/profile_pdf.php"
    );
    url.searchParams.set("email", email);
    if (intake) url.searchParams.set("intake", intake);

    const res = await fetch(url.toString(), {
        method: "GET",
        mode: "cors", // requires proper CORS on server
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const blob = await res.blob();
    const cd = res.headers.get("Content-Disposition") || "";
    const match = /filename="?([^"]+)"?/i.exec(cd);
    const filename = match?.[1] ?? `profile_${email}.pdf`;

    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = objUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(objUrl);
}
