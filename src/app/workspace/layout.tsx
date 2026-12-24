import { WorkspaceShell } from "@/components/workspace-shell";
import { currentUser } from "@/lib/supabase/server";
import { demoContext } from "@/lib/demo/session";
export default async function Layout({children}:{children:React.ReactNode}) { const {profile}=await currentUser(); const demo=await demoContext(); return <WorkspaceShell displayName={profile?.display_name??(demo?"Local demo owner":"Guest")} role={profile?.role??(demo?"demo owner":"Sign in")}>{children}</WorkspaceShell>; }
