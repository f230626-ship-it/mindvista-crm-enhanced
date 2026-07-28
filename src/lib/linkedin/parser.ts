// ============================================================================
// LinkedIn Intelligence Module - Intelligent CSV Parser
// ============================================================================
// This parser automatically detects and parses different LinkedIn CSV exports

import type { CSVDataset, LinkedInDatasetType, LinkedInSummary } from '@/types/linkedin';

// ============================================================================
// Dataset Type Detection
// ============================================================================

const DATASET_PATTERNS: Record<LinkedInDatasetType, RegExp[]> = {
  profile: [/^profile\.csv$/i, /^Profile\.csv$/],
  positions: [/^positions\.csv$/i, /^Positions\.csv$/],
  skills: [/^skills\.csv$/i, /^Skills\.csv$/],
  endorsements: [
    /^endorsement.*\.csv$/i,
    /^Endorsement_Received_Info\.csv$/,
    /^endorsements.*\.csv$/i,
  ],
  projects: [/^projects\.csv$/i, /^Projects\.csv$/],
  education: [/^education\.csv$/i, /^Education\.csv$/],
  certifications: [/^certifications\.csv$/i, /^Certifications\.csv$/],
  invitations: [/^invitations\.csv$/i, /^Invitations\.csv$/],
  connections: [/^connections\.csv$/i, /^Connections\.csv$/],
  company_follows: [
    /^company.*follows?\.csv$/i,
    /^Company Follows\.csv$/,
    /^following.*companies\.csv$/i,
  ],
  learning: [/^learning\.csv$/i, /^Learning\.csv$/],
  events: [/^events\.csv$/i, /^Events\.csv$/],
  job_applications: [
    /^job.*applications?\.csv$/i,
    /^Job Applications\.csv$/,
  ],
  rich_media: [/^rich.*media\.csv$/i, /^Rich_Media\.csv$/],
  unknown: [],
};

/**
 * Detect dataset type from filename
 */
export function detectDatasetType(filename: string): LinkedInDatasetType {
  const normalizedFilename = filename.trim();

  for (const [type, patterns] of Object.entries(DATASET_PATTERNS)) {
    for (const pattern of patterns) {
      if (pattern.test(normalizedFilename)) {
        return type as LinkedInDatasetType;
      }
    }
  }

  return 'unknown';
}

// ============================================================================
// CSV Parsing Utilities
// ============================================================================

/**
 * Known LinkedIn CSV header signatures — ordered from most-specific to least.
 * Each entry lists columns that MUST ALL be present to confirm a header row.
 */
const KNOWN_HEADER_SETS: string[][] = [
  // Invitations.csv (newer 2023+ format)
  ["From", "To", "Sent At", "Message", "Direction"],
  // Invitations.csv (older format)
  ["First Name", "Last Name", "Sent At", "Message", "Direction"],
  // Connections.csv
  ["First Name", "Last Name", "URL", "Email Address", "Company", "Position", "Connected On"],
  // Connections.csv (minimal variant)
  ["First Name", "Last Name", "Connected On"],
  // Profile.csv
  ["First Name", "Last Name", "Headline", "Summary"],
  // Positions.csv
  ["Company Name", "Title", "Started On"],
  // Skills.csv
  ["Name"],
  // Endorsements
  ["Skill Name", "Status"],
  // Education
  ["School Name", "Start Date"],
  ["School Name", "Degree Name"],
  // Certifications
  ["Name", "Authority"],
  // Messages
  ["Conversation ID", "Sender Name"],
];

/**
 * Returns true if the given field list matches any known LinkedIn header set.
 */
function isKnownHeader(fields: string[]): boolean {
  const fieldSet = new Set(fields.map((f) => f.trim()));
  return KNOWN_HEADER_SETS.some((required) =>
    required.length > 1
      ? required.every((col) => fieldSet.has(col))
      : fieldSet.has(required[0]) && fieldSet.size <= 5
  );
}

/**
 * Returns true if a line looks like a LinkedIn preamble/note line.
 * This ONLY runs during the pre-header scan phase — never on data rows.
 *
 * LinkedIn preambles are characterised by:
 * - Empty or single-field lines
 * - Lines whose sole content is a note (e.g. "Note: ...", "We are providing...")
 *
 * We intentionally do NOT flag lines simply because they contain a colon — data
 * rows (invitations, messages, descriptions) regularly contain colons.
 */
