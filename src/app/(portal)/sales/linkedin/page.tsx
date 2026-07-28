import { requireSalesAccess } from "@/lib/auth";
import { getLinkedInOutreachData } from "@/actions/linkedin-outreach";
import { OutreachControlRoom } from "@/components/linkedin/outreach-control-room";
import { LinkedInSubnav } from "@/components/linkedin/linkedin-subnav";

export default async function LinkedInAnalyticsPage() {
  const employee = await requireSalesAccess();
  const outreachData = await getLinkedInOutreachData(undefined, "quarterly");

  return (
    <div className="w-full min-h-screen bg-background text-foreground">
      <LinkedInSubnav />
      <OutreachControlRoom
        initialData={outreachData}
        employeeId={employee.id}
      />
    </div>
  );
}
