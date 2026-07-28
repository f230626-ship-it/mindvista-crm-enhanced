"use server";

// ============================================================================
// LinkedIn Intelligence Module - Server Actions
// ============================================================================

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentEmployee, canAccessSales } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import { generateRecommendations } from "@/lib/linkedin/recommendations";
import {
  detectDatasetType,
  parseCSV,
  parseProfileData,
  parsePositionsData,
  parseSkillsData,
  parseEndorsementsData,
  parseProjectsData,
  parseEducationData,
  parseCertificationsData,
  parseInvitationsData,
  parseConnectionsData,
  parseCompanyFollowsData,
  parseLearningData,
  parseEventsData,
  parseJobApplicationsData,
  parseRichMediaData,
  calculateYearsOfExperience,
  getTopSkills,
} from "@/lib/linkedin/parser";
import type {
  LinkedInImport,
  LinkedInSummary,
  CSVDataset,
  LinkedInDatasetType,
} from "@/types/linkedin";

// ============================================================================
// Get LinkedIn Imports
// ============================================================================

export async function getLinkedInImports(employeeId?: string): Promise<LinkedInImport[]> {
  const supabase = await createClient();

  let query = supabase
    .from("linkedin_imports")
    .select("*")
    .order("created_at", { ascending: false });

  if (employeeId) {
    query = query.eq("employee_id", employeeId);
  }

  const { data, error } = await query;

  if (error) {
    console.error("Error fetching LinkedIn imports:", error);
    return [];
  }

  return data || [];
}

// ============================================================================
// Get Latest LinkedIn Import for Employee
// ============================================================================

export async function getLatestLinkedInImport(
  employeeId: string
): Promise<LinkedInImport | null> {
  // Use admin client — this is called from server-side contexts where the
  // user is already verified via requireSalesAccess(). RLS on linkedin_imports
  // historically compared employee_id (employees.id) against auth.uid()
  // (auth.users.id) which are different UUIDs, silently returning 0 rows.
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from("linkedin_imports")
    .select("*")
    .eq("employee_id", employeeId)
    .eq("status", "completed")
    .order("created_at", { ascending: false })
    .limit(1)
    .single();

  if (error) {
    if (error.code !== "PGRST116") {
      // PGRST116 = "no rows" — not a real error, just no import yet
      console.error("[LinkedIn] getLatestLinkedInImport error:", error.message);
    }
    return null;
  }

  return data;
}

// ============================================================================
// Process LinkedIn Export
// ============================================================================

export async function processLinkedInExport(
  formData: FormData
): Promise<{ success: boolean; importId?: string; error?: string }> {
  let importRecordId: string | undefined;

  try {
    // Auth check uses the cookie-based client (needs the user's session)
    const authSupabase = await createClient();
    const employee = await getCurrentEmployee();

    if (!employee) {
      return { success: false, error: "Not authenticated" };
    }

    if (!canAccessSales(employee)) {
      return { success: false, error: "Insufficient permissions" };
    }

    const requestedEmployeeId = formData.get("employee_id") as string | null;
    const employeeId = requestedEmployeeId || employee.id;

    if (employee.role !== "admin" && employeeId !== employee.id) {
      return { success: false, error: "Cannot upload for another employee" };
    }

    const zipFile = formData.get("file") as File;

    if (!zipFile) {
      return { success: false, error: "No file provided" };
    }

    if (!zipFile.name.endsWith(".zip")) {
      return { success: false, error: "File must be a ZIP archive" };
    }

    // Use admin client for all DB writes — bypasses RLS which historically
    // blocked inserts due to a UUID type mismatch in the policy conditions.
    const supabase = createAdminClient();

    // Replace prior imports for this employee (cascade deletes related data)
    const { error: deleteError } = await supabase
      .from("linkedin_imports")
      .delete()
      .eq("employee_id", employeeId);
    if (deleteError) {
      console.error("[LinkedIn] delete old imports error:", deleteError.message);
    }

    const { data: importRecord, error: importError } = await supabase
      .from("linkedin_imports")
      .insert({
        employee_id: employeeId,
        uploaded_by: employee.id,
        filename: zipFile.name,
        file_size: zipFile.size,
        status: "processing",
      })
      .select()
      .single();

    if (importError || !importRecord) {
      console.error("[LinkedIn] create import record error:", importError?.message);
      return { success: false, error: "Failed to create import record" };
    }

    importRecordId = importRecord.id;
    console.log(`[LinkedIn] Import record created: ${importRecordId}`);

    const arrayBuffer = await zipFile.arrayBuffer();
    const datasets = await extractAndParseZip(arrayBuffer);

    await storeLinkedInData(supabase, importRecord.id, employeeId, datasets);

    const summary = generateSummary(datasets);

    await supabase
      .from("linkedin_imports")
      .update({
        status: "completed",
        completed_at: new Date().toISOString(),
        datasets_detected: datasets.map((d) => d.type),
        summary,
      })
      .eq("id", importRecord.id);

    console.log(`[LinkedIn] Import ${importRecordId} completed. Datasets: ${datasets.map((d) => `${d.type}(${d.rowCount})`).join(", ")}`);

    revalidatePath("/sales/linkedin", "layout");
    revalidatePath("/sales/linkedin/intelligence", "page");

    return { success: true, importId: importRecord.id };
  } catch (error: unknown) {
    console.error("[LinkedIn] processLinkedInExport fatal error:", error);
    const message = error instanceof Error ? error.message : "Unknown error";

    if (importRecordId) {
      const supabase = createAdminClient();
      await supabase
        .from("linkedin_imports")
        .update({ status: "failed", error_message: message })
        .eq("id", importRecordId);
    }

    return { success: false, error: message };
  }
}

