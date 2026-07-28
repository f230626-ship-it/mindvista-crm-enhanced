"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import {
  aggregateConnections,
  aggregateDailyLogs,
  aggregateInvitations,
  computeKpis,
  computeReportingWindow,
  mergePeriodMetrics,
  type Granularity,
} from "@/lib/linkedin/outreach-metrics";

export interface OutreachProfile {
  id: string;
  name: string;
  isPartialData: boolean;
  employeeId?: string;
}

export interface PeriodMetric {
  period: string;
  invitesSent: number;
  connectionsMade: number;
  acceptanceRate: number;
  messagesSent: number;
  initialMessages: number;
  followUpsSent: number;
  repliesReceived: number;
  replyRate: number;
}

export interface OutreachDashboardData {
  reportingWindow: {
    startDate: string;
    endDate: string;
  };
  profiles: OutreachProfile[];
  selectedProfileId: string;
  granularity: Granularity;
  kpis: {
    invitesSent: number;
    connectionsMade: number;
    acceptanceRate: number;
    messagesSent: number;
    followUpsSent: number;
    repliesReceived: number;
    replyRate: number;
  };
  chartData: PeriodMetric[];
  hasData: boolean;
}

function emptyDashboard(granularity: Granularity = "quarterly"): OutreachDashboardData {
  const today = new Date().toISOString().slice(0, 10);
  const yearStart = `${new Date().getFullYear()}-01-01`;

  return {
    reportingWindow: { startDate: yearStart, endDate: today },
    profiles: [],
    selectedProfileId: "",
    granularity,
    kpis: {
      invitesSent: 0,
      connectionsMade: 0,
      acceptanceRate: 0,
      messagesSent: 0,
      followUpsSent: 0,
      repliesReceived: 0,
      replyRate: 0,
    },
    chartData: [],
    hasData: false,
  };
}

export async function getLinkedInOutreachData(
  selectedProfileId?: string,
  granularity: Granularity = "quarterly"
): Promise<OutreachDashboardData> {
  const supabase = createAdminClient();

  const { data: dbProfiles, error: profilesError } = await supabase
    .from("sales_profiles")
    .select("id, name, employee_id")
    .eq("is_active", true)
    .order("name");

  if (profilesError) {
    console.error("Error fetching sales profiles:", profilesError);
    return emptyDashboard(granularity);
  }

  if (!dbProfiles || dbProfiles.length === 0) {
    return emptyDashboard(granularity);
  }

  const profilesWithFlags: OutreachProfile[] = await Promise.all(
    dbProfiles.map(async (profile) => {
      const [logsRes, importRes] = await Promise.all([
        supabase
          .from("sales_daily_logs")
          .select("id")
          .eq("profile_id", profile.id)
          .limit(1),
        supabase
          .from("linkedin_imports")
          .select("id")
          .eq("employee_id", profile.employee_id)
          .eq("status", "completed")
          .limit(1),
      ]);

      const hasLogs = (logsRes.data?.length ?? 0) > 0;
      const hasImport = (importRes.data?.length ?? 0) > 0;

      return {
        id: profile.id,
        name: profile.name,
        employeeId: profile.employee_id,
        isPartialData: !hasLogs || !hasImport,
      };
    })
  );

  const currentProfile =
    profilesWithFlags.find((p) => p.id === selectedProfileId) ||
    profilesWithFlags[0];

  if (!currentProfile) {
    return emptyDashboard(granularity);
  }

  const employeeId = currentProfile.employeeId!;

  const [logsRes, invitationsRes, connectionsRes] = await Promise.all([
    supabase
      .from("sales_daily_logs")
      .select(
        "log_date, connections_sent, connections_accepted, messages_sent, follow_ups_done, replies_received"
      )
      .eq("profile_id", currentProfile.id)
      .order("log_date"),
    supabase
      .from("linkedin_invitations")
      .select("direction, invitation_date")
      .eq("employee_id", employeeId),
    supabase
      .from("linkedin_connections")
      .select("connected_on")
      .eq("employee_id", employeeId),
  ]);

  const logs = logsRes.data || [];
  const invitations = invitationsRes.data || [];
  const connections = connectionsRes.data || [];

  console.log(`[getLinkedInOutreachData] profile=${currentProfile.name} (${employeeId}): logs=${logs.length}, invitations=${invitations.length} (${invitations.filter(i => i.invitation_date).length} with dates), connections=${connections.length} (${connections.filter(c => c.connected_on).length} with dates)`);

  const logMetrics = aggregateDailyLogs(logs, granularity);

  // LinkedIn CSV data fills gaps when daily logs lack invite/connection counts
  const hasLogInvites = logMetrics.some((m) => m.invitesSent > 0);
  const hasLogConnections = logMetrics.some((m) => m.connectionsMade > 0);

  const inviteMetrics = hasLogInvites
    ? []
    : aggregateInvitations(invitations, granularity);
  const connectionMetrics = hasLogConnections
    ? []
    : aggregateConnections(connections, granularity);

  const chartData = mergePeriodMetrics(logMetrics, inviteMetrics, connectionMetrics);
  const kpis = computeKpis(chartData);
  const reportingWindow = computeReportingWindow(logs, invitations, connections);
  const hasData =
    logs.length > 0 || invitations.length > 0 || connections.length > 0;

  console.log(`[getLinkedInOutreachData] chartData=${chartData.length} periods, hasData=${hasData}, hasLogInvites=${hasLogInvites}, hasLogConnections=${hasLogConnections}, inviteMetrics=${inviteMetrics.length} periods, connectionMetrics=${connectionMetrics.length} periods`);
  console.log(`[getLinkedInOutreachData] KPIs: invitesSent=${kpis.invitesSent}, connectionsMade=${kpis.connectionsMade}, acceptanceRate=${kpis.acceptanceRate}%`);


  return {
    reportingWindow,
    profiles: profilesWithFlags,
    selectedProfileId: currentProfile.id,
    granularity,
    kpis,
    chartData,
    hasData,
  };
}
