import { Logo } from "@/components/logo";
import { useCurrentUser } from "@/lib/session";
import { cn } from "@/lib/utils";

export function PrintHeader({ className }: { className?: string }) {
  const { data: user } = useCurrentUser();
  const org = user?.organization;
  return (
    <header
      className={cn(
        "print-header mb-5 flex items-center gap-4 border-b-2 border-print-ink pb-3",
        className,
      )}
    >
      <Logo
        className="h-16 w-16 border border-print-ink"
        initialsClassName="text-sm"
        name={org?.name ?? null}
        logoPath={org?.logo_url ?? null}
      />
      <div className="text-print-ink">
        <div className="text-lg font-bold uppercase">{org?.name ?? ""}</div>
        {org?.address ? <div className="mt-1 text-xs font-medium">{org.address}</div> : null}
        {org?.phone ? <div className="text-xs">Tél. : {org.phone}</div> : null}
      </div>
    </header>
  );
}