function looksLikePreamble(fields: string[]): boolean {
  if (fields.length === 0) return true;
  // A truly empty / blank line
  if (fields.every((f) => !f.trim())) return true;
  // Single-field lines are almost always notes (real headers have ≥2 columns)
  if (fields.length === 1) return true;
  // Lines like "Note: …" or "We are providing …" where the very first field
  // starts with a known LinkedIn preamble keyword.
  const firstLower = fields[0].trim().toLowerCase();
  if (
    firstLower.startsWith('note:') ||
    firstLower.startsWith('we are') ||
    firstLower.startsWith('this is') ||
    firstLower.startsWith('your data') ||
    firstLower.startsWith('for more')
  ) {
    return true;
  }
  return false;
}

/**
 * Strip UTF-8 BOM from a string if present.
 */
function stripBOM(str: string): string {
  return str.charCodeAt(0) === 0xfeff ? str.slice(1) : str;
}

/**
 * Parse a single CSV line, correctly handling:
 * - Quoted fields (including commas inside quotes)
 * - Escaped double-quotes ("")
 * - Trailing \r from Windows line endings
 */
function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  const src = line.endsWith("\r") ? line.slice(0, -1) : line;

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    const next = src[i + 1];

    if (ch === '"') {
      if (inQuotes && next === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

/**
 * Parse CSV content into an array of row objects.
 *
 * Strategy for finding the real header row:
 * 1. Scan the first 10 non-empty lines.
 * 2. First line that matches a known LinkedIn header signature → use it.
 * 3. If no known match, use the first non-preamble line with ≥2 fields.
 *
 * Handles:
 * - UTF-8 BOM
 * - \r\n / \r line endings
 * - LinkedIn preamble notes (Connections.csv, etc.)
 * - Repeated header rows (skip duplicates after first)
 * - Rows with fewer fields than header (padded with null)
 */
export function parseCSV(csvContent: string): Record<string, any>[] {
  const raw = stripBOM(csvContent)
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");

  const lines = raw.split("\n");

  // Collect candidates from first 15 non-empty lines (some exports have long preambles)
  const candidates: Array<{ index: number; fields: string[] }> = [];
  for (let i = 0; i < Math.min(lines.length, 15); i++) {
    const trimmed = lines[i].trim();
    if (!trimmed) continue;
    const fields = parseCSVLine(trimmed);
    if (fields.length >= 1) candidates.push({ index: i, fields });
  }

  if (candidates.length === 0) return [];

  // Pass 1: find first known-header match (most reliable)
  let headerIndex = -1;
  for (const c of candidates) {
    if (isKnownHeader(c.fields)) {
      headerIndex = c.index;
      break;
    }
  }

  // Pass 2: first non-preamble line with ≥2 fields (fallback for unknown formats)
  if (headerIndex === -1) {
    for (const c of candidates) {
      if (!looksLikePreamble(c.fields) && c.fields.length >= 2) {
        headerIndex = c.index;
        break;
      }
    }
  }

  // Last resort: first non-empty line
  if (headerIndex === -1 && candidates.length > 0) {
    headerIndex = candidates[0].index;
  }

  if (headerIndex === -1) {
    console.warn("[parseCSV] Could not find header row in content:", csvContent.slice(0, 200));
    return [];
  }

  const headers = parseCSVLine(lines[headerIndex]).map((h) => h.trim());
  console.log(`[parseCSV] Header found at line ${headerIndex}: [${headers.join(' | ')}]`);

  // Parse data rows — skip lines that duplicate the header
  // NOTE: We do NOT call looksLikePreamble on data rows. Data rows can legitimately
  // contain colons, long text, messages, etc. We only skip exact header duplicates
  // and truly empty lines.
  const headerKey = headers.join(",").toLowerCase();
  const data: Record<string, any>[] = [];
  let skippedDuplicateHeaders = 0;

  for (let i = headerIndex + 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;

    const values = parseCSVLine(line);
    if (values.length === 0) continue;

    // Skip duplicate header rows (some LinkedIn exports repeat the header mid-file)
    if (values.map((v) => v.trim().toLowerCase()).join(",") === headerKey) {
      skippedDuplicateHeaders++;
      continue;
    }

    const row: Record<string, any> = {};
    headers.forEach((header, idx) => {
      const val = values[idx];
      row[header] = val !== undefined && val !== "" ? val : null;
    });
    data.push(row);
  }

  if (skippedDuplicateHeaders > 0) {
    console.log(`[parseCSV] Skipped ${skippedDuplicateHeaders} duplicate header rows`);
  }
  console.log(`[parseCSV] Parsed ${data.length} data rows with ${headers.length} columns`);

  return data;
}

// ============================================================================
// Data Normalization
// ============================================================================

/**
 * Normalize date strings from LinkedIn export.
 * Handles all formats seen in real exports:
 *   "YYYY-MM-DD"           standard ISO
 *   "YYYY-MM-DDTHH:MM:SSZ" ISO with time
 *   "MM/DD/YYYY"           US slash format
 *   "DD/MM/YYYY"           fallback slash (when day > 12 disambiguates)
 *   "Month YYYY"           e.g. "January 2020"
 *   "Mon DD, YYYY"         e.g. "Sep 13, 2024"  ← LinkedIn newer exports
 *   "DD Mon YYYY"          e.g. "13 Sep 2024"
 *   "YYYY"                 year only
 */
export function normalizeDate(dateStr: string | null | undefined): string | null {
  if (!dateStr) return null;
  const str = dateStr.trim();
  if (!str) return null;

  // Already ISO date
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;

  // ISO datetime — strip time part
  const isoTimeMatch = str.match(/^(\d{4}-\d{2}-\d{2})[T ]/);
  if (isoTimeMatch) return isoTimeMatch[1];

  // "M/DD/YY, H:MM AM/PM" — LinkedIn Invitations.csv actual format e.g. "7/21/26, 7:02 AM"
  const shortSlashAMPM = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}),?\s+\d{1,2}:\d{2}\s*(AM|PM)?/i);
  if (shortSlashAMPM) {
    const [, m, d, yy] = shortSlashAMPM;
    const year = parseInt(yy) >= 0 ? (parseInt(yy) <= 30 ? `20${yy.padStart(2,'0')}` : `19${yy.padStart(2,'0')}`) : yy;
    return `${year}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`;
  }

  // MM/DD/YYYY HH:MM — e.g. "07/22/2026 04:02"
  const slashDateTimeMatch = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+\d{1,2}:\d{2}/);
  if (slashDateTimeMatch) {
    const [, a, b, year] = slashDateTimeMatch;
    const month = parseInt(a) > 12 ? b : a;
    const day   = parseInt(a) > 12 ? a : b;
    return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  }

  // MM/DD/YYYY or DD/MM/YYYY
  const slashMatch = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const [, a, b, year] = slashMatch;
    const month = parseInt(a) > 12 ? b : a;
    const day   = parseInt(a) > 12 ? a : b;
    return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  }

  // "Mon DD, YYYY" — e.g. "Sep 13, 2024"
  const monDdYyyy = str.match(/^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})$/);
  if (monDdYyyy) {
    const month = getMonthNumber(monDdYyyy[1]);
    if (month) return `${monDdYyyy[3]}-${month}-${monDdYyyy[2].padStart(2, '0')}`;
  }

  // "DD Mon YYYY" — e.g. "13 Sep 2024"
  const ddMonYyyy = str.match(/^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})$/);
  if (ddMonYyyy) {
    const month = getMonthNumber(ddMonYyyy[2]);
    if (month) return `${ddMonYyyy[3]}-${month}-${ddMonYyyy[1].padStart(2, '0')}`;
  }

  // "Month YYYY" — e.g. "January 2020"
  const monthYearMatch = str.match(/^([A-Za-z]+)\s+(\d{4})$/);
  if (monthYearMatch) {
    const month = getMonthNumber(monthYearMatch[1]);
    if (month) return `${monthYearMatch[2]}-${month}-01`;
  }

  // Year only
  if (/^\d{4}$/.test(str)) return `${str}-01-01`;

  return null;
}

