import { getLinkedInOutreachData } from "@/actions/linkedin-outreach";
import { OutreachControlRoom } from "@/components/linkedin/outreach-control-room";
import { ThemeSwitcher } from "@/components/layout/theme-switcher";

// Public preview page - no auth required
export default async function OutreachPreviewPage() {
  const outreachData = await getLinkedInOutreachData(undefined, "quarterly");

  return (
    <div className="w-full min-h-screen bg-background text-foreground">
      <div className="fixed top-4 right-4 z-50">
        <ThemeSwitcher />
      </div>
      <OutreachControlRoom
        initialData={outreachData}
        employeeId={undefined}
      />
    </div>
  );
}