// ============================================================================
// Extract and Parse ZIP
// ============================================================================

async function extractAndParseZip(
  arrayBuffer: ArrayBuffer
): Promise<CSVDataset[]> {
  const datasets: CSVDataset[] = [];

  try {
    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(arrayBuffer);

    const files = Object.keys(zip.files);
    console.log(`[LinkedIn ZIP] Total entries: ${files.length}`);

    const csvFiles = files.filter(
      (f) => !zip.files[f].dir && f.toLowerCase().endsWith('.csv')
    );
    console.log(`[LinkedIn ZIP] CSV files found (${csvFiles.length}):`, csvFiles);

    for (const filename of csvFiles) {
      const file = zip.files[filename];

      try {
        const content = await file.async('text');
        const basename = filename.split('/').pop()?.split('\\').pop() || filename;
        const type = detectDatasetType(basename);

        console.log(`[LinkedIn ZIP] Parsing "${basename}" → type: ${type}, bytes: ${content.length}`);

        const data = parseCSV(content);
        console.log(`[LinkedIn ZIP]   rows parsed: ${data.length}${data.length > 0 ? ', first row keys: ' + Object.keys(data[0]).join(', ') : ''}`);

        if (data.length > 0) {
          datasets.push({
            filename,
            type,
            rowCount: data.length,
            columns: Object.keys(data[0] || {}),
            data,
          });
        } else {
          console.warn(`[LinkedIn ZIP]   ⚠ No rows parsed from "${basename}" — skipping`);
        }
      } catch (fileError) {
        console.error(`[LinkedIn ZIP] ❌ Error parsing "${filename}":`, fileError);
      }
    }

    console.log(`[LinkedIn ZIP] Datasets stored: ${datasets.map((d) => `${d.type}(${d.rowCount})`).join(', ') || 'none'}`);
    return datasets;
  } catch (error) {
    console.error('[LinkedIn ZIP] ❌ Fatal ZIP extraction error:', error);
    throw new Error('Failed to extract ZIP file. Please ensure it\'s a valid LinkedIn export.');
  }
}

// ============================================================================
// Store LinkedIn Data
// ============================================================================