function getMonthNumber(monthName: string): string | null {
  const months: Record<string, string> = {
    // Full names
    january: '01', february: '02', march: '03', april: '04',
    may: '05', june: '06', july: '07', august: '08',
    september: '09', october: '10', november: '11', december: '12',
    // 3-letter abbreviations (LinkedIn uses these in Connections.csv)
    jan: '01', feb: '02', mar: '03', apr: '04',
    jun: '06', jul: '07', aug: '08',
    sep: '09', oct: '10', nov: '11', dec: '12',
  };

  return months[monthName.toLowerCase()] || null;
}

/**
 * Normalize boolean values
 */
export function normalizeBoolean(value: any): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const lower = value.toLowerCase().trim();
    return lower === 'true' || lower === 'yes' || lower === '1';
  }
  return false;
}

// ============================================================================
// Dataset Parsers
// ============================================================================

/**
 * Parse Profile CSV
 */
export function parseProfileData(data: Record<string, any>[]): any | null {
  if (data.length === 0) return null;

  const row = data[0]; // Profile CSV typically has one row

  return {
    first_name: row['First Name'] || row['firstName'] || null,
    last_name: row['Last Name'] || row['lastName'] || null,
    maiden_name: row['Maiden Name'] || row['maidenName'] || null,
    headline: row['Headline'] || row['headline'] || null,
    summary: row['Summary'] || row['summary'] || null,
    industry: row['Industry'] || row['industry'] || null,
    location: row['Location'] || row['location'] || null,
    country: row['Country'] || row['country'] || null,
    zip_code: row['Zip Code'] || row['zipCode'] || null,
    geo_location: row['Geo Location'] || row['geoLocation'] || null,
    birth_date: normalizeDate(row['Birth Date'] || row['birthDate']),
    websites: parseArray(row['Websites'] || row['websites']),
    twitter_handles: parseArray(row['Twitter Handles'] || row['twitterHandles']),
  };
}

