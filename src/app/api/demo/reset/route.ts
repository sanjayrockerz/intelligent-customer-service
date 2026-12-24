import { NextResponse } from "next/server";
import { demoEnabled, demoSessionToken, demoState, resetDemoState } from "@/lib/demo/store";
import { demoContext } from "@/lib/demo/session";
export async function POST(){if(!demoEnabled())return NextResponse.json({error:"Demo reset is disabled."},{status:404});const context=await demoContext();if(!context||context.role!=="owner")return NextResponse.json({error:"Demo owner access is required."},{status:403});const oldOrg=context.organizationId;resetDemoState();const response=NextResponse.json({ok:true});response.cookies.set("resolveos_demo_session",demoSessionToken(oldOrg),{httpOnly:true,sameSite:"strict",secure:false,path:"/",maxAge:60*60*8});return response;}