async function storeLinkedInData(
  supabase: any,
  importId: string,
  employeeId: string,
  datasets: CSVDataset[]
): Promise<void> {
  for (const dataset of datasets) {
    try {
      switch (dataset.type) {
        case "profile":
          const profileData = parseProfileData(dataset.data);
          if (profileData) {
            const { error } = await supabase.from("linkedin_profiles").insert({
              import_id: importId,
              employee_id: employeeId,
              ...profileData,
            });
            if (error) console.error('[LinkedIn store] profile insert error:', error.message);
            else console.log('[LinkedIn store] profile stored');
          }
          break;

        case "positions":
          const positions = parsePositionsData(dataset.data);
          if (positions.length > 0) {
            const { error } = await supabase.from("linkedin_positions").insert(
              positions.map((p) => ({ import_id: importId, employee_id: employeeId, ...p }))
            );
            if (error) console.error('[LinkedIn store] positions insert error:', error.message);
            else console.log(`[LinkedIn store] ${positions.length} positions stored`);
          }
          break;

        case "skills":
          const skills = parseSkillsData(dataset.data);
          if (skills.length > 0) {
            const { error } = await supabase.from("linkedin_skills").insert(
              skills.map((s) => ({ import_id: importId, employee_id: employeeId, ...s }))
            );
            if (error) console.error('[LinkedIn store] skills insert error:', error.message);
            else console.log(`[LinkedIn store] ${skills.length} skills stored`);
          }
          break;

        case "endorsements":
          const endorsements = parseEndorsementsData(dataset.data);
          if (endorsements.length > 0) {
            const { error } = await supabase.from("linkedin_endorsements").insert(
              endorsements.map((e) => ({ import_id: importId, employee_id: employeeId, ...e }))
            );
            if (error) console.error('[LinkedIn store] endorsements insert error:', error.message);
            else console.log(`[LinkedIn store] ${endorsements.length} endorsements stored`);
          }
          break;

        case "projects":
          const projects = parseProjectsData(dataset.data);
          if (projects.length > 0) {
            const { error } = await supabase.from("linkedin_projects").insert(
              projects.map((p) => ({ import_id: importId, employee_id: employeeId, ...p }))
            );
            if (error) console.error('[LinkedIn store] projects insert error:', error.message);
            else console.log(`[LinkedIn store] ${projects.length} projects stored`);
          }
          break;

        case "education":
          const education = parseEducationData(dataset.data);
          if (education.length > 0) {
            const { error } = await supabase.from("linkedin_education").insert(
              education.map((e) => ({ import_id: importId, employee_id: employeeId, ...e }))
            );
            if (error) console.error('[LinkedIn store] education insert error:', error.message);
            else console.log(`[LinkedIn store] ${education.length} education records stored`);
          }
          break;

        case "certifications":
          const certifications = parseCertificationsData(dataset.data);
          if (certifications.length > 0) {
            const { error } = await supabase.from("linkedin_certifications").insert(
              certifications.map((c) => ({ import_id: importId, employee_id: employeeId, ...c }))
            );
            if (error) console.error('[LinkedIn store] certifications insert error:', error.message);
            else console.log(`[LinkedIn store] ${certifications.length} certifications stored`);
          }
          break;

        case "invitations":
          const invitations = parseInvitationsData(dataset.data);
          if (invitations.length > 0) {
            const { error } = await supabase.from("linkedin_invitations").insert(
              invitations.map((i) => ({ import_id: importId, employee_id: employeeId, ...i }))
            );
            if (error) console.error('[LinkedIn store] invitations insert error:', error.message);
            else console.log(`[LinkedIn store] ${invitations.length} invitations stored`);
          }
          break;

        case "connections":
          const connections = parseConnectionsData(dataset.data);
          if (connections.length > 0) {
            const { error } = await supabase.from("linkedin_connections").insert(
              connections.map((c) => ({ import_id: importId, employee_id: employeeId, ...c }))
            );
            if (error) console.error('[LinkedIn store] connections insert error:', error.message);
            else console.log(`[LinkedIn store] ${connections.length} connections stored`);
          }
          break;

        case "company_follows":
          const companyFollows = parseCompanyFollowsData(dataset.data);
          if (companyFollows.length > 0) {
            const { error } = await supabase.from("linkedin_company_follows").insert(
              companyFollows.map((c) => ({ import_id: importId, employee_id: employeeId, ...c }))
            );
            if (error) console.error('[LinkedIn store] company_follows insert error:', error.message);
            else console.log(`[LinkedIn store] ${companyFollows.length} company follows stored`);
          }
          break;

        case "learning":
          const learning = parseLearningData(dataset.data);
          if (learning.length > 0) {
            const { error } = await supabase.from("linkedin_learning").insert(
              learning.map((l) => ({ import_id: importId, employee_id: employeeId, ...l }))
            );
            if (error) console.error('[LinkedIn store] learning insert error:', error.message);
            else console.log(`[LinkedIn store] ${learning.length} learning records stored`);
          }
          break;

        case "events":
          const events = parseEventsData(dataset.data);
          if (events.length > 0) {
            const { error } = await supabase.from("linkedin_events").insert(
              events.map((e) => ({ import_id: importId, employee_id: employeeId, ...e }))
            );
            if (error) console.error('[LinkedIn store] events insert error:', error.message);
            else console.log(`[LinkedIn store] ${events.length} events stored`);
          }
          break;

        case "job_applications":
          const jobApps = parseJobApplicationsData(dataset.data);
          if (jobApps.length > 0) {
            const { error } = await supabase.from("linkedin_job_applications").insert(
              jobApps.map((j) => ({ import_id: importId, employee_id: employeeId, ...j }))
            );
            if (error) console.error('[LinkedIn store] job_applications insert error:', error.message);
            else console.log(`[LinkedIn store] ${jobApps.length} job applications stored`);
          }
          break;

        case "rich_media":
          const richMedia = parseRichMediaData(dataset.data);
          if (richMedia.length > 0) {
            const { error } = await supabase.from("linkedin_rich_media").insert(
              richMedia.map((r) => ({ import_id: importId, employee_id: employeeId, ...r }))
            );
            if (error) console.error('[LinkedIn store] rich_media insert error:', error.message);
            else console.log(`[LinkedIn store] ${richMedia.length} rich media records stored`);
          }
          break;

        default:
          console.warn(`[LinkedIn store] Unknown dataset type: ${dataset.type} (file: ${dataset.filename})`);
      }
    } catch (error) {
      console.error(`[LinkedIn store] ❌ Error storing ${dataset.type}:`, error);
    }
  }
}