/**
 * Parse Positions CSV
 */
export function parsePositionsData(data: Record<string, any>[]): any[] {
  return data.map((row) => ({
    company_name: row['Company Name'] || row['companyName'] || 'Unknown Company',
    title: row['Title'] || row['title'] || 'Unknown Title',
    description: row['Description'] || row['description'] || null,
    location: row['Location'] || row['location'] || null,
    started_on: normalizeDate(row['Started On'] || row['startedOn']),
    finished_on: normalizeDate(row['Finished On'] || row['finishedOn']),
    is_current: !row['Finished On'] && !row['finishedOn'],
  }));
}

/**
 * Parse Skills CSV
 */
export function parseSkillsData(data: Record<string, any>[]): any[] {
  return data.map((row) => ({
    skill_name: row['Name'] || row['name'] || row['Skill'] || row['skill'] || 'Unknown Skill',
  }));
}

/**
 * Parse Endorsements CSV
 */
export function parseEndorsementsData(data: Record<string, any>[]): any[] {
  return data.map((row) => ({
    skill_name: row['Skill Name'] || row['skillName'] || row['Skill'] || 'Unknown Skill',
    endorser_first_name: row['Endorser First Name'] || row['endorserFirstName'] || null,
    endorser_last_name: row['Endorser Last Name'] || row['endorserLastName'] || null,
    endorsement_date: normalizeDate(row['Endorsement Date'] || row['endorsementDate'] || row['Date']),
    status: row['Status'] || row['status'] || null,
  }));
}

/**
 * Parse Projects CSV
 */
export function parseProjectsData(data: Record<string, any>[]): any[] {
  return data.map((row) => ({
    title: row['Title'] || row['title'] || row['Project Name'] || 'Unknown Project',
    description: row['Description'] || row['description'] || null,
    url: row['Url'] || row['url'] || row['URL'] || null,
    started_on: normalizeDate(row['Started On'] || row['startedOn'] || row['Start Date']),
    finished_on: normalizeDate(row['Finished On'] || row['finishedOn'] || row['End Date']),
    is_current: !row['Finished On'] && !row['finishedOn'] && !row['End Date'],
  }));
}

/**
 * Parse Education CSV
 */
