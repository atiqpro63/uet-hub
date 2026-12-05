import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

type Relation<T> = T | T[] | null;
function one<T>(value: Relation<T>): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : value;
}
function xml(value: unknown) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
function columnName(index: number) {
  let value = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) value = String.fromCharCode(65 + ((n - 1) % 26)) + value;
  return value;
}
function cell(value: unknown, index: number, type: "String" | "Number" = "String") {
  const safe = type === "Number" && Number.isFinite(Number(value)) ? String(value) : xml(value);
  return `<Cell><Data ss:Type="${type}">${safe}</Data></Cell>`;
}
function sheet(name: string, rows: unknown[][]) {
  const safeName = name.replace(/[\\/?*:[\]]/g, " ").slice(0, 31) || "Attendance";
  return `<Worksheet ss:Name="${xml(safeName)}"><Table>${rows.map((row) => `<Row>${row.map((value, index) => cell(value, index, typeof value === "number" ? "Number" : "String")).join("")}</Row>`).join("")}</Table></Worksheet>`;
}

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = typeof auth?.claims?.sub === "string" ? auth.claims.sub : null;
  if (!userId) return NextResponse.json({ error: "Please sign in to export attendance." }, { status: 401 });

  const { data: profile } = await supabase.from("department_profiles")
    .select("role, account_status").eq("id", userId).maybeSingle();
  if (profile?.account_status !== "active" || !["faculty", "cr", "gr", "admin", "owner"].includes(profile.role)) {
    return NextResponse.json({ error: "Only active course staff can export attendance." }, { status: 403 });
  }

  const offeringId = request.nextUrl.searchParams.get("offering_id");
  if (offeringId && !/^[0-9a-f-]{36}$/i.test(offeringId)) {
    return NextResponse.json({ error: "Invalid course section." }, { status: 400 });
  }
  let offeringsQuery = supabase.from("course_offerings")
    .select("id, program_code, section_name, course:department_courses!inner(course_code, title)")
    .order("program_code").order("section_name");
  if (offeringId) offeringsQuery = offeringsQuery.eq("id", offeringId);
  const { data: offerings, error: offeringsError } = await offeringsQuery;
  if (offeringsError) return NextResponse.json({ error: "Could not load course sections." }, { status: 500 });
  if (!offerings?.length) return NextResponse.json({ error: "No accessible course section was found." }, { status: 404 });

  const worksheets: string[] = [];
  for (const offering of offerings) {
    const course = one(offering.course);
    const [{ data: roster, error: rosterError }, { data: sessions, error: sessionsError }] = await Promise.all([
      supabase.from("course_enrollments")
        .select("student_id, student:department_profiles!course_enrollments_student_id_fkey(registration_no, full_name)")
        .eq("course_offering_id", offering.id),
      supabase.from("class_sessions").select("id, session_date")
        .eq("course_offering_id", offering.id).order("session_date"),
    ]);
    if (rosterError || sessionsError) return NextResponse.json({ error: "Could not load attendance records." }, { status: 500 });
    const sessionIds = (sessions ?? []).map((session) => session.id);
    const { data: marks, error: marksError } = sessionIds.length
      ? await supabase.from("class_attendance").select("session_id, student_id, status").in("session_id", sessionIds)
      : { data: [], error: null };
    if (marksError) return NextResponse.json({ error: "Could not load attendance marks." }, { status: 500 });

    const markByStudent = new Map<string, Map<string, string>>();
    for (const mark of marks ?? []) {
      const bySession = markByStudent.get(mark.student_id) ?? new Map<string, string>();
      bySession.set(mark.session_id, mark.status);
      markByStudent.set(mark.student_id, bySession);
    }
    const headers = ["Registration No.", "Student Name", ...((sessions ?? []).map((session) => String(session.session_date))), "Present", "Late", "Absent", "Excused", "Not Marked", "Attended", "Total Classes", "Attendance %"];
    const rows: unknown[][] = [headers];
    for (const entry of roster ?? []) {
      const student = one(entry.student);
      const studentMarks = markByStudent.get(entry.student_id) ?? new Map<string, string>();
      const counts = { present: 0, late: 0, absent: 0, excused: 0 };
      const statuses = (sessions ?? []).map((session) => {
        const status = studentMarks.get(session.id) ?? "Not marked";
        if (status in counts) counts[status as keyof typeof counts] += 1;
        return status;
      });
      const total = sessions?.length ?? 0;
      const attended = counts.present + counts.late;
      const percentage = total ? Math.round((attended / total) * 10000) / 100 : 0;
      rows.push([student?.registration_no ?? "", student?.full_name ?? "Student", ...statuses,
        counts.present, counts.late, counts.absent, counts.excused, total - Object.values(counts).reduce((a, b) => a + b, 0),
        attended, total, percentage]);
    }
    const label = `${course?.course_code ?? "Course"} ${offering.program_code ?? ""} ${offering.section_name}`;
    worksheets.push(sheet(label, rows));
  }

  const workbook = `<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet" xmlns:html="http://www.w3.org/TR/REC-html40">${worksheets.join("")}</Workbook>`;
  const filename = offeringId ? "UET-Hub-section-attendance.xls" : "UET-Hub-semester-attendance.xls";
  return new NextResponse(workbook, {
    headers: {
      "Content-Type": "application/vnd.ms-excel; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