// ============================================================================
// Generate Summary
// ============================================================================

function generateSummary(datasets: CSVDataset[]): LinkedInSummary {
  const summary: LinkedInSummary = {};

  datasets.forEach((dataset) => {
    switch (dataset.type) {
      case "positions":
        summary.total_positions = dataset.rowCount;
        const positions = parsePositionsData(dataset.data);
        summary.years_of_experience = calculateYearsOfExperience(positions);
        const currentPos = positions.find((p) => p.is_current);
        if (currentPos) {
          summary.current_company = currentPos.company_name;
          summary.current_title = currentPos.title;
        }
        break;

      case "skills":
        summary.total_skills = dataset.rowCount;
        break;

      case "endorsements":
        summary.total_endorsements = dataset.rowCount;
        const endorsements = parseEndorsementsData(dataset.data);
        summary.top_skills = getTopSkills(endorsements, 5);
        summary.strongest_expertise = getTopSkills(endorsements, 3);
        break;

      case "projects":
        summary.total_projects = dataset.rowCount;
        break;

      case "certifications":
        summary.total_certifications = dataset.rowCount;
        break;

      case "education":
        summary.total_education = dataset.rowCount;
        break;

      case "invitations":
        summary.total_invitations = dataset.rowCount;
        break;

      case "company_follows":
        summary.total_companies_followed = dataset.rowCount;
        break;

      case "learning":
        summary.total_learning_courses = dataset.rowCount;
        break;

      case "events":
        summary.total_events = dataset.rowCount;
        break;

      case "job_applications":
        summary.total_job_applications = dataset.rowCount;
        break;

      case "rich_media":
        summary.total_rich_media = dataset.rowCount;
        break;
    }
  });

  return summary;
}

// ============================================================================
// Get LinkedIn Analytics Data
// ============================================================================

