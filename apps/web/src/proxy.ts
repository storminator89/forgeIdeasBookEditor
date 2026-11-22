import { NextRequest, NextResponse } from "next/server";
import { isLocalRequest } from "@/lib/loopback-request";

export function proxy(request: NextRequest) {
    if (!isLocalRequest(request.method, request.headers.get("host"), request.headers.get("origin"))) {
        return new NextResponse("Local access only", { status: 403 });
    }
    return NextResponse.next();
}

export const config = { matcher: "/:path*" };