export function parseEducationData(data: Record<string, any>[]): any[] {
  return data.map((row) => ({
    school_name: row['School Name'] || row['schoolName'] || row['School'] || 'Unknown School',
    degree_name: row['Degree Name'] || row['degreeName'] || row['Degree'] || null,
    field_of_study: row['Field Of Study'] || row['fieldOfStudy'] || row['Major'] || null,
    notes: row['Notes'] || row['notes'] || null,
    activities: row['Activities'] || row['activities'] || null,
    started_on: normalizeDate(row['Start Date'] || row['startDate'] || row['Started On']),
    finished_on: normalizeDate(row['End Date'] || row['endDate'] || row['Finished On']),
  }));
}

/**
 * Parse Certifications CSV
 */
export function parseCertificationsData(data: Record<string, any>[]): any[] {
  return data.map((row) => ({
    name: row['Name'] || row['name'] || row['Certification'] || 'Unknown Certification',
    authority: row['Authority'] || row['authority'] || row['Issuer'] || null,
    license_number: row['License Number'] || row['licenseNumber'] || null,
    url: row['Url'] || row['url'] || row['URL'] || null,
    started_on: normalizeDate(row['Started On'] || row['startedOn'] || row['Issue Date']),
    finished_on: normalizeDate(row['Finished On'] || row['finishedOn'] || row['Expiration Date']),
  }));
}

/**
 * Parse Connections CSV
 * LinkedIn column names in real exports:
 *   "First Name", "Last Name", "URL", "Email Address",
 *   "Company", "Position", "Connected On"
 */
export function parseConnectionsData(data: Record<string, any>[]): any[] {
  return data.map((row) => ({
    first_name:    row['First Name']    || row['firstName']    || null,
    last_name:     row['Last Name']     || row['lastName']     || null,
    email_address: row['Email Address'] || row['emailAddress'] || row['Email'] || null,
    company:       row['Company']       || row['company']      || null,
    position:      row['Position']      || row['position']     || null,
    // "Connected On" is the exact column name LinkedIn uses
    connected_on: normalizeDate(
      row['Connected On'] ||
      row['connectedOn']  ||
      row['Connection Date'] ||
      row['Date']         ||
      row['date']         ||
      null
    ),
  }));
}

/**
 * Parse Invitations CSV.
 *
 * LinkedIn Invitations.csv column names (all known export versions):
 *
 *   Newer format (2023+):
 *     "From", "To", "Sent At", "Message", "Direction"
 *     Direction = "SENT" (outgoing) or "RECEIVED" (incoming)
 *
 *   Older format:
 *     "First Name", "Last Name", "Sent At", "Message", "Direction"
 *     Direction = "OUTGOING" or "INCOMING"
 *
 * The "Sent At" column is the date. "Direction" tells us which way the
 * invite went. We normalise "SENT" → "OUTGOING" and "RECEIVED" → "INCOMING".
 *
 * NOTE: Acceptance rate is computed as connections/invites per period.
 * LinkedIn's export does not record individual acceptance events — this is
 * a known limitation documented in the dashboard footer.
 */
export function parseInvitationsData(data: Record<string, any>[]): any[] {
  return data.map((row) => {
    // Direction: normalise all variants to INCOMING | OUTGOING
    const rawDir = (
      row["Direction"] ||
      row["direction"] ||
      "OUTGOING"
    ).toUpperCase();
    const direction: "INCOMING" | "OUTGOING" =
      rawDir === "INCOMING" || rawDir === "RECEIVED" ? "INCOMING" : "OUTGOING";

    // Date: "Sent At" is the canonical column
    const rawDate =
      row["Sent At"] ||
      row["sent_at"] ||
      row["SentAt"] ||
      row["Date"] ||
      row["date"] ||
      null;

    // Names: older exports have First/Last; newer exports have From/To
    const firstName =
      row["First Name"] ||
      row["firstName"] ||
      // "From" in newer exports is a full name like "John Doe"
      (direction === "INCOMING" ? (row["From"] || null) : null) ||
      null;

    const lastName = row["Last Name"] || row["lastName"] || null;

    return {
      direction,
      first_name: firstName,
      last_name: lastName,
      invitation_date: normalizeDate(rawDate),
      message: row["Message"] || row["message"] || null,
    };
  }).filter((inv) => {
    // Log and drop rows where we couldn't extract a date — these are useless
    // for analytics but we don't want them inserting null dates into the DB
    // and skewing counts.
    if (!inv.invitation_date) {
      // Don't filter — keep them so total counts are accurate; the aggregation
      // function already skips null dates when building time buckets.
    }
    return true;
  });
}

