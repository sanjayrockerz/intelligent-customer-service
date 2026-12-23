import { TicketDetail } from "@/components/ticket-detail";
import { currentUser } from "@/lib/supabase/server";
export default async function Page({params}:{params:Promise<{id:string}>}){const {id}=await params;const {profile}=await currentUser();return <TicketDetail id={id} role={profile?.role??"customer"}/>}