export async function getLinkedInAnalytics(employeeId: string) {
  // Admin client — user already verified by requireSalesAccess() in the page.
  // RLS on linkedin_* tables has a known UUID mismatch bug; admin bypasses it.
  const supabase = createAdminClient();

  const latestImport = await getLatestLinkedInImport(employeeId);

  if (!latestImport) {
    return null;
  }

  // Fetch all data for this import
  console.log(`[getLinkedInAnalytics] Fetching all data for import ${latestImport.id} (employee: ${employeeId})`);
  const [
    { data: profile, error: profileErr },
    { data: positions, error: posErr },
    { data: skills, error: skillsErr },
    { data: endorsements, error: endErr },
    { data: projects, error: projErr },
    { data: education, error: eduErr },
    { data: certifications, error: certErr },
    { data: invitations, error: invErr },
    { data: connections, error: connErr },
    { data: companyFollows, error: followsErr },
    { data: learning, error: learnErr },
    { data: events, error: eventsErr },
    { data: jobApplications, error: jobErr },
    { data: richMedia, error: richErr },
  ] = await Promise.all([
    supabase
      .from("linkedin_profiles")
      .select("*")
      .eq("import_id", latestImport.id)
      .single(),
    supabase
      .from("linkedin_positions")
      .select("*")
      .eq("import_id", latestImport.id)
      .order("started_on", { ascending: false, nullsFirst: false }),
    supabase
      .from("linkedin_skills")
      .select("*")
      .eq("import_id", latestImport.id),
    supabase
      .from("linkedin_endorsements")
      .select("*")
      .eq("import_id", latestImport.id),
    supabase
      .from("linkedin_projects")
      .select("*")
      .eq("import_id", latestImport.id)
      .order("started_on", { ascending: false, nullsFirst: false }),
    supabase
      .from("linkedin_education")
      .select("*")
      .eq("import_id", latestImport.id)
      .order("started_on", { ascending: false, nullsFirst: false }),
    supabase
      .from("linkedin_certifications")
      .select("*")
      .eq("import_id", latestImport.id)
      .order("started_on", { ascending: false, nullsFirst: false }),
    supabase
      .from("linkedin_invitations")
      .select("*")
      .eq("import_id", latestImport.id)
      // nullsFirst: false = NULLs go LAST, so rows with dates appear first
      // but rows without dates are still included in the result set
      .order("invitation_date", { ascending: false, nullsFirst: false }),
    // linkedin_connections may not exist in all DB versions — handled below
    supabase
      .from("linkedin_connections")
      .select("*")
      .eq("import_id", latestImport.id)
      .order("connected_on", { ascending: false, nullsFirst: false }),
    supabase
      .from("linkedin_company_follows")
      .select("*")
      .eq("import_id", latestImport.id),
    supabase
      .from("linkedin_learning")
      .select("*")
      .eq("import_id", latestImport.id)
      .order("completion_date", { ascending: false, nullsFirst: false }),
    supabase
      .from("linkedin_events")
      .select("*")
      .eq("import_id", latestImport.id)
      .order("event_date", { ascending: false, nullsFirst: false }),
    supabase
      .from("linkedin_job_applications")
      .select("*")
      .eq("import_id", latestImport.id)
      .order("application_date", { ascending: false, nullsFirst: false }),
    supabase
      .from("linkedin_rich_media")
      .select("*")
      .eq("import_id", latestImport.id),
  ]);

  // Log any DB fetch errors — connections table missing is non-fatal (migration 020 may not have run)
  const fetchErrors: string[] = [];
  if (profileErr && profileErr.code !== 'PGRST116') fetchErrors.push(`profile: ${profileErr.message}`);
  if (posErr) fetchErrors.push(`positions: ${posErr.message}`);
  if (skillsErr) fetchErrors.push(`skills: ${skillsErr.message}`);
  if (endErr) fetchErrors.push(`endorsements: ${endErr.message}`);
  if (projErr) fetchErrors.push(`projects: ${projErr.message}`);
  if (eduErr) fetchErrors.push(`education: ${eduErr.message}`);
  if (certErr) fetchErrors.push(`certifications: ${certErr.message}`);
  if (invErr) fetchErrors.push(`invitations: ${invErr.message}`);
  // connections table missing = table doesn't exist yet (migration 020 not applied) — non-fatal
  if (connErr && !connErr.message?.includes('schema cache') && !connErr.message?.includes('does not exist')) {
    fetchErrors.push(`connections: ${connErr.message}`);
  } else if (connErr) {
    console.warn('[getLinkedInAnalytics] linkedin_connections table missing — run migration 020. Continuing without connections data.');
  }
  if (followsErr) fetchErrors.push(`company_follows: ${followsErr.message}`);
  if (learnErr) fetchErrors.push(`learning: ${learnErr.message}`);
  if (eventsErr) fetchErrors.push(`events: ${eventsErr.message}`);
  if (jobErr) fetchErrors.push(`job_applications: ${jobErr.message}`);
  if (richErr) fetchErrors.push(`rich_media: ${richErr.message}`);
  if (fetchErrors.length > 0) {
    console.error(`[getLinkedInAnalytics] DB fetch errors: ${fetchErrors.join('; ')}`);
  }

  const invCount = (invitations ?? []).length;
  const connCount = (connections ?? []).length;
  const invWithDates = (invitations ?? []).filter((i: any) => i.invitation_date).length;
  const connWithDates = (connections ?? []).filter((c: any) => c.connected_on).length;
  console.log(`[getLinkedInAnalytics] Results: invitations=${invCount} (${invWithDates} with dates), connections=${connCount} (${connWithDates} with dates), positions=${(positions ?? []).length}, skills=${(skills ?? []).length}, endorsements=${(endorsements ?? []).length}`);


  const analyticsData = {
    import: latestImport,
    profile,
    positions: positions || [],
    skills: skills || [],
    endorsements: endorsements || [],
    projects: projects || [],
    education: education || [],
    certifications: certifications || [],
    invitations: invitations || [],
    connections: connections || [],
    companyFollows: companyFollows || [],
    learning: learning || [],
    events: events || [],
    jobApplications: jobApplications || [],
    richMedia: richMedia || [],
  };

  const recommendations = generateRecommendations({
    summary: latestImport.summary || {},
    positions: analyticsData.positions,
    skills: analyticsData.skills,
    endorsements: analyticsData.endorsements,
    projects: analyticsData.projects,
    education: analyticsData.education,
    certifications: analyticsData.certifications,
    learning: analyticsData.learning,
    jobApplications: analyticsData.jobApplications,
  });

  return { ...analyticsData, recommendations };
}