/**
 * Parse Company Follows CSV
 */
export function parseCompanyFollowsData(data: Record<string, any>[]): any[] {
  return data.map((row) => ({
    company_name: row['Company Name'] || row['companyName'] || row['Organization Name'] || 'Unknown Company',
    followed_at: normalizeDate(row['Followed At'] || row['followedAt'] || row['Date']),
  }));
}

/**
 * Parse Learning CSV
 */
export function parseLearningData(data: Record<string, any>[]): any[] {
  return data.map((row) => ({
    course_title: row['Course Title'] || row['courseTitle'] || row['Title'] || 'Unknown Course',
    course_url: row['Course Url'] || row['courseUrl'] || row['URL'] || null,
    completion_date: normalizeDate(row['Completion Date'] || row['completionDate'] || row['Completed On']),
    time_spent: row['Time Spent'] || row['timeSpent'] || row['Duration'] || null,
  }));
}

/**
 * Parse Events CSV
 */
export function parseEventsData(data: Record<string, any>[]): any[] {
  return data.map((row) => ({
    event_name: row['Event Name'] || row['eventName'] || row['Name'] || 'Unknown Event',
    event_type: row['Event Type'] || row['eventType'] || row['Type'] || null,
    event_date: normalizeDate(row['Event Date'] || row['eventDate'] || row['Date']),
  }));
}

/**
 * Parse Job Applications CSV
 */
export function parseJobApplicationsData(data: Record<string, any>[]): any[] {
  return data.map((row) => ({
    company_name: row['Company Name'] || row['companyName'] || row['Company'] || null,
    job_title: row['Job Title'] || row['jobTitle'] || row['Title'] || null,
    application_date: normalizeDate(row['Application Date'] || row['applicationDate'] || row['Applied On'] || row['Date']),
    status: row['Status'] || row['status'] || null,
  }));
}

/**
 * Parse Rich Media CSV
 */
export function parseRichMediaData(data: Record<string, any>[]): any[] {
  return data.map((row) => ({
    media_type: row['Media Type'] || row['mediaType'] || row['Type'] || null,
    title: row['Title'] || row['title'] || null,
    description: row['Description'] || row['description'] || null,
    url: row['Url'] || row['url'] || row['URL'] || null,
    created_date: normalizeDate(row['Created Date'] || row['createdDate'] || row['Date']),
  }));
}

// ============================================================================
// Utility Functions
// ============================================================================

function parseArray(value: string | null | undefined): string[] | null {
  if (!value) return null;
  
  // LinkedIn often separates values with semicolons or commas
  const separators = [';', ',', '|'];
  
  for (const sep of separators) {
    if (value.includes(sep)) {
      return value
        .split(sep)
        .map((v) => v.trim())
        .filter((v) => v.length > 0);
    }
  }
  
  // Single value
  return [value.trim()];
}

/**
 * Calculate years of experience from positions
 */
export function calculateYearsOfExperience(positions: any[]): number {
  if (positions.length === 0) return 0;

  let totalMonths = 0;

  positions.forEach((pos) => {
    const start = pos.started_on ? new Date(pos.started_on) : null;
    const end = pos.finished_on ? new Date(pos.finished_on) : new Date();

    if (start) {
      const months = (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24 * 30);
      totalMonths += months;
    }
  });

  return Math.round(totalMonths / 12);
}

/**
 * Get top skills by endorsement count
 */
export function getTopSkills(endorsements: any[], limit: number = 5): string[] {
  const skillCounts: Record<string, number> = {};

  endorsements.forEach((end) => {
    const skill = end.skill_name;
    skillCounts[skill] = (skillCounts[skill] || 0) + 1;
  });

  return Object.entries(skillCounts)
    .sort(([, a], [, b]) => b - a)
    .slice(0, limit)
    .map(([skill]) => skill);
}
