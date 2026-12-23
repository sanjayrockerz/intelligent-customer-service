import Link from "next/link";
import { redirect } from "next/navigation";
import { TicketDetail } from "@/components/ticket-detail";
import { currentUser } from "@/lib/supabase/server";
export default async function PortalTicket({params}:{params:Promise<{id:string}>}){const {id}=await params;const {profile}=await currentUser();if(!profile)redirect("/portal");return <main className="app-bg"><header className="portal-header"><Link className="brand" href="/"><span className="brand-mark">r<span>.</span></span><span>resolve<span className="brand-os">os</span></span></Link><Link className="plain-button" href="/portal">← Your requests</Link></header><div className="portal-ticket-content"><TicketDetail id={id} role={profile.role}/></div></main>}
